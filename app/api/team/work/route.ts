import { NextResponse } from 'next/server';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { isWorkspaceOwner } from '@/lib/database/d1-team-access';
import { journalSlug, readWork, teamWorkspace, workPermissions, type WorkStatus } from '@/lib/database/d1-team-work';

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origem não permitida.' }, 403);
  }
  const workspace = await teamWorkspace();
  if (!workspace) return reply({ error: 'Acesso restrito à equipe.' }, 403);

  const input = await request.json().catch(() => null);
  const department = workspace.departments.find(area => area.slug === input?.department);
  if (!department || department.slug === 'moderacao') return reply({ error: 'Área indisponível.' }, 403);

  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const summary = typeof input?.summary === 'string' ? input.summary.trim() : '';
  const body = typeof input?.body === 'string' ? input.body.trim() : '';
  const note = typeof input?.note === 'string' ? input.note.trim() : '';
  if (!title || title.length > 160 || summary.length > 350 || body.length > 50000 || note.length > 2000) {
    return reply({ error: 'Confira os limites dos campos.' }, 400);
  }

  const { db, staff } = workspace;
  const journal = department.slug === journalSlug;
  const credit = journal && typeof input.designCredit === 'string' ? input.designCredit.trim() : null;
  if (credit && credit.length > 120) return reply({ error: 'Use até 120 caracteres para o crédito da arte.' }, 400);
  if (input.action === 'create') {
    if (input.appointmentId !== undefined) {
      if (!journal || !isWorkspaceOwner(staff) || typeof input.appointmentId !== 'string' || !uuid.test(input.appointmentId)) {
        return reply({ error: 'Anúncio indisponível.' }, 403);
      }
      const applicationId = input.appointmentId.toLowerCase();
      const id = crypto.randomUUID();
      const row = await db.prepare(`INSERT INTO team_work_items(id,department_id,author_id,title,summary,body,status,announcement_application_id,design_credit)
        SELECT ?1,?2,?3,?4,?5,?6,'draft',application_id,?8 FROM d1_public_appointment_announcements WHERE application_id=?7
        ON CONFLICT DO NOTHING RETURNING id`).bind(id,department.id,staff.userId,title,summary,body,applicationId,credit || null).first<{ id: string }>();
      if (row) return reply(row, 201);
      const existing = await db.prepare(`SELECT w.id FROM team_work_items w
        JOIN d1_public_appointment_announcements a ON a.application_id=w.announcement_application_id
        WHERE w.announcement_application_id=?`).bind(applicationId).first<{ id: string }>();
      return existing ? reply(existing) : reply({ error: 'A autorização para este anúncio está indisponível.' }, 409);
    }
    const id = crypto.randomUUID();
    const result = await db.prepare(`INSERT INTO team_work_items(id,department_id,author_id,title,summary,body,status,design_credit)
      VALUES(?,?,?,?,?,?,?,?)`).bind(id, department.id, staff.userId, title, summary, body, journal ? 'draft' : 'todo',credit || null).run();
    return result.success ? reply({ id }, 201) : reply({ error: 'Não foi possível salvar.' }, 500);
  }

  if (typeof input.id !== 'string' || !uuid.test(input.id) || !Number.isSafeInteger(input.revision)) {
    return reply({ error: 'Item inválido.' }, 400);
  }
  const item = await readWork(db, department.id, input.id);
  if (!item) return reply({ error: 'Item indisponível.' }, 404);
  if (item.revision !== input.revision) return reply({ error: 'O item foi atualizado. Recarregue a página para ver a versão atual.' }, 409);

  const permissions = await workPermissions(db, staff.sessionTokenHash, department);
  const ownDraft = item.status === 'draft' && (staff.isPlatformAdmin || item.author_id === staff.userId);
  const reviewing = item.status === 'review' && permissions.review;
  const correcting = item.status === 'published' && permissions.publish && summary && body;
  let status: WorkStatus = item.status;
  let reviewNote = item.review_note;
  let editable = false;
  if (!journal && input.action === 'save' && ['todo','doing','done'].includes(input.status)) {
    status = input.status;
    editable = true;
  } else if (input.action === 'save' && (ownDraft || reviewing || correcting)) {
    editable = true;
  } else if (input.action === 'submit' && ownDraft && summary && body) {
    status = 'review';
    editable = true;
  } else if (input.action === 'return' && reviewing && note) {
    status = 'draft';
    reviewNote = note;
    editable = true;
  } else if (input.action === 'approve' && reviewing && summary && body) {
    status = 'approved';
    editable = true;
  } else if (input.action === 'publish' && item.status === 'approved' && permissions.publish) {
    status = 'published';
  } else {
    return reply({ error: 'Ação indisponível. Confira sua permissão e os campos obrigatórios.' }, 403);
  }

  const result = await db.prepare(`UPDATE team_work_items
    SET title=?,summary=?,body=?,design_credit=?,status=?,review_note=?,revision=revision+1,
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
      published_at=CASE WHEN ?='published' AND published_at IS NULL THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END
    WHERE id=? AND department_id=? AND revision=?
      AND (?<>'publish' OR announcement_application_id IS NULL OR EXISTS(
        SELECT 1 FROM d1_public_appointment_announcements a WHERE a.application_id=announcement_application_id))`).bind(
    editable ? title : item.title, editable ? summary : item.summary, editable ? body : item.body,
    editable && credit !== null ? credit || null : item.design_credit, status, reviewNote, status, item.id, department.id, item.revision, input.action,
  ).run();
  if (!result.success) return reply({ error: 'Não foi possível salvar.' }, 500);
  return result.meta.changes === 1
    ? reply({ id: item.id })
    : reply({ error: input.action === 'publish'
        ? 'Recarregue a matéria e confira se ainda há autorização para publicar o anúncio.'
        : 'O item foi atualizado. Recarregue a página para ver a versão atual.' }, 409);
}
