const pilotPath = '/api/native/pilot';
const cacheHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function errorResponse(status, error, headers = {}) {
  return Response.json({ error }, { status, headers: { ...cacheHeaders, ...headers } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== 'nooklie.app') return errorResponse(404, 'Rota indisponível.');
    if (url.pathname !== pilotPath) return env.NOOKLIE_SITE.fetch(request);
    const resource = url.searchParams.get('resource');
    const savingProgress = request.method === 'PUT' && resource === 'progress';
    if (request.method !== 'GET' && !savingProgress) {
      return errorResponse(405, 'Método inválido.', { Allow: 'GET, PUT' });
    }
    const origin = request.headers.get('Origin');
    if (savingProgress && origin && origin !== url.origin) return errorResponse(403, 'Acesso restrito.');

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

      const upstream = new URL(url.origin);
      const requestHeaders = new Headers({ Accept: 'application/json', Cookie: `toriland_session=${token}` });
      let body;
      if (resource === 'profile') {
        upstream.pathname = '/api/auth/me';
        upstream.searchParams.set('summary', '1');
      } else if (resource === 'feed') {
        upstream.pathname = '/api/feed';
        const cursor = url.searchParams.get('before');
        if (cursor) upstream.searchParams.set('before', cursor);
      } else if (resource === 'library') {
        upstream.pathname = '/api/library';
      } else if (resource === 'story' || resource === 'chapter') {
        const id = url.searchParams.get('id');
        if (!id || !uuid.test(id)) return errorResponse(400, 'Identificador inválido.');
        upstream.pathname = `${resource === 'story' ? '/api/stories/' : '/api/chapters/'}${id}`;
      } else if (resource === 'progress') {
        upstream.pathname = '/api/reading-progress';
        if (savingProgress) {
          const contentType = request.headers.get('Content-Type') ?? '';
          if (contentType.split(';')[0].trim().toLowerCase() !== 'application/json') {
            return errorResponse(415, 'Formato inválido.');
          }
          if (request.headers.get('X-Discovery-Account') !== account.user_id) {
            return errorResponse(409, 'A conta de leitura mudou.');
          }
          requestHeaders.set('Content-Type', 'application/json');
          requestHeaders.set('X-Discovery-Account', account.user_id);
          if (origin) requestHeaders.set('Origin', origin);
          body = request.body;
        } else {
          const chapter = url.searchParams.get('chapter');
          if (!chapter || !uuid.test(chapter)) return errorResponse(400, 'Capítulo inválido.');
          upstream.searchParams.set('chapter', chapter);
        }
      } else {
        return errorResponse(400, 'Recurso inválido.');
      }

      const response = await env.NOOKLIE_SITE.fetch(new Request(upstream, {
        method: request.method,
        headers: requestHeaders,
        ...(body ? { body, duplex: 'half' } : {}),
        redirect: 'manual',
      }));
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        return errorResponse(503, 'Piloto indisponível.');
      }
      if (response.ok && resource === 'story') {
        const { story, chapters } = await response.json();
        if (story?.publication !== 'published' || !Array.isArray(chapters)) {
          return errorResponse(404, 'História indisponível.');
        }
        const { id, title, description, cover_url, author, rating, content_warnings, has_content_warnings } = story;
        return Response.json({
          story: { id, title, description, cover_url, author, rating, content_warnings, has_content_warnings },
          chapters: chapters.filter(chapter => chapter.published).map(({ id, title, chapter_number, entry_kind }) =>
            ({ id, title, chapter_number, entry_kind })),
        }, { headers: cacheHeaders });
      }
      if (response.ok && resource === 'chapter') {
        const { chapter } = await response.json();
        if (!chapter?.published) return errorResponse(404, 'Capítulo indisponível.');
        const { id, story_id, title, body, author_notes, banner_url } = chapter;
        return Response.json({ chapter: { id, story_id, title, body, author_notes, banner_url } }, { headers: cacheHeaders });
      }
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(cacheHeaders)) headers.set(name, value);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return errorResponse(503, 'Piloto indisponível.');
    }
  },
};
