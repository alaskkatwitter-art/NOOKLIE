const publicInterfaceAssets = new Set([
  '/nooklie-icon.svg',
  '/nooklie-apple-touch-icon.png',
  '/nooklie.webmanifest',
]);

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
    paused = await cutoverPaused(env.NOOKLIE_DB);
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('D1_ERROR: internal error')) {
      throw error;
    }
    console.error('D1 maintenance check temporarily unavailable', error.message);
    const message = 'O Nooklie está temporariamente indisponível. Tente novamente em alguns instantes.';
    const headers = {
      'Retry-After': '15',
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
