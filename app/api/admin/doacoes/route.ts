import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { privateHeaders, sameOrigin } from '@/lib/chat/server';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    const hash = await getSessionTokenHash();
    const admin = db && hash && await db.prepare(`SELECT 1
      FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id WHERE a.token_hash=?`).bind(hash).first();
    if (!db || !hash || !admin) return reply({ error: 'Acesso restrito à administração.' }, 403);
    const body = await request.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim().replace(/^@/, '').toLowerCase() : '';
    if (!/^[a-z0-9_]{3,30}$/.test(username)) return reply({ error: 'Informe o @ da pessoa que doou.' }, 400);

    const target = await db.prepare(`SELECT p.user_id,p.username FROM profiles p JOIN auth_accounts a ON a.id=p.user_id
      WHERE p.username=? AND a.account_status='active' AND p.moderation_hidden_at IS NULL`)
      .bind(username).first<{ user_id: string; username: string }>();
    if (!target) return reply({ error: 'Perfil ativo não encontrado.' }, 404);
    const saved = await db.prepare(`INSERT INTO donation_supporters(user_id)
      SELECT ?2 FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id WHERE a.token_hash=?1
      ON CONFLICT(user_id) DO NOTHING RETURNING user_id`).bind(hash, target.user_id).first();
    return reply({ username: target.username, awarded: Boolean(saved) });
  } catch (error) {
    console.error('Confirmar doação:', error);
    return reply({ error: 'Não foi possível confirmar a doação. Tente novamente.' }, 503);
  }
}
