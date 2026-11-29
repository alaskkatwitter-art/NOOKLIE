import { readFileSync } from 'node:fs';

export function browserPushAssetModule() {
  const script = readFileSync(new URL('../public/nooklie-push.js', import.meta.url), 'utf8');
  const cloud = readFileSync(new URL('../public/nooklie-push-cloud.png', import.meta.url)).toString('base64');
  return `
    const script = ${JSON.stringify(script)};
    const cloud = Uint8Array.from(atob(${JSON.stringify(cloud)}), char => char.charCodeAt(0));

    export function pushAsset(request) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return null;
      const path = new URL(request.url).pathname;
      if (path === '/nooklie-push.js') {
        return new Response(request.method === 'HEAD' ? null : script, { headers: {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-cache',
        } });
      }
      if (path === '/nooklie-push-cloud.png') {
        return new Response(request.method === 'HEAD' ? null : cloud, { headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400',
        } });
      }
      return null;
    }
  `;
}
