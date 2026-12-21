import bcrypt from 'bcryptjs';
import { generateSecret } from 'otplib';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';
import { d1Auth } from '@/lib/database/d1-auth';
import { sameOrigin } from '@/lib/chat/server';
import { rateLimitKey } from '@/lib/security/rate-key';
import { encryptStaffAuthenticator, staffAuthenticator, staffAuthenticatorCounter } from '@/lib/auth/staff-authenticator';

const reply = (value: object, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });

async function getStaff() {
  const ctx = await nookdocsActor();
  if (!ctx) return null;
  const account = await ctx.db.prepare(`SELECT a.password_hash, a.recovery_key_hash, a.username
    FROM auth_accounts a WHERE a.id=? AND (EXISTS (SELECT 1 FROM platform_admins WHERE user_id=a.id)
    OR EXISTS (SELECT 1 FROM team_memberships WHERE user_id=a.id AND status='active'))`)
    .bind(ctx.actor.user_id).first<{ password_hash: string; recovery_key_hash: string; username: string }>();
  return account ? { ...ctx, account } : null;
}

export async function GET() {
  try {
    const ctx = await getStaff();
    if (!ctx) return reply({ eligible: false });
    const enrollment = await staffAuthenticator(ctx.db, ctx.actor.user_id);
    return reply({ eligible: true, enabled: enrollment?.enabled_at != null });
  } catch {
    return reply({ error: 'Verificação em duas etapas indisponível.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const ctx = await getStaff();
    if (!ctx) return reply({ error: 'Acesso restrito à equipe.' }, 403);
    const userId = ctx.actor.user_id;
    if (!await d1Auth(ctx.db).consumeRateLimit(rateLimitKey('staff-authenticator', userId), 8, 900)) {
      return reply({ error: 'Aguarde alguns minutos antes de tentar novamente.' }, 429);
    }
    const input = await request.json();
    const enrollment = await staffAuthenticator(ctx.db, userId);
    if (enrollment?.enabled_at != null) return reply({ error: 'Seu autenticador já está ativo.' }, 409);
    const now = Date.now();

    if (input.action === 'start') {
      if (typeof input.password !== 'string' || !input.password || bcrypt.truncates(input.password) ||
          typeof input.recoveryKey !== 'string' || !/^[a-f0-9]{32}$/i.test(input.recoveryKey)) {
        return reply({ error: 'Informe a senha e a chave de recuperação da sua conta.' }, 400);
      }
      const [passwordOk, recoveryOk] = await Promise.all([
        bcrypt.compare(input.password, ctx.account.password_hash),
        bcrypt.compare(input.recoveryKey, ctx.account.recovery_key_hash),
      ]);
      if (!passwordOk || !recoveryOk) return reply({ error: 'Senha ou chave de recuperação incorreta.' }, 403);
      const secret = generateSecret();
      const enrollmentId = crypto.randomUUID();
      const stored = await ctx.db.prepare(`INSERT INTO auth_staff_totp(user_id,enrollment_id,secret_cipher,setup_expires_at)
        SELECT ?1,?2,?3,?4 FROM auth_accounts WHERE id=?1 AND password_hash=?5 AND recovery_key_hash=?6
        AND EXISTS (SELECT 1 FROM d1_social_actors WHERE token_hash=?7 AND user_id=?1)
        ON CONFLICT(user_id) DO UPDATE SET enrollment_id=excluded.enrollment_id,
          secret_cipher=excluded.secret_cipher,setup_expires_at=excluded.setup_expires_at
        WHERE auth_staff_totp.enabled_at IS NULL RETURNING enrollment_id`)
        .bind(userId, enrollmentId, encryptStaffAuthenticator(secret, userId, enrollmentId), now + 600_000,
          ctx.account.password_hash, ctx.account.recovery_key_hash, ctx.hash).first();
      return stored ? reply({ secret, account: 'Nooklie (' + ctx.account.username + ')' }) :
        reply({ error: 'Sua sessão mudou. Entre novamente.' }, 409);
    }

    if (input.action !== 'confirm' || !enrollment || enrollment.setup_expires_at <= now) {
      return reply({ error: 'Inicie a configuração novamente.' }, 400);
    }
    const counter = await staffAuthenticatorCounter(enrollment, userId, input.code);
    if (counter === null) return reply({ error: 'Código inválido. Confira o autenticador.' }, 400);
    const enabled = await ctx.db.prepare(`UPDATE auth_staff_totp SET enabled_at=?3,last_counter=?4
      WHERE user_id=?1 AND enrollment_id=?2 AND enabled_at IS NULL AND setup_expires_at>?3
        AND EXISTS (SELECT 1 FROM d1_social_actors WHERE token_hash=?5 AND user_id=?1)
      RETURNING user_id`).bind(userId, enrollment.enrollment_id, now, counter, ctx.hash).first();
    return enabled ? reply({ enabled: true }) : reply({ error: 'A configuração mudou. Inicie novamente.' }, 409);
  } catch {
    return reply({ error: 'Não foi possível configurar o autenticador.' }, 503);
  }
}
