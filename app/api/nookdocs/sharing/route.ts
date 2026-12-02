import { sameOrigin, uuid } from '@/lib/chat/server';
import { nookdocsActor, nookdocsTesters, type DocumentMember } from '@/lib/database/d1-nookdocs';

const reply = (body:object,status=200) => Response.json(body,{ status,headers:{'Cache-Control':'private, no-store'} });

export async function POST(request:Request) {
  if (!sameOrigin(request)) return reply({ error:'Origem não permitida.' },403);
  try {
    const ctx = await nookdocsActor();
    if (!ctx) return reply({ error:'Acesso restrito ao teste.' },403);
    const { id, username: rawUsername, permission } = await request.json().catch(() => null) ?? {};
    const username = typeof rawUsername==='string' ? rawUsername.trim().replace(/^@/,'').toLowerCase() : '';
    if (typeof id!=='string' || !uuid.test(id) || !/^[a-z0-9_]{3,30}$/.test(username) ||
        !['read','edit','remove'].includes(permission)) return reply({ error:'Confira o nome de usuário e a permissão.' },400);
    const allowed = await ctx.db.prepare(`SELECT d.id FROM nookdocs_documents d JOIN d1_social_actors a ON a.user_id=d.owner_id
      WHERE a.token_hash=?1 AND d.id=?2 AND d.archived=0`).bind(ctx.hash,id).first();
    if (!allowed) return reply({ error:'Documento indisponível para compartilhamento.' },404);
    if (permission==='remove') {
      const result = await ctx.db.prepare(`DELETE FROM nookdocs_shares WHERE document_id=?2
        AND user_id=(SELECT id FROM auth_accounts WHERE username=?3) AND EXISTS (
          SELECT 1 FROM nookdocs_documents d JOIN d1_social_actors a ON a.user_id=d.owner_id WHERE a.token_hash=?1 AND d.id=?2)`)
        .bind(ctx.hash,id,username).run();
      if (!result.success) throw Error('Cannot revoke access');
    } else {
      const added = await ctx.db.prepare(`INSERT INTO nookdocs_shares(document_id,user_id,permission)
        SELECT d.id,guest.id,?4 FROM nookdocs_documents d JOIN d1_social_actors a ON a.user_id=d.owner_id
        CROSS JOIN auth_accounts guest WHERE a.token_hash=?1 AND d.id=?2 AND guest.username=?3
          AND guest.id IN (?5,?6,?7,?8) AND guest.id<>d.owner_id AND guest.account_status='active' AND d.archived=0
        ON CONFLICT(document_id,user_id) DO UPDATE SET permission=excluded.permission RETURNING user_id`)
        .bind(ctx.hash,id,username,permission,...nookdocsTesters).first();
      if (!added) return reply({ error:'Escolha outra pessoa com acesso ao piloto do NookDocs.' },400);
    }
    const members = await ctx.db.prepare(`SELECT a.username,m.permission FROM nookdocs_shares m
      JOIN auth_accounts a ON a.id=m.user_id JOIN nookdocs_documents d ON d.id=m.document_id
      JOIN d1_social_actors actor ON actor.user_id=d.owner_id WHERE d.id=?2 AND actor.token_hash=?1
      ORDER BY a.username COLLATE NOCASE`).bind(ctx.hash,id).all<DocumentMember>();
    if (!members.success) throw Error('Cannot read collaborators');
    return reply({ members:members.results });
  } catch {
    return reply({ error:'Não foi possível atualizar o compartilhamento.' },503);
  }
}
