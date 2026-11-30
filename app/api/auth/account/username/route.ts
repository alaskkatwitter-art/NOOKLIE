import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, privateHeaders } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Troca de username indisponível.' }, 503);
    const hash = await getSessionTokenHash();
    const account = hash && await db.prepare(`SELECT a.id,a.username,a.password_hash,p.is_official
      FROM d1_social_actors v JOIN auth_accounts a ON a.id=v.user_id JOIN profiles p ON p.id=v.profile_id
      WHERE v.token_hash=?`).bind(hash).first<{id:string;username:string;password_hash:string;is_official:number}>();
    if (!hash || !account) return reply({ error: 'Entre novamente para alterar seu username.' }, 401);
    if (account.is_official || account.username === 'nooklie') return reply({ error: 'O username da conta oficial é reservado.' }, 409);

    const body = await request.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase().replace(/^@/, '') : '';
    if (!/^[a-z0-9_]{3,30}$/.test(username) || username === 'nooklie' ||
        typeof body?.password !== 'string' || !body.password || body.password.length > 1024) {
      return reply({ error: 'Informe sua senha e um username disponível de 3 a 30 letras, números ou _.' }, 400);
    }
    const rateKey = createHash('sha256').update('change-username:' + account.id).digest('hex');
    if (!await d1Auth(db).consumeRateLimit(rateKey, 5, 900)) return reply({ error: 'Aguarde alguns minutos antes de tentar novamente.' }, 429);
    if (!await bcrypt.compare(body.password, account.password_hash)) return reply({ error: 'Senha incorreta.' }, 403);

    const updated = await db.prepare(`UPDATE auth_accounts SET username=?2 WHERE password_hash=?3 AND username=?4 AND id=(
      SELECT v.user_id FROM d1_social_actors v JOIN profiles p ON p.id=v.profile_id
      WHERE v.token_hash=?1 AND p.is_official=0
        AND NOT EXISTS(SELECT 1 FROM profiles taken WHERE lower(taken.username)=?2 AND taken.id<>p.id)
        AND NOT EXISTS(SELECT 1 FROM profile_username_aliases taken WHERE lower(taken.username)=?2 AND taken.profile_id<>p.id)
    ) AND NOT EXISTS(SELECT 1 FROM auth_accounts taken WHERE lower(taken.username)=?2 AND taken.id<>auth_accounts.id)
    RETURNING username`).bind(hash, username, account.password_hash, account.username).first<{username:string}>();
    if (updated) return reply(updated);

    const reason = await db.prepare(`SELECT
      EXISTS(SELECT 1 FROM profiles WHERE lower(username)=?2 AND id<>v.profile_id)
        OR EXISTS(SELECT 1 FROM auth_accounts WHERE lower(username)=?2 AND id<>v.user_id) AS occupied,
      EXISTS(SELECT 1 FROM profile_username_aliases WHERE lower(username)=?2 AND profile_id<>v.profile_id) AS reserved,
      a.username AS current_username
      FROM d1_social_actors v JOIN auth_accounts a ON a.id=v.user_id WHERE v.token_hash=?1`)
      .bind(hash, username).first<{ occupied: number; reserved: number; current_username: string }>();
    if (!reason) return reply({ error: 'Sua sessão expirou. Entre de novo para trocar seu @.' }, 401);
    if (reason.occupied) return reply({ error: 'Esse @ já está em uso. Escolha outro username.' }, 409);
    if (reason.reserved) return reply({ error: 'Esse @ está reservado para manter os links antigos de outro perfil. Escolha outro username.' }, 409);
    if (reason.current_username === username) return reply({ username });
    return reply({ error: 'Sua conta foi atualizada durante a troca. Reabra as configurações e tente de novo.' }, 409);
  } catch (error) {
    console.error('Username change:', error);
    return reply({ error: 'Não foi possível alterar o username.' }, 503);
  }
}
