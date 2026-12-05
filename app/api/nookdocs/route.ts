import { nookdocsWordCount } from '@/lib/nookdocs-word-count';
import { sameOrigin } from '@/lib/chat/server';
import { uuid } from '@/lib/discovery/server';
import { documentFields, nookdocsActor, type DocumentMember, type NookDocument, type DocumentCard, type DocumentVersion } from '@/lib/database/d1-nookdocs';

const accessExpression = `CASE WHEN d.owner_id=?1 THEN 'owner' ELSE m.permission END`;
const grantJoin = 'LEFT JOIN nookdocs_shares m ON m.document_id=d.id AND m.user_id=?1';
const permitted = '(d.owner_id=?1 OR (m.permission IS NOT NULL AND d.archived=0))';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(request: Request) {
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Entre na sua conta para usar o NookDocs.' }, 401);
    const params = new URL(request.url).searchParams;
    const id = params.get('id');
    if (!id) {
      const rows = await ctx.db.prepare(`SELECT d.id,d.title,d.archived,d.updated_at,d.revision,substr(d.body,1,750) AS preview,${accessExpression} AS access FROM nookdocs_documents d
        ${grantJoin} WHERE ${permitted} ORDER BY d.archived,d.updated_at DESC,d.id`).bind(ctx.actor.user_id).all<DocumentCard>();
      if (!rows.success) throw Error('Cannot read documents');
      return reply({ documents: rows.results });
    }
    if (!uuid.test(id)) return reply({ error: 'Documento indisponível.' }, 404);
    if (params.get('offline') === '1') {
      const document = await ctx.db.prepare('SELECT id,title,body,updated_at FROM nookdocs_documents WHERE id=? AND owner_id=?')
        .bind(id, ctx.actor.user_id).first<Pick<NookDocument, 'id' | 'title' | 'body' | 'updated_at'>>();
      return document ? reply({ document, accountId: ctx.actor.user_id }) : reply({ error: 'Apenas documentos próprios podem ser salvos offline.' }, 404);
    }
    const [document, versions, members] = await Promise.all([
      ctx.db.prepare(`SELECT d.id,d.title,d.body,d.notes,d.word_goal,d.alignment,d.revision,d.archived,d.updated_at,${accessExpression} AS access FROM nookdocs_documents d ${grantJoin} WHERE d.id=?2 AND ${permitted}`)
        .bind(ctx.actor.user_id,id).first<NookDocument>(),
      ctx.db.prepare(`SELECT r.revision,r.title,r.body,r.notes,r.word_goal,r.alignment,r.saved_at
        FROM nookdocs_revisions r JOIN nookdocs_documents d ON d.id=r.document_id
        ${grantJoin} WHERE r.document_id=?2 AND (d.owner_id=?1 OR (m.permission='edit' AND d.archived=0))
        ORDER BY r.revision DESC LIMIT 50`).bind(ctx.actor.user_id,id).all<DocumentVersion>(),
      ctx.db.prepare(`SELECT a.username,m.permission FROM nookdocs_shares m
        JOIN nookdocs_documents d ON d.id=m.document_id JOIN auth_accounts a ON a.id=m.user_id
        WHERE d.id=?2 AND d.owner_id=?1 ORDER BY a.username COLLATE NOCASE`)
        .bind(ctx.actor.user_id,id).all<DocumentMember>(),
    ]);
    if (!document) return reply({ error: 'Documento indisponível.' }, 404);
    if (!versions.success || !members.success) throw Error('Cannot read document access');
    return reply({ document, versions:versions.results, members:members.results });
  } catch {
    return reply({ error: 'Não foi possível abrir o NookDocs.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Entre na sua conta para usar o NookDocs.' }, 401);
    const input = await request.json().catch(() => null);
    const title = input?.title ?? 'Documento sem título';
    const body = input?.body ?? '';
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 160 ||
        typeof body !== 'string' || body.length > 50000) return reply({ error: 'Confira o título e o texto do documento.' }, 400);
    const id = crypto.randomUUID();
    const create = ctx.db.prepare(`INSERT INTO nookdocs_documents(id,owner_id,title,body)
      SELECT ?2,user_id,?3,?4 FROM d1_social_actors WHERE token_hash=?1
      RETURNING ${documentFields}`).bind(ctx.hash, id, title.trim(), body);
    const words = writingDelta(ctx, id, 1, nookdocsWordCount(body));
    const document = savedDocument(await ctx.db.batch([create, words]));
    return document ? reply({ document:{ ...document,access:'owner' } }, 201) : reply({ error: 'Sessão encerrada.' }, 401);
  } catch {
    return reply({ error: 'Não foi possível criar o documento.' }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Entre na sua conta para usar o NookDocs.' }, 401);
    const input = await request.json().catch(() => null);
    if (!input || typeof input.id !== 'string' || !uuid.test(input.id) ||
        !Number.isSafeInteger(input.revision) || input.revision < 1) {
      return reply({ error: 'Documento inválido.' }, 400);
    }
    const account = '(SELECT user_id FROM d1_social_actors WHERE token_hash=?1)';
    const isOwner = `owner_id=${account}`;
    const match = 'WHERE id=?2 AND revision=?3';
    const access = await ctx.db.prepare(`SELECT ${accessExpression} AS access,d.body FROM nookdocs_documents d
      ${grantJoin} WHERE d.id=?2 AND ${permitted}`).bind(ctx.actor.user_id,input.id).first<{access:NookDocument['access']; body: string}>();
    if (!access || access.access==='read') return reply({ error:'Você tem apenas acesso de leitura a este documento.' },403);
    const bindings = [ctx.hash, input.id, input.revision] as const;
    let document: NookDocument | null;
    if (typeof input.archived === 'boolean') {
      document = await ctx.db.prepare(`UPDATE nookdocs_documents SET archived=?4,revision=revision+1
        ${match} AND ${isOwner} RETURNING ${documentFields}`).bind(...bindings, Number(input.archived)).first<NookDocument>();
    } else {
      const { title, body, notes, word_goal: goal, alignment } = input;
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 160 ||
          typeof body !== 'string' || body.length > 50000 || typeof notes !== 'string' || notes.length > 10000 ||
          (alignment !== undefined && alignment !== 'left' && alignment !== 'justify') ||
          !Number.isSafeInteger(goal) || goal < 0 || goal > 1000000) return reply({ error: 'Confira os campos do documento.' }, 400);
      const update = ctx.db.prepare(`UPDATE nookdocs_documents SET title=?4,body=?5,notes=?6,word_goal=?7,alignment=coalesce(?8,alignment),
        revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
        ${match} AND archived=0 AND (${isOwner} OR EXISTS(SELECT 1 FROM nookdocs_shares
          WHERE document_id=?2 AND user_id=${account} AND permission='edit')) RETURNING ${documentFields}`)
        .bind(...bindings, title.trim(), body, notes, goal, alignment ?? null);
      const words = writingDelta(ctx, input.id, input.revision + 1,
        nookdocsWordCount(body) - nookdocsWordCount(access.body));
      document = savedDocument(await ctx.db.batch([update, words]));
    }
    return document ? reply({ document:{ ...document,access:access.access } }) : reply({ error: 'Documento indisponível ou atualizado em outra aba.' }, 409);
  } catch {
    return reply({ error: 'Não foi possível salvar o documento.' }, 503);
  }
}

function savedDocument(results: { success: boolean; results?: NookDocument[] }[]) {
  if (results.some(item => !item.success)) throw Error('Could not save writing activity');
  return results[0].results?.[0] ?? null;
}

function writingDelta(ctx: NonNullable<Awaited<ReturnType<typeof nookdocsActor>>>,
                      id: string, revision: number, delta: number) {
  return ctx.db.prepare(`INSERT INTO widget_writing_days(user_id,activity_day,words)
    SELECT user_id,date('now','-3 hours'),?4 FROM d1_social_actors
    WHERE token_hash=?1 AND ?4<>0 AND changes()=1
      AND EXISTS(SELECT 1 FROM nookdocs_documents WHERE id=?2 AND revision=?3)
    ON CONFLICT(user_id,activity_day) DO UPDATE SET words=widget_writing_days.words+excluded.words`)
    .bind(ctx.hash,id,revision,delta);
}
