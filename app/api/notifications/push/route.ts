import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { pushEndpoint, readVapidKey, validPushKey } from '@/lib/notifications/web-push.mjs';

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function context() {
  const user = await getAuthenticatedUserContext();
  if (!user) return json({ error: 'Entre na sua conta.' }, 401);
  const db = getD1PreviewDatabase('auth');
  if (!db) return json({ publicKey: null }, 503);
  return { user, db };
}

export async function GET() {
  try {
    const result = await context();
    if (result instanceof Response) return result;
    const existing = await result.db.prepare(
      'SELECT id FROM browser_push_subscriptions WHERE session_token_hash=?',
    ).bind(result.user.sessionTokenHash).first();
    return json({ publicKey: readVapidKey(process.env.NOOKLIE_WEB_PUSH_JWK)?.publicKey ?? null, active: Boolean(existing) });
  } catch {
    return json({ error: 'Não foi possível consultar os alertas deste dispositivo.' }, 503);
  }
}

export async function PUT(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return json({ error: 'Origem não permitida.' }, 403);
  }
  try {
    const result = await context();
    if (result instanceof Response) return result;
    if (!readVapidKey(process.env.NOOKLIE_WEB_PUSH_JWK)) {
      return json({ error: 'Os alertas do navegador estão temporariamente indisponíveis.' }, 503);
    }
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
      return json({ error: 'Inscrição inválida.' }, 400);
    }
    if (Number(request.headers.get('content-length')) > 4096) {
      return json({ error: 'Inscrição inválida.' }, 413);
    }
    const data = await request.json().catch(() => null);
    const endpoint = pushEndpoint(data?.endpoint);
    if (!endpoint || !validPushKey(data?.keys?.p256dh, 65) || !validPushKey(data?.keys?.auth, 16)) {
      return json({ error: 'Este navegador não conseguiu criar uma inscrição compatível.' }, 400);
    }

    const { db, user } = result;
    const writes = await db.batch([
      db.prepare(`DELETE FROM browser_push_subscriptions
        WHERE ((endpoint=?1 AND session_token_hash<>?2) OR (session_token_hash=?2 AND endpoint<>?1))
        AND EXISTS(SELECT 1 FROM d1_social_actors WHERE token_hash=?2)`).bind(endpoint.href, user.sessionTokenHash),
      db.prepare(`INSERT INTO browser_push_subscriptions(id,user_id,session_token_hash,endpoint,p256dh,auth_secret)
        SELECT ?1,user_id,?2,?3,?4,?5 FROM d1_social_actors WHERE token_hash=?2
        ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth_secret=excluded.auth_secret`)
        .bind(crypto.randomUUID(), user.sessionTokenHash, endpoint.href, data.keys.p256dh, data.keys.auth),
    ]);
    if (writes.some(write => !write.success)) throw Error('Unable to save push subscription');
    return writes[1].meta.changes ? json({ active: true }) : json({ error: 'Entre na sua conta novamente.' }, 401);
  } catch {
    return json({ error: 'Não foi possível ativar os alertas. Tente novamente.' }, 503);
  }
}

export async function DELETE(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return json({ error: 'Origem não permitida.' }, 403);
  }
  try {
    const result = await context();
    if (result instanceof Response) return result;
    const write = await result.db.prepare('DELETE FROM browser_push_subscriptions WHERE session_token_hash=?')
      .bind(result.user.sessionTokenHash).run();
    if (!write.success) throw Error('Unable to remove push subscription');
    return json({ active: false });
  } catch {
    return json({ error: 'Não foi possível desativar os alertas. Tente novamente.' }, 503);
  }
}
