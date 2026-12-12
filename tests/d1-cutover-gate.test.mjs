import assert from 'node:assert/strict';
import test from 'node:test';
import { cutoverFetch } from '../cloudflare/d1-cutover-gate.mjs';

test('public interface assets on the canonical domain are served without opening D1', async () => {
  const request = new Request('https://nooklie.app/nooklie-icon.svg');
  const env = {
    ASSETS: {
      fetch: incoming => {
        assert.equal(incoming, request);
        return new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } });
      },
    },
    NOOKLIE_DB: { prepare: () => assert.fail('A public asset does not need D1') },
  };
  const response = await cutoverFetch({}, request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/svg+xml');
  assert.equal(await response.text(), '<svg/>');
});

test('an internal D1 error returns a retryable response before a request can write', async t => {
  t.mock.method(console, 'error', () => {});
  const worker = { fetch: () => assert.fail('The application must stay gated') };
  const env = {
    NOOKLIE_DB: {
      prepare: () => ({
        first: async () => { throw new Error('D1_ERROR: internal error; reference = test'); },
      }),
    },
  };

  const post = new Request('https://nooklie.app/api/nook-posts', { method: 'POST' });
  const response = await cutoverFetch(worker, post, env);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Retry-After'), '15');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.match((await response.json()).error, /temporariamente indisponível/);

  const head = new Request('https://nooklie.app/feed', { method: 'HEAD' });
  const headResponse = await cutoverFetch(worker, head, env);
  assert.equal(headResponse.status, 503);
  assert.equal(await headResponse.text(), '');
});

test('profile GETs reuse a recent successful gate check, while writes check maintenance again', async () => {
  let reads = 0;
  let paused = false;
  const env = { NOOKLIE_DB: { prepare: () => ({
    first: async () => { reads++; return paused ? { value: '1' } : null; },
  }) } };
  const worker = { fetch: () => new Response('ok') };
  const profile = new Request('https://nooklie.app/perfil/nooklie');
  assert.equal((await cutoverFetch(worker, profile, env)).status, 200);
  assert.equal((await cutoverFetch(worker, profile, env)).status, 200);
  assert.equal(reads, 1);
  const chat = new Request('https://nooklie.app/api/chat');
  assert.equal((await cutoverFetch(worker, chat, env)).status, 200);
  assert.equal(reads, 2);
  paused = true;
  const write = new Request('https://nooklie.app/api/profile/update', { method: 'POST' });
  assert.equal((await cutoverFetch(worker, write, env)).status, 503);
  assert.equal(reads, 3);
  assert.equal((await cutoverFetch(worker, profile, env)).status, 503);
});

test('D1 overload on a profile request is reported as a temporary failure', async t => {
  t.mock.method(console, 'error', () => {});
  const env = { NOOKLIE_DB: { prepare: () => ({
    first: async () => { throw new Error('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.'); },
  }) } };
  const request = new Request('https://nooklie.app/api/public-profile/nooklie');
  const response = await cutoverFetch({ fetch: () => assert.fail('Overload must stay gated') }, request, env);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Retry-After'), '3');
});
