import { readFileSync } from 'node:fs';

export function browserPushAssetModule() {
  const script = readFileSync(new URL('../public/nooklie-push.js', import.meta.url), 'utf8');
  const cloud = readFileSync(new URL('../public/nooklie-push-cloud.png', import.meta.url)).toString('base64');
  const androidAppLinks = [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'app.nooklie.beta',
      sha256_cert_fingerprints: ['75:B4:1F:71:88:7D:4D:6F:56:22:60:19:AE:B4:5A:5D:A2:AE:73:56:8D:12:B1:D2:5A:09:76:EA:78:91:2A:AC'],
    },
  }];
  return `
    const script = ${JSON.stringify(script)};
    const cloud = Uint8Array.from(atob(${JSON.stringify(cloud)}), char => char.charCodeAt(0));

    export function pushAsset(request) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return null;
      const { hostname, pathname: path } = new URL(request.url);
      if (path === '/.well-known/assetlinks.json' && (hostname === 'nooklie.app' || hostname === 'nooklie.app.')) {
        return new Response(request.method === 'HEAD' ? null : ${JSON.stringify(JSON.stringify(androidAppLinks))}, { headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300',
        } });
      }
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
