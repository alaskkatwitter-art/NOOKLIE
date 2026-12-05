import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const source = dirname(require.resolve('dictionary-pt'));
const target = new URL('../public/spelling/', import.meta.url);

await mkdir(target, { recursive: true });
await Promise.all(['aff', 'dic'].map(async part => {
  const data = await readFile(join(source, 'index.' + part));
  await writeFile(new URL('pt-BR.' + part + '.bin', target), gzipSync(data, { level: 9 }));
}));
await writeFile(new URL('LICENSE-pt-BR.txt', target), await readFile(join(source, 'license')));

await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  resolve: { conditions: ['browser', 'production'] },
  build: {
    outDir: fileURLToPath(target),
    emptyOutDir: false,
    target: 'es2020',
    lib: {
      entry: fileURLToPath(new URL('../lib/nookdocs-spelling.worker.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'worker.mjs',
    },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
