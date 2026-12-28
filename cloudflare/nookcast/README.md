# NookCast
Na pasta cloudflare/nookcast execute node build.mjs e node test.mjs com Node 24, playwright-core acessível e CHROME apontando para Chromium. Os testes usam SQLite em memória.
Aplique schema.sql na D1 do site e publique dist.mjs como módulo nooklie-nookcast com binding DB e rota https://nooklie.app/nookcast*. O módulo ../archive/archive.mjs inclui a navegação de NookMe e NookCast no script home.js.
