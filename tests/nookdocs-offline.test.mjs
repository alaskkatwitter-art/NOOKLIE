import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { IDBFactory } from 'fake-indexeddb';
import { nookdocsOfflineSession } from '../cloudflare/nookdocs-offline-session.mjs';

const script = readFileSync(new URL('../public/nooklie-push.js', import.meta.url), 'utf8');
const origin = 'https://nooklie.app';
const first = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const second = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const documentId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

function browser() {
  const indexedDB = new IDBFactory();
  let account = first;
  let online = true;
  const broadcasts = [];

  async function fetchRequest(input) {
    if (!online) throw new TypeError('Network is offline');
    const url = new URL(typeof input === 'string' ? input : input.url, origin);
    if (url.pathname === '/api/auth/logout') {
      account = null;
      return Response.json({ ok: true });
    }
    if (url.pathname === '/api/auth/login') {
      account = second;
      return Response.json({ user: { id: second } });
    }
    if (!account) return new Response(null, { status: 401 });
    if (url.pathname === '/api/nookdocs/offline-session') {
      return Response.json({ accountId: account, expiresAt: Date.now() + 60_000 });
    }
    assert.equal(url.pathname, '/api/nookdocs');
    return Response.json({
      accountId: account,
      document: { id: documentId, title: 'Rascunho privado', body: 'Ficção', updated_at: '2026-12-20' },
    });
  }

  function createWorker() {
    const events = new Map();
    runInNewContext(script, {
      indexedDB, Response, URL, URLSearchParams, AbortSignal,
      caches: { open: async () => ({ addAll: async () => {} }) },
      fetch: fetchRequest,
      self: {
        location: { origin },
        clients: { matchAll: async () => [{ postMessage: message => broadcasts.push(message.type) }] },
        addEventListener: (type, handler) => events.set(type, handler),
      },
    });
    return {
      docs(action, id, accountId) {
        return new Promise(resolve => events.get('message')({
          data: { type: 'nookdocs-offline', action, id, accountId },
          ports: [{ postMessage: resolve }], waitUntil() {},
        }));
      },
      auth(name) {
        return new Promise(resolve => events.get('fetch')({
          request: new Request(origin + '/api/auth/' + name, { method: 'POST' }),
          respondWith: resolve,
        }));
      },
    };
  }

  return {
    createWorker,
    broadcasts,
    setOnline(value) { online = value; },
    setAccount(value) { account = value; },
  };
}

test('offline NookDocs protects a previous account across logout, account switching and worker restart', async () => {
  const fixture = browser();
  const worker = fixture.createWorker();
  assert.equal((await worker.docs('save', documentId, first)).entries.length, 1);
  fixture.setOnline(false);
  assert.equal((await fixture.createWorker().docs('read', documentId)).document.body, 'Ficção');
  fixture.setOnline(true);
  assert.equal((await worker.auth('logout')).status, 200);
  assert.ok(fixture.broadcasts.includes('nookdocs-offline-lock'));
  fixture.setOnline(false);
  assert.ok((await fixture.createWorker().docs('list')).error);
  fixture.setOnline(true);
  assert.equal((await worker.auth('login')).status, 200);
  assert.equal((await worker.docs('list')).entries.length, 0);
  assert.ok((await worker.docs('list', undefined, first)).error);
  assert.equal((await worker.docs('read', documentId)).document, undefined);
  fixture.setAccount(first);
  assert.equal((await worker.docs('list')).entries[0].id, documentId);
});

test('offline NookDocs session endpoint rejects anonymous and expired sessions', async () => {
  const request = new Request(origin + '/api/nookdocs/offline-session');
  assert.equal((await nookdocsOfflineSession(request, null)).status, 401);
  const authenticated = new Request(request.url, { headers: { Cookie: 'toriland_session=' + 'a'.repeat(64) } });
  const future = new Date(Date.now() + 60_000).toISOString();
  const database = expires_at => ({ prepare: () => ({ bind: () => ({ first: async () => ({ user_id: first, expires_at }) }) }) });
  assert.equal((await nookdocsOfflineSession(authenticated, database('2020-01-01T00:00:00Z'))).status, 401);
  const response = await nookdocsOfflineSession(authenticated, database(future));
  assert.deepEqual(await response.json(), { accountId: first, expiresAt: Date.parse(future) });
  assert.match(response.headers.get('Cache-Control'), /no-store/);
});
