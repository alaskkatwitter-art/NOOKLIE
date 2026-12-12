const publicInterfaceAssets = new Set([
  '/nooklie-icon.svg',
  '/nooklie-apple-touch-icon.png',
  '/nooklie.webmanifest',
  '/selo-natal-participante.svg',
]);

const readStatus = new WeakMap();
const readStatusTtl = 2500;

async function pauseStatus(db, readOnly) {
  const cached = readStatus.get(db);
  if (readOnly && cached && cached.expires > Date.now()) return cached.paused;
  const started = Date.now();
  const paused = await cutoverPaused(db);
  if ((readStatus.get(db)?.expires ?? 0) <= started + readStatusTtl) {
    readStatus.set(db, { paused, expires: started + readStatusTtl });
  }
  return paused;
}

export async function cutoverPaused(db) {
  return (await db.prepare("SELECT value FROM d1_runtime_flags WHERE key='cutover_paused'").first())?.value === '1';
}

export async function cutoverFetch(worker, request, env, ctx) {
  const url = new URL(request.url);
  if (
    env.ASSETS && (request.method === 'GET' || request.method === 'HEAD') &&
    url.origin === 'https://nooklie.app' && publicInterfaceAssets.has(url.pathname)
  ) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.ok || asset.status === 304) {
      const response = new Response(asset.body, asset);
      response.headers.set('Strict-Transport-Security', 'max-age=31536000');
      response.headers.set('X-Content-Type-Options', 'nosniff');
      return response;
    }
  }
  if (!env.NOOKLIE_DB) throw Error('D1 production binding missing');
  let paused;
  try {
    const profileRead = url.pathname === '/perfil' || url.pathname.startsWith('/perfil/') ||
      url.pathname.startsWith('/api/public-profile/') || url.pathname === '/api/content-media';
    const mayReuse = profileRead && (request.method === 'GET' || request.method === 'HEAD');
    paused = await pauseStatus(env.NOOKLIE_DB, mayReuse);
  } catch (error) {
    if (!(error instanceof Error) || !/D1_ERROR: (?:internal error|D1 DB is overloaded)/i.test(error.message)) {
      throw error;
    }
    console.error('D1 maintenance check temporarily unavailable', error.message);
    const message = 'O Nooklie está temporariamente indisponível. Tente novamente em alguns instantes.';
    const headers = {
      'Retry-After': /D1 DB is overloaded/i.test(error.message) ? '3' : '15',
      'Cache-Control': 'no-store',
      'X-Nooklie-Database': 'd1',
    };
    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: message }, { status: 503, headers });
    }
    return new Response(request.method === 'HEAD' ? null : message, { status: 503, headers });
  }
  if (paused) {
    const token = request.headers.get('x-nooklie-cutover-test');
    const actual = token && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), byte => byte.toString(16).padStart(2, '0')).join('');
    const allowed = actual && (await env.NOOKLIE_DB.prepare('SELECT value FROM d1_runtime_flags WHERE key=?').bind('cutover_test_sha256:' + actual).first())?.value === '1';
    if (!allowed) return Response.json({ error: 'O Nooklie está em manutenção. Tente novamente em alguns minutos.' }, { status: 503, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store', 'X-Nooklie-Database': 'd1' } });
  }
  const result = await worker.fetch(request, env, ctx);
  const response = new Response(result.body, result);
  response.headers.set('X-Nooklie-Database', 'd1');
  return response;
}
