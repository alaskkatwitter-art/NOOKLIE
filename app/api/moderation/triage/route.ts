import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const staff = 'SELECT user_id FROM d1_community_triage_staff WHERE token_hash=?1';

async function access() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash || !await db.prepare(staff).bind(hash).first()) return null;
  return { db, hash };
}

export async function GET(request: Request) {
  try {
    const ctx = await access();
    if (!ctx) return reply({ error: 'Acesso restrito à moderação e aos secretários de comunidade.' },403);
    const page = Number(new URL(request.url).searchParams.get('page') ?? '1');
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return reply({ error: 'Página inválida.' },400);
    const [observed,suggestions] = await Promise.all([
      ctx.db.prepare(`SELECT p.username,w.reason,w.registered_at FROM moderation_watchlist w
        JOIN profiles p ON p.id=w.profile_id WHERE EXISTS(${staff}) ORDER BY w.registered_at DESC LIMIT 100`).bind(ctx.hash).all(),
      ctx.db.prepare(`SELECT t.id,t.subject,t.details,t.created_at,
        (SELECT count(*) FROM moderation_suggestion_votes v WHERE v.ticket_id=t.id AND v.useful=1) AS useful,
        (SELECT count(*) FROM moderation_suggestion_votes v WHERE v.ticket_id=t.id AND v.useful=0) AS not_useful,
        (SELECT useful FROM moderation_suggestion_votes v WHERE v.ticket_id=t.id AND v.voter_id=(${staff})) AS vote
        FROM support_tickets t WHERE t.category='feedback' AND EXISTS(${staff})
        ORDER BY t.created_at DESC,t.id DESC LIMIT 26 OFFSET ?2`).bind(ctx.hash,(page-1)*25).all(),
    ]);
    if (!observed.success || !suggestions.success) throw Error('Cannot read triage');
    return reply({ observed:observed.results,suggestions:suggestions.results.slice(0,25),hasMore:suggestions.results.length>25 });
  } catch {
    return reply({ error: 'Não foi possível carregar a triagem.' },503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' },403);
  try {
    const ctx = await access();
    if (!ctx) return reply({ error: 'Acesso restrito à moderação e aos secretários de comunidade.' },403);
    const body = await request.json().catch(() => null);
    if (body?.action === 'vote' && typeof body.id === 'string' && uuid.test(body.id) && typeof body.useful === 'boolean') {
      const result = await ctx.db.prepare(`INSERT INTO moderation_suggestion_votes(ticket_id,voter_id,useful)
        SELECT t.id,s.user_id,?3 FROM support_tickets t CROSS JOIN (${staff}) s WHERE t.id=?2 AND t.category='feedback'
        ON CONFLICT(ticket_id,voter_id) DO UPDATE SET useful=excluded.useful RETURNING ticket_id`)
        .bind(ctx.hash,body.id,Number(body.useful)).first();
      return result ? reply({ ok:true }) : reply({ error: 'Sugestão indisponível.' },404);
    }
    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase().replace(/^@/,'') : '';
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!/^[a-z0-9_]{3,30}$/.test(username) || (body.action !== 'unwatch' &&
      (body.action !== 'watch' || reason.length < 10 || reason.length > 1000))) {
      return reply({ error: 'Informe o @ e descreva o comportamento observado.' },400);
    }
    const result = body.action === 'watch'
      ? await ctx.db.prepare(`INSERT INTO moderation_watchlist(profile_id,registered_by,reason)
        SELECT p.id,s.user_id,?3 FROM profiles p JOIN auth_accounts a ON a.id=p.user_id CROSS JOIN (${staff}) s
        WHERE p.username=?2 AND p.is_official=0 AND a.account_status='active' AND a.id<>s.user_id
          AND NOT EXISTS(SELECT 1 FROM platform_admins admin WHERE admin.user_id=a.id)
        ON CONFLICT(profile_id) DO NOTHING RETURNING profile_id`).bind(ctx.hash,username,reason).first()
      : await ctx.db.prepare(`DELETE FROM moderation_watchlist WHERE EXISTS(${staff})
        AND profile_id=(SELECT id FROM profiles WHERE username=?2) RETURNING profile_id`).bind(ctx.hash,username).first();
    return result ? reply({ ok:true }) : reply({ error: 'Perfil indisponível ou marcação já atualizada.' },409);
  } catch {
    return reply({ error: 'Não foi possível salvar a triagem.' },503);
  }
}
