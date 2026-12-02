import { sameOrigin } from '@/lib/chat/server';
import { uuid } from '@/lib/discovery/server';
import { documentFields, nookdocsActor, type NookDocument, type DocumentSummary, type DocumentVersion } from '@/lib/database/d1-nookdocs';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(request: Request) {
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Acesso restrito ao teste do NookDocs.' }, 403);
    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
      const rows = await ctx.db.prepare(`SELECT id,title,archived,updated_at FROM nookdocs_documents
        WHERE owner_id=? ORDER BY archived, updated_at DESC,id`).bind(ctx.actor.user_id).all<DocumentSummary>();
      if (!rows.success) throw Error('Cannot read documents');
      return reply({ documents: rows.results });
    }
    if (!uuid.test(id)) return reply({ error: 'Documento indisponível.' }, 404);
    const [document, versions] = await Promise.all([
      ctx.db.prepare(`SELECT ${documentFields} FROM nookdocs_documents WHERE id=? AND owner_id=?`)
        .bind(id, ctx.actor.user_id).first<NookDocument>(),
      ctx.db.prepare(`SELECT r.revision,r.title,r.body,r.notes,r.word_goal,r.saved_at
        FROM nookdocs_revisions r JOIN nookdocs_documents d ON d.id=r.document_id
        WHERE r.document_id=? AND d.owner_id=? ORDER BY r.revision DESC LIMIT 50`)
        .bind(id, ctx.actor.user_id).all<DocumentVersion>(),
    ]);
    if (!document) return reply({ error: 'Documento indisponível.' }, 404);
    if (!versions.success) throw Error('Cannot read versions');
    return reply({ document, versions: versions.results });
  } catch {
    return reply({ error: 'Não foi possível abrir o NookDocs.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Acesso restrito ao teste do NookDocs.' }, 403);
    const document = await ctx.db.prepare(`INSERT INTO nookdocs_documents(id,owner_id,title)
      SELECT ?2,user_id,'Documento sem título' FROM d1_social_actors WHERE token_hash=?1
      RETURNING ${documentFields}`).bind(ctx.hash, crypto.randomUUID()).first<NookDocument>();
    return document ? reply({ document }, 201) : reply({ error: 'Sessão encerrada.' }, 401);
  } catch {
    return reply({ error: 'Não foi possível criar o documento.' }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Acesso restrito ao teste do NookDocs.' }, 403);
    const input = await request.json().catch(() => null);
    if (!input || typeof input.id !== 'string' || !uuid.test(input.id) ||
        !Number.isSafeInteger(input.revision) || input.revision < 1) {
      return reply({ error: 'Documento inválido.' }, 400);
    }
    const match = 'WHERE id=?2 AND revision=?3 AND owner_id=(SELECT user_id FROM d1_social_actors WHERE token_hash=?1)';
    const bindings = [ctx.hash, input.id, input.revision] as const;
    let document: NookDocument | null;
    if (typeof input.archived === 'boolean') {
      document = await ctx.db.prepare(`UPDATE nookdocs_documents SET archived=?4,revision=revision+1
        ${match} RETURNING ${documentFields}`).bind(...bindings, Number(input.archived)).first<NookDocument>();
    } else {
      const { title, body, notes, word_goal: goal } = input;
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 160 ||
          typeof body !== 'string' || body.length > 50000 || typeof notes !== 'string' || notes.length > 10000 ||
          !Number.isSafeInteger(goal) || goal < 0 || goal > 1000000) return reply({ error: 'Confira os campos do documento.' }, 400);
      document = await ctx.db.prepare(`UPDATE nookdocs_documents SET title=?4,body=?5,notes=?6,word_goal=?7,
        revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
        ${match} AND archived=0 RETURNING ${documentFields}`)
        .bind(...bindings, title.trim(), body, notes, goal).first<NookDocument>();
    }
    return document ? reply({ document }) : reply({ error: 'Documento indisponível ou atualizado em outra aba.' }, 409);
  } catch {
    return reply({ error: 'Não foi possível salvar o documento.' }, 503);
  }
}
