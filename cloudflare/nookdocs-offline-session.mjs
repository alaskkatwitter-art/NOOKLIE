const responseHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

export async function nookdocsOfflineSession(request, database) {
  const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)toriland_session=([a-f0-9]{64})(?:;|$)/i)?.[1];
  if (!token) return Response.json({ error: 'Sessão indisponível.' }, { status: 401, headers: responseHeaders });
  if (!database) return Response.json({ error: 'NookDocs indisponível.' }, { status: 503, headers: responseHeaders });
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const session = await database.prepare(`
      SELECT actor.user_id, s.expires_at FROM d1_social_actors actor
      JOIN auth_sessions s ON s.token_hash=actor.token_hash
      WHERE actor.token_hash=?`).bind(hash).first();
    const expiresAt = Date.parse(session?.expires_at ?? '');
    if (!session || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      return Response.json({ error: 'Sessão indisponível.' }, { status: 401, headers: responseHeaders });
    }
    return Response.json({ accountId: session.user_id, expiresAt }, { headers: responseHeaders });
  } catch {
    return Response.json({ error: 'NookDocs indisponível.' }, { status: 503, headers: responseHeaders });
  }
}
