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
