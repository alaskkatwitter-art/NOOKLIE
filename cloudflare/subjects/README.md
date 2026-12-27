# Assuntos do feed

Usar Node 24 nesta pasta e executar node build.mjs. O módulo /tmp/subjects.mjs é main.js do Worker nooklie-feed-assuntos. O módulo origin.js é main.js de nooklie-cartinha-natal-2026, incluindo NookBusiness. Manter o binding DB do D1 do site e aplicar schema.sql antes da publicação. A rota geral é https://nooklie.app/* e a reversão consiste em apontá-la de volta ao Worker de origem.

Para testar o cliente, executar python mobile.py com Playwright e Chromium. CHROME pode indicar o executável. O teste intercepta todas as requisições e simula o feed. Ao alterar a estrutura do feed ou do compositor, conferir seletores e integração. A classificação é registrada depois da confirmação da publicação. Posts antigos, pendentes de moderação e clientes sem seletor usam Conversa livre por padrão.
