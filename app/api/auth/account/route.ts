import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Exclusão de conta indisponível.' }, 503);
    const hash = await getSessionTokenHash();
    const auth = d1Auth(db);
    const session = hash && await auth.session(hash);
    if (!hash || !session) return reply({ error: 'Entre novamente para excluir sua conta.' }, 401);

    const body = await request.json().catch(() => null);
    if (body?.confirmation !== 'EXCLUIR' || typeof body.password !== 'string' ||
        !body.password || body.password.length > 1024) {
      return reply({ error: 'Digite sua senha e confirme a exclusão.' }, 400);
    }
    const rateKey = createHash('sha256').update('delete-account:' + session.user_id).digest('hex');
    if (!await auth.consumeRateLimit(rateKey, 5, 900)) return reply({ error: 'Aguarde alguns minutos antes de tentar novamente.' }, 429);

    const account = await db.prepare(`SELECT a.password_hash,p.is_official,
      EXISTS(SELECT 1 FROM platform_admins WHERE user_id=a.id) AS is_admin
      FROM auth_accounts a JOIN profiles p ON p.user_id=a.id WHERE a.id=?`)
      .bind(session.user_id).first<{password_hash:string;is_official:number;is_admin:number}>();
    if (!account || !await bcrypt.compare(body.password, account.password_hash)) return reply({ error: 'Senha incorreta.' }, 403);
    if (account.is_official || account.is_admin) {
      return reply({ error: 'Contas oficiais e administrativas exigem exclusão pela administração.' }, 409);
    }

    const disabledSecret = 'deleted:' + randomBytes(32).toString('hex');
    const retired = await db.prepare(`UPDATE auth_accounts SET account_status='suspended',
      password_hash=?3,recovery_key_hash=?3,deleted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE password_hash=?2 AND deleted_at IS NULL AND id=(
        SELECT v.user_id FROM d1_social_actors v JOIN profiles p ON p.id=v.profile_id
        WHERE v.token_hash=?1 AND p.is_official=0
      ) AND NOT EXISTS (SELECT 1 FROM platform_admins WHERE user_id=auth_accounts.id)
      RETURNING id`).bind(hash, account.password_hash, disabledSecret).first<{id:string}>();
    if (!retired) return reply({ error: 'Sua sessão mudou. Entre novamente para confirmar.' }, 409);
    const response = reply({ deleted: true });
    response.cookies.set('toriland_session', '', {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires: new Date(0),
    });
    return response;
  } catch (error) {
    console.error('Account deletion:', error);
    return reply({ error: 'Não foi possível excluir a conta.' }, 503);
  }
}
