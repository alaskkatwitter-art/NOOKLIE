import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control':'private, no-store' } });
const actor = 'SELECT profile_id FROM d1_social_actors WHERE token_hash=?1';

async function current() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash || !await db.prepare(actor).bind(hash).first()) return null;
  return { db, hash };
}

export async function GET(request: Request) {
  try {
    const ctx = await current();
    if (!ctx) return reply({ error: 'Entre para abrir seus clubes.' },401);
    const pinned = new URL(request.url).searchParams.get('pinned') === '1';
    const rows = await ctx.db.prepare(`SELECT c.id,c.name,c.description,m.status,m.pinned,c.owner_id=m.profile_id AS owner,
      (SELECT count(*) FROM writing_club_members n WHERE n.club_id=c.id AND n.status='active') AS members
      FROM writing_club_members m JOIN writing_clubs c ON c.id=m.club_id WHERE m.profile_id=(${actor})
      AND (?2=0 OR (m.status='active' AND m.pinned=1)) ORDER BY m.status, c.name COLLATE NOCASE, c.id`)
      .bind(ctx.hash,Number(pinned)).all();
    if (!rows.success) throw Error('Cannot load clubs');
    return reply({ clubs:rows.results });
  } catch {
    return reply({ error: 'Não foi possível consultar os clubes.' },503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error:'Origem não permitida.' },403);
  try {
    const ctx = await current();
    if (!ctx) return reply({ error:'Entre para editar seus clubes.' },401);
    const body = await request.json().catch(() => null);
    if (body?.action === 'create') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (!name || name.length > 60 || description.length > 500) return reply({ error:'Confira o nome e a descrição.' },400);
      const club = await ctx.db.prepare(`INSERT INTO writing_clubs(id,owner_id,name,description)
        SELECT ?2,profile_id,?3,?4 FROM (${actor}) v WHERE (SELECT count(*) FROM writing_clubs WHERE owner_id=v.profile_id)<25
        RETURNING id`).bind(ctx.hash,crypto.randomUUID(),name,description).first();
      return club ? reply({ ok:true },201) : reply({ error:'Limite de clubes criados atingido.' },409);
    }
    if (typeof body?.club !== 'string' || !uuid.test(body.club)) return reply({ error:'Clube inválido.' },400);
    let result;
    if (body.action === 'invite') {
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase().replace(/^@/,'') : '';
      if (!/^[a-z0-9_]{3,30}$/.test(username)) return reply({ error:'Informe o @ de quem quer convidar.' },400);
      result = await ctx.db.prepare(`INSERT INTO writing_club_members(club_id,profile_id,status)
        SELECT c.id,p.id,'invited' FROM writing_clubs c CROSS JOIN profiles p JOIN auth_accounts a ON a.id=p.user_id
        WHERE c.id=?2 AND c.owner_id=(${actor}) AND p.username=?3 AND a.account_status='active'
          AND p.moderation_hidden_at IS NULL AND NOT EXISTS(SELECT 1 FROM chat_blocks b
            WHERE (b.blocker_id=p.id AND b.blocked_id=c.owner_id) OR (b.blocker_id=c.owner_id AND b.blocked_id=p.id))
          AND (SELECT count(*) FROM writing_club_members WHERE club_id=c.id)<200
        ON CONFLICT DO NOTHING RETURNING profile_id`).bind(ctx.hash,body.club,username).first();
    } else if (body.action === 'accept') {
      result = await ctx.db.prepare(`UPDATE writing_club_members SET status='active'
        WHERE club_id=?2 AND profile_id=(${actor}) AND status='invited' RETURNING profile_id`).bind(ctx.hash,body.club).first();
    } else if (body.action === 'leave') {
      result = await ctx.db.prepare(`DELETE FROM writing_club_members WHERE club_id=?2 AND profile_id=(${actor})
        AND profile_id<>(SELECT owner_id FROM writing_clubs WHERE id=?2) RETURNING profile_id`).bind(ctx.hash,body.club).first();
    } else if (body.action === 'pin' && typeof body.pinned === 'boolean') {
      result = await ctx.db.prepare(`UPDATE writing_club_members SET pinned=?3 WHERE club_id=?2
        AND profile_id=(${actor}) AND status='active' RETURNING profile_id`).bind(ctx.hash,body.club,Number(body.pinned)).first();
    } else {
      return reply({ error:'Ação inválida.' },400);
    }
    return result ? reply({ ok:true }) : reply({ error:'Clube, perfil ou convite indisponível.' },409);
  } catch {
    return reply({ error:'Não foi possível atualizar o clube.' },503);
  }
}
