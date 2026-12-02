import { sameOrigin, uuid } from '@/lib/chat/server';
import { readerDocumentsWorkspace } from '@/lib/database/d1-reader-documents';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control':'private, no-store' } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error:'Origem não permitida.' },403);
  try {
    const ctx = await readerDocumentsWorkspace();
    if (!ctx) return reply({ error:'Área restrita.' },403);
    const input = await request.json().catch(() => null);
    const { kind, revision } = input ?? {};
    if (kind !== 'guide' && kind !== 'rules' && kind !== 'terms') return reply({ error:'Documento inválido.' },400);
    if ((kind === 'guide' && !ctx.guides) || (kind !== 'guide' && !ctx.policies)) return reply({ error:'Área restrita.' },403);
    const publish = input.action === 'publish';
    if ((input.action !== 'save' && !publish) || (publish && kind !== 'guide' && !ctx.owner)) {
      return reply({ error:'A publicação de regras e termos exige aprovação da administração.' },403);
    }
    const id = kind !== 'guide' ? kind : input.id || crypto.randomUUID();
    if ((kind === 'guide' && (typeof id !== 'string' || !uuid.test(id))) || !Number.isSafeInteger(revision) || revision < 0) {
      return reply({ error:'Documento inválido.' },400);
    }
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const category = kind === 'guide' && typeof input.category === 'string' ? input.category.trim() : '';
    const draft = typeof input.draft === 'string' ? input.draft.trim() : '';
    if (!title || title.length > 160 || category.length > 80 || draft.length > 50000 || (publish && !draft)) {
      return reply({ error:'Confira o título e o conteúdo antes de salvar.' },400);
    }
    const row = await ctx.db.prepare(`INSERT INTO reader_policy_documents
      (id,kind,title,category,draft,updated_by,published_title,published_category,published_body,published_at)
      SELECT ?1,?2,?3,?4,?5,?6,CASE WHEN ?7=1 THEN ?3 END,CASE WHEN ?7=1 THEN ?4 END,
        CASE WHEN ?7=1 THEN ?5 END,CASE WHEN ?7=1 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') END
      WHERE ?8=0 OR EXISTS (SELECT 1 FROM reader_policy_documents WHERE id=?1 AND revision=?8)
      ON CONFLICT(id) DO UPDATE SET title=?3,category=?4,draft=?5,updated_by=?6,revision=revision+1,
        published_title=CASE WHEN ?7=1 THEN ?3 ELSE published_title END,
        published_category=CASE WHEN ?7=1 THEN ?4 ELSE published_category END,
        published_body=CASE WHEN ?7=1 THEN ?5 ELSE published_body END,
        published_at=CASE WHEN ?7=1 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END
      WHERE revision=?8 AND kind=?2 RETURNING id`)
      .bind(id,kind,title,category,draft,ctx.staff.userId,Number(publish),revision).first<{ id:string }>();
    return row ? reply(row) : reply({ error:'O documento foi atualizado em outra aba. Recarregue antes de salvar.' },409);
  } catch {
    return reply({ error:'Não foi possível salvar o documento.' },503);
  }
}
