import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Alteração de senha indisponível.' }, 503);
    const token = await getSessionTokenHash();
    const auth = d1Auth(db);
    const session = token && await auth.session(token);
    if (!token || !session) return reply({ error: 'Entre na conta para alterar sua senha.' }, 401);

    const { currentPassword, newPassword } = await request.json().catch(() => null) ?? {};
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024 ||
        typeof newPassword !== 'string' || newPassword.length < 8 || bcrypt.truncates(newPassword)) {
      return reply({ error: 'Preencha a senha atual e escolha uma nova senha de pelo menos 8 caracteres e até 72 bytes.' }, 400);
    }
    const rateKey = createHash('sha256').update('change-password:' + session.user_id).digest('hex');
    if (!await auth.consumeRateLimit(rateKey, 5, 900)) {
      return reply({ error: 'Aguarde alguns minutos antes de tentar novamente.' }, 429);
    }
    const account = await db.prepare('SELECT password_hash FROM auth_accounts WHERE id=?')
      .bind(session.user_id).first<{ password_hash: string }>();
    if (!account || !await bcrypt.compare(currentPassword, account.password_hash)) {
      return reply({ error: 'A senha atual está incorreta.' }, 403);
    }
    if (await bcrypt.compare(newPassword, account.password_hash)) {
      return reply({ error: 'Escolha uma senha diferente da atual.' }, 400);
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    if (!await auth.changePassword(token, account.password_hash, passwordHash)) {
      return reply({ error: 'Sua sessão mudou. Entre novamente e tente outra vez.' }, 409);
    }
    const response = reply({ changed: true });
    response.cookies.set('toriland_session', '', {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0,
    });
    return response;
  } catch {
    return reply({ error: 'Não foi possível alterar a senha.' }, 503);
  }
}
