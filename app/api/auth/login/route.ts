import { staffAuthenticator, staffAuthenticatorCounter } from '@/lib/auth/staff-authenticator';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { d1Reprimands } from '@/lib/database/d1-moderation-reprimands';
import { reprimandId } from '@/lib/moderation/reprimands';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { clientIpForAuth } from '@/lib/security/rate-key';

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!;

const supabase = createClient(
  supabaseUrl,
  process.env.SUPABASE_SECRET_KEY!
);

const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;
const RATE_WINDOW_SECONDS = 15 * 60;

function noStoreHeaders() {
  return { 'Cache-Control': 'no-store, no-cache, must-revalidate', Pragma: 'no-cache' };
}

function hashRateLimitKey(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function POST(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const auth = db ? d1Auth(db) : null;
    const payload = await request.json();
    const username = typeof payload.username === 'string' ? payload.username.trim().toLowerCase() : '';
    const password = typeof payload.password === 'string' ? payload.password : '';

    if (!username || !password) {
      return NextResponse.json({ error: 'Username e senha são obrigatórios.' }, { status: 400, headers: noStoreHeaders() });
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return NextResponse.json({ error: 'Username ou senha incorretos.' }, { status: 401, headers: noStoreHeaders() });
    }

    const clientIp = clientIpForAuth(request);
    const limiterKeys = [
      { value: `login:user:${username}:ip:${clientIp}`, limit: 10 },
      { value: `login:ip:${clientIp}`, limit: 60 },
    ];
    for (const entry of limiterKeys) {
      const { data: allowed, error } = auth
        ? { data: await auth.consumeRateLimit(hashRateLimitKey(entry.value), entry.limit, RATE_WINDOW_SECONDS), error: null }
        : await supabase.rpc('consume_auth_rate_limit', {
        p_key_hash: hashRateLimitKey(entry.value),
        p_limit: entry.limit,
        p_window_seconds: RATE_WINDOW_SECONDS,
      });
      if (error || typeof allowed !== 'boolean') {
        console.error('Não foi possível aplicar limite de tentativas de login:', error);
        return NextResponse.json({ error: 'Não foi possível realizar o login agora.' }, { status: 503, headers: noStoreHeaders() });
      }
      if (!allowed) {
        return NextResponse.json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }, { status: 429, headers: { ...noStoreHeaders(), 'Retry-After': String(RATE_WINDOW_SECONDS) } });
      }
    }

    const { data: account, error: accountError } = auth
      ? { data: await auth.accountForLogin(username), error: null }
      : await supabase
      .from('auth_accounts')
      .select('id, username, password_hash, account_status')
      .eq('username', username)
      .maybeSingle();

    if (accountError) {
      console.error('Erro ao verificar conta:', accountError);
      return NextResponse.json({ error: 'Não foi possível realizar o login agora.' }, { status: 503, headers: noStoreHeaders() });
    }

    const passwordIsValid = account
      ? await bcrypt.compare(password, account.password_hash)
      : false;
    if (!account || !passwordIsValid) {
      return NextResponse.json({ error: 'Username ou senha incorretos.' }, { status: 401, headers: noStoreHeaders() });
    }
    const reprimands = db ? d1Reprimands(db) : null;
    const restrictedResponse = async () => {
      const cases = await reprimands?.blockingReprimands(account.id);
      return cases?.length ? NextResponse.json({
        error: cases.some(item => item.appeal_until) ? 'Sua conta foi banida permanentemente.' : 'Seu acesso está suspenso pela moderação.',
        reprimands: cases,
      }, { status: 403, headers: noStoreHeaders() }) : null;
    };
    if (payload.appeal !== undefined) {
      const { id, reason: input } = payload.appeal ?? {};
      const reason = typeof input === 'string' ? input.trim() : '';
      if (!reprimands || typeof id !== 'string' || !reprimandId.test(id) || reason.length < 10 || reason.length > 2000) {
        return NextResponse.json({ error: 'Escreva um recurso de 10 a 2.000 caracteres.' }, { status: 400, headers: noStoreHeaders() });
      }
      const appeal = await reprimands.appeal(id, reason, { userId: account.id, passwordHash: account.password_hash });
      return appeal
        ? NextResponse.json({ ok: true }, { status: 201, headers: noStoreHeaders() })
        : NextResponse.json({ error: 'Esta repreensão não aceita um novo recurso.' }, { status: 409, headers: noStoreHeaders() });
    }
    const restriction = await restrictedResponse();
    if (restriction) return restriction;
    if (account.account_status !== 'active') {
      return NextResponse.json({ error: 'Esta conta está suspensa. Entre em contato com o suporte do Nooklie.' }, { status: 403, headers: noStoreHeaders() });
    }

    const enrollment = db ? await staffAuthenticator(db, account.id) : null;
    const enabled = enrollment?.enabled_at != null ? enrollment : null;
    let mfa: { enrollmentId: string; counter: number } | undefined;
    if (enabled) {
      const counter = await staffAuthenticatorCounter(enabled, account.id, payload.authenticatorCode);
      if (counter === null) return NextResponse.json({
        error: payload.authenticatorCode ? 'Código inválido. Aguarde um novo código se ele já foi usado.' :
          'Digite o código do seu aplicativo autenticador.',
        requiresAuthenticator: true,
      }, { status: 401, headers: noStoreHeaders() });
      mfa = { enrollmentId: enabled.enrollment_id, counter };
    }
    const sessionSeconds = mfa ? 8 * 60 * 60 : SESSION_SECONDS;
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(sessionToken).digest('hex');
    const expiresAt = new Date(Date.now() + sessionSeconds * 1000).toISOString();
    if (auth) {
      try {
        await auth.createSession(crypto.randomUUID(), account.id, tokenHash, expiresAt, account.password_hash, mfa);
      } catch (error) {
        const restriction = await restrictedResponse();
        if (restriction) return restriction;
        if (mfa && error instanceof Error && error.message.includes('Authenticator code required or already used')) {
          return NextResponse.json({ error: 'Aguarde um novo código e tente novamente.', requiresAuthenticator: true },
            { status: 401, headers: noStoreHeaders() });
        }
        throw error;
      }
    }
    const { error: sessionError } = auth ? { error: null } : await supabase.from('auth_sessions').insert({
      id: crypto.randomUUID(),
      user_id: account.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    if (sessionError) {
      console.error('Erro ao criar sessão:', sessionError);
      return NextResponse.json({ error: 'Não foi possível criar sua sessão.' }, { status: 503, headers: noStoreHeaders() });
    }

    const response = NextResponse.json({
      message: 'Login realizado com sucesso.',
      authenticated: true,
      user: { id: account.id, username: account.username },
    }, { status: 200, headers: noStoreHeaders() });
    response.cookies.set({
      name: 'toriland_session',
      value: sessionToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: sessionSeconds,
    });
    return response;
  } catch (error) {
    console.error('Erro inesperado no login:', error);
    return NextResponse.json({ error: 'Não foi possível realizar o login.' }, { status: 400, headers: noStoreHeaders() });
  }
}
