import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const origin = 'https://nooklie.app';
const storyId = 'abcdef01-abcd-4000-8000-abcdef012345';
const script = readFileSync(new URL('../public/nooklie-push.js', import.meta.url), 'utf8');

function navigation({ status, saved = true } = {}) {
  const handlers = new Map();
  const requests = [];
  const assets = new Map([
    ['/leitura-offline.html', 'Biblioteca offline'],
    ['/leitura-offline.js', 'Leitor offline'],
  ]);
  runInNewContext(script, {
    self: { location: { origin }, addEventListener: (type, listener) => handlers.set(type, listener) },
    URL,
    Response,
    async fetch(request) {
      requests.push(request.url);
      if (status === undefined) throw new TypeError('Offline');
      return new Response('Servidor', { status });
    },
    caches: {
      async match(path, { cacheName }) {
        assert.equal(cacheName, 'nooklie-offline-shell-v1');
        if (saved && assets.has(path)) return new Response(assets.get(path));
      },
    },
  });
  return {
    requests,
    open(path, mode = 'navigate') {
      let response;
      handlers.get('fetch')({
        request: { method: 'GET', mode, url: new URL(path, origin).href },
        respondWith(result) { response = result; },
      });
      return response;
    },
  };
}

test('offline launch opens the shelf and a story link resumes the saved story', async () => {
  const { open } = navigation();
  for (const path of ['/', '/biblioteca/']) {
    assert.equal(await (await open(path)).text(), 'Biblioteca offline');
  }
  const response = await open('/historia/' + storyId.toUpperCase() + '/?from=feed');
  assert.equal(response.status, 302);
  const location = new URL(response.headers.get('location'));
  assert.equal(location.href, origin + '/leitura-offline.html?story=' + storyId);
  assert.equal(await (await open(location)).text(), 'Biblioteca offline');
  assert.equal(await (await open('/leitura-offline.js', 'same-origin')).text(), 'Leitor offline');
});

test('online responses and unrelated requests keep their normal behavior', async () => {
  const { open, requests } = navigation({ status: 200 });
  const path = '/historia/' + storyId;
  assert.equal(await (await open(path)).text(), 'Servidor');
  assert.deepEqual(requests, [origin + path]);
  assert.equal(open(path, 'cors'), undefined);
  assert.equal(open(path + '/novo-capitulo'), undefined);
  assert.equal(open('/historia/invalida'), undefined);
  assert.equal(open('https://example.com' + path), undefined);
  assert.equal((await navigation({ status: 404 }).open(path)).status, 404);
});

test('temporary outages use saved reading assets and preserve server errors without a cache', async () => {
  const { open } = navigation({ status: 503 });
  assert.equal((await open('/historia/' + storyId)).status, 302);
  assert.equal(await (await open('/leitura-offline.html')).text(), 'Biblioteca offline');
  assert.equal((await navigation({ status: 503, saved: false }).open('/')).status, 503);
  assert.equal((await navigation({ saved: false }).open('/')).type, 'error');
});

test('the installable web app links its offline shortcut to the shelf', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/nooklie.webmanifest', import.meta.url), 'utf8'));
  assert.ok(manifest.shortcuts.some(shortcut => shortcut.url === '/leitura-offline.html'));
});
