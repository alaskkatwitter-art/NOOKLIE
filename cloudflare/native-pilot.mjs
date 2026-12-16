const pilotPath = '/api/native/pilot';
const cacheHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

function errorResponse(status, error, headers = {}) {
  return Response.json({ error }, { status, headers: { ...cacheHeaders, ...headers } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== 'nooklie.app') return errorResponse(404, 'Rota indisponível.');
    if (url.pathname !== pilotPath) return env.NOOKLIE_SITE.fetch(request);
    if (request.method !== 'GET') return errorResponse(405, 'Método inválido.', { Allow: 'GET' });

    const cookie = request.headers.get('Cookie') ?? '';
    const token = cookie.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1];
    if (!token) return errorResponse(401, 'Sessão indisponível.');

    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      const tokenHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      const account = await env.NOOKLIE_DB.prepare(`
        SELECT s.user_id, p.user_id AS admin_id
        FROM auth_sessions s
        JOIN auth_accounts a ON a.id = s.user_id
        LEFT JOIN platform_admins p ON p.user_id = s.user_id
        WHERE s.token_hash = ? AND a.account_status = 'active'
          AND julianday(s.expires_at) > julianday('now')
      `).bind(tokenHash).first();
      if (!account) return errorResponse(401, 'Sessão inválida.');

      const allowed = new Set((env.NOOKLIE_NATIVE_PILOT_IDS ?? '').split(',').map(id => id.trim()).filter(Boolean));
      if (allowed.size !== 4 || !account.admin_id || !allowed.has(account.user_id)) {
        return errorResponse(403, 'Piloto restrito.');
      }

      const resource = url.searchParams.get('resource');
      const upstream = new URL(url.origin);
      if (resource === 'profile') {
        upstream.pathname = '/api/auth/me';
        upstream.searchParams.set('summary', '1');
      } else if (resource === 'feed') {
        upstream.pathname = '/api/feed';
        const cursor = url.searchParams.get('before');
        if (cursor) upstream.searchParams.set('before', cursor);
      } else {
        return errorResponse(400, 'Recurso inválido.');
      }

      const response = await env.NOOKLIE_SITE.fetch(new Request(upstream, {
        headers: { Accept: 'application/json', Cookie: `toriland_session=${token}` },
        redirect: 'manual',
      }));
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        return errorResponse(503, 'Piloto indisponível.');
      }
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(cacheHeaders)) headers.set(name, value);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return errorResponse(503, 'Piloto indisponível.');
    }
  },
};
