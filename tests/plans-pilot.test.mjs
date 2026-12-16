import assert from 'node:assert/strict';
import test from 'node:test';
import { canTestPlans } from '../lib/plans/pilot-access.ts';
import { normalized, splitManuscript } from '../app/planos/plan-data.ts';

test('plans pilot admission is restricted to the four named accounts', () => {
  const testers = [
    'be272a49-1f7b-49ca-998f-d265029f4b34',
    'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e',
    '145959b8-4cb1-4ceb-a559-cc3401129e49',
    '5c55af8e-7e04-4673-988a-9805e3568ffe',
  ];
  testers.forEach(id => assert.equal(canTestPlans(id), true));
  for (const identity of [null, undefined, 'astriddy', 'kevinday', '5685e19f-3d1e-4551-918d-036f7fa78aee']) {
    assert.equal(canTestPlans(identity), false);
  }
});

test('manuscript preview separates chapters and preserves untitled text and empty sections', () => {
  const text = 'Nota inicial\r\n\r\n# Prólogo\r\nVento e poeira.\r\nCapítulo 1 — A porta\r\n\r\n\r\nCapitulo 2\r\nDepois.';
  assert.deepEqual(splitManuscript(text).map(({ title, text }) => [title, text]), [
    ['Capítulo 1', 'Nota inicial'], ['Prólogo', 'Vento e poeira.'],
    ['Capítulo 1 — A porta', ''], ['Capitulo 2', 'Depois.'],
  ]);
  assert.deepEqual(splitManuscript('  \n '), []);
  assert.equal(normalized('   FICÇÃO  '), 'ficcao');
});
