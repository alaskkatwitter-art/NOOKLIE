import assert from 'node:assert/strict';
import test from 'node:test';
import { languages, messages, parseLanguage, translate } from '../lib/i18n/catalog.ts';

test('every interface message is available in all four languages', () => {
  for (const [source, values] of Object.entries(messages)) {
    assert.equal(values.length, 3);
    assert.equal(translate('pt-BR', source), source);
    for (const language of Object.keys(languages).slice(1)) {
      assert.ok(translate(language, source).trim());
      assert.equal(parseLanguage(language), language);
    }
  }
  assert.equal(translate('en', 'Escrever'), 'Write');
  assert.equal(translate('es', 'Senha'), 'Contraseña');
  assert.equal(translate('fr', 'Biblioteca'), 'Bibliothèque');
});

test('unknown languages and untranslated labels fall back safely', () => {
  for (const value of [null, '', 'it', 'constructor', '__proto__']) {
    assert.equal(parseLanguage(value), 'pt-BR');
  }
  for (const label of ['Novo recurso', 'constructor', '__proto__']) {
    assert.equal(translate('fr', label), label);
  }
});
