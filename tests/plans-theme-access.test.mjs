import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { canTestPlans } from '../lib/plans/pilot-access.ts';

const source = readFileSync(new URL('../app/planos/temas/[theme]/route.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const svg = '<svg xmlns="http://www.w3.org/2000/svg"><style>.x{animation:none}</style><circle r="1"/></svg>';
const tester = 'be272a49-1f7b-49ca-998f-d265029f4b34';

function loadRoute(userId, dbAvailable = true) {
  const exports = {};
  const queries = [];
  const db = {
    prepare: () => ({
      bind: theme => ({
        first: async () => {
          queries.push(theme);
          return theme === 'primavera' ? { svg } : null;
        },
      }),
    }),
  };
  const imports = {
    '@/lib/auth/session': { getAuthenticatedUserContext: async () => userId && { userId } },
    '@/lib/database/preview': { getD1PreviewDatabase: () => dbAvailable ? db : undefined },
    '@/lib/plans/pilot-access': { canTestPlans },
  };
  runInNewContext(compiled, { exports, require: path => imports[path], Response, URL });
  return { get: exports.GET, queries };
}

function request(get, theme, search = '') {
  return get(new Request(`https://nooklie.app/planos/temas/${theme}${search}`), {
    params: Promise.resolve({ theme }),
  });
}

test('direct SVG requests reject visitors and non-pilot accounts before querying assets', async () => {
  for (const userId of [null, 'ordinary-account']) {
    const { get, queries } = loadRoute(userId);
    const response = await request(get, 'primavera');
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(queries, []);
  }
  const { get, queries } = loadRoute(tester, false);
  assert.equal((await request(get, 'primavera')).status, 404);
  assert.deepEqual(queries, []);
});

test('pilot members receive SVGs with private caching and may request a still preview', async () => {
  const { get } = loadRoute(tester);
  const animated = await request(get, 'primavera');
  assert.equal(animated.status, 200);
  assert.equal(animated.headers.get('Content-Type'), 'image/svg+xml; charset=utf-8');
  assert.equal(animated.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(await animated.text(), svg);
  const still = await request(get, 'primavera', '?movimento=0');
  assert.doesNotMatch(await still.text(), /<style>/);
  assert.equal((await request(get, 'inesperado')).status, 404);
});
