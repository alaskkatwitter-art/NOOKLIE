# Feed literário do Nooklie

A rota geral de https://nooklie.app/* usa nooklie-literary. O módulo origin.js é a cópia do módulo principal do Worker nooklie-cartinha-natal-2026, que mantém a integração do NookBusiness. As rotas mais específicas continuam independentes. Preservar a composição dos módulos ao retirar a carta de Natal. O cliente é carregado por HTMLRewriter. Atualizações na estrutura do feed e do compositor precisam testar os seletores do cliente.

O binding DB aponta para o D1 do site. Aplicar schema.sql antes da instalação. A inserção inicial classifica o histórico por vínculo e termos. O gatilho usa a categoria enviada pelo compositor durante uma publicação, sob reserva temporária por perfil. Clientes antigos usam a heurística. O NookCare original e a criação do post continuam no serviço de origem. Revisões com marcadores adultos elevam a classificação.

Com esbuild 0.28.2 no PATH, executar bash build.sh nesta pasta. Publicar /tmp/lit.mjs como main.js junto de origin.js, ambos como módulos JavaScript. Testar com node --test literary.test.mjs e os testes de paginação da raiz. Validar em tela estreita a navegação, o formulário, o menu e o diálogo do NookCare.

O ranking trabalha em janelas cronológicas de 20 itens. A cada cinco posições procura um autor com menos de 30 seguidores ainda não seguido, quando disponível. O histórico inclui até 40 escolhas explícitas, 40 curtidas, 40 salvamentos e 30 leituras. O leitor pode silenciar categorias e redefinir suas escolhas. Os filtros locais de palavras continuam no componente original.

A faixa etária é autodeclarada, com nova declaração disponível após 30 dias para menores. O padrão oculta conteúdo adulto. A proteção depende da classificação e cobre a rota web, sem apagar downloads prévios. Não há reconhecimento automático de imagens. A rota de piloto nativo e outros domínios exigem integração separada. O filtro dos catálogos ocorre após a paginação, por isso uma página pode conter menos resultados.
