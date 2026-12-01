import assert from 'node:assert/strict';
import test from 'node:test';
import { cutoverFetch } from '../cloudflare/d1-cutover-gate.mjs';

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
