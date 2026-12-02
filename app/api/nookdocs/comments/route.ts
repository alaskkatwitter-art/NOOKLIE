import { sameOrigin, uuid } from '@/lib/chat/server';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const access = `(d.owner_id=?1 OR (d.archived=0 AND EXISTS (
  SELECT 1 FROM nookdocs_shares s WHERE s.document_id=d.id AND s.user_id=?1)))`;

export async function GET(request: Request) {
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Entre na sua conta.' }, 401);
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!uuid.test(id)) return reply({ error: 'Documento inválido.' }, 400);
    const result = await ctx.db.prepare(`SELECT c.id,c.excerpt,c.body,c.revision,c.start_offset,c.created_at,a.username
      FROM nookdocs_comments c JOIN nookdocs_documents d ON d.id=c.document_id
      JOIN auth_accounts a ON a.id=c.author_id
      WHERE d.id=?2 AND ${access} ORDER BY c.created_at DESC,c.id LIMIT 200`)
      .bind(ctx.actor.user_id, id).all();
    if (!result.success) throw Error('Comments unavailable');
    return reply({ comments: result.results });
  } catch {
    return reply({ error: 'Não foi possível carregar os comentários.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error: 'Entre na sua conta.' }, 401);
    const { id, revision, start, excerpt, body } = await request.json().catch(() => null) ?? {};
    if (typeof id !== 'string' || !uuid.test(id) || !Number.isSafeInteger(revision) || !Number.isSafeInteger(start) || start < 0 || start > 50000 ||
        typeof excerpt !== 'string' || !excerpt.trim() || excerpt.length > 500 ||
        typeof body !== 'string' || !body.trim() || body.trim().length > 2000) {
      return reply({ error: 'Selecione um trecho de até 500 caracteres e escreva o comentário.' }, 400);
    }
    const result = await ctx.db.prepare(`INSERT INTO nookdocs_comments(id,document_id,author_id,revision,start_offset,excerpt,body)
      SELECT ?3,d.id,?1,d.revision,?7,?5,?6 FROM nookdocs_documents d WHERE d.id=?2 AND d.archived=0
        AND d.revision=?4 AND substr(d.body,?7+1,length(?5))=?5
        AND (d.owner_id=?1 OR EXISTS(SELECT 1 FROM nookdocs_shares s
          WHERE s.document_id=d.id AND s.user_id=?1 AND s.permission='edit'))
      RETURNING id,excerpt,body,revision,start_offset,created_at`)
      .bind(ctx.actor.user_id, id, crypto.randomUUID(), revision, excerpt, body.trim(), start).first();
    return result ? reply({ comment: { ...result, username: ctx.actor.username } }, 201)
      : reply({ error: 'Salve ou reabra a versão atual do documento e selecione o trecho novamente.' }, 409);
  } catch {
    return reply({ error: 'Não foi possível enviar o comentário.' }, 503);
  }
}
