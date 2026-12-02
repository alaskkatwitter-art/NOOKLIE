import type { HunspellInstance } from '@farscrl/hunspell-wasm';

async function dictionaryFile(part: 'aff' | 'dic') {
  const response = await fetch('/spelling/pt-BR.' + part + '.bin');
  if (!response.ok || !response.body) throw Error('Dicionário indisponível.');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

let loading: Promise<HunspellInstance> | undefined;
export function portugueseSpelling() {
  loading ??= Promise.all([import('@farscrl/hunspell-wasm'), dictionaryFile('aff'), dictionaryFile('dic')])
    .then(async ([module,aff,dic]) => {
      const factory = await module.loadModule();
      const affPath = factory.mountBuffer(aff, 'pt-BR.aff');
      const dicPath = factory.mountBuffer(dic, 'pt-BR.dic');
      try {
        return factory.create(affPath, dicPath);
      } finally {
        factory.unmount(affPath);
        factory.unmount(dicPath);
      }
    })
    .catch(error => { loading = undefined; throw error; });
  return loading;
}
