# NookBusiness

Worker nooklie-business na rota https://nooklie.app/nookbusiness* com binding DB para o D1 do site. Acesso derivado da equipe ativa, sem mutação de permissões. O último comando de welcome.sql dispara avisos para toda a equipe ainda sem registro de boas-vindas. Aplicar schema.sql antes de publicar e welcome.sql somente após verificar a rota.

Para reproduzir o bundle, use esbuild 0.28.2 no PATH e preact 11.3.0, lucide-react 1.96.0 e fflate 0.8.4 disponíveis na resolução de módulos. Execute bash build.sh e node test.mjs nesta pasta. O módulo de saída fica em /tmp/business.mjs.

O arquivo guarda versões do NookDocs separadamente, sem alterar documentos. A saída da equipe preserva as cópias e bloqueia o acesso. Aplicar integration.sql antes de publicar a integração nas telas.

O layout carrega /nookbusiness/site.js. Enquanto o layout novo não estiver no pacote principal, manter esse script no HTMLRewriter da rota geral, inclusive ao encerrar a carta de Natal. A inicialização é idempotente. Os controles das páginas usam Shadow DOM e os componentes de edição são carregados sob demanda. Não repetir o envio de boas-vindas ao atualizar o site.

NookStudio em teste privado. O identificador fixo studioOwner controla o acesso ao editor, à API e à visualização. A conta também precisa do acesso ao NookBusiness para o carregamento na interface. Aplicar studio.sql uma vez antes de publicar. A rota /nookbusiness/studio usa a sessão do site e verifica privacidade e bloqueios. A coleção fica limitada a três rascunhos privados e uma decoração ativa. Os cinco temas ilustrados permanecem salvos, mas estão temporariamente suspensos no boot e nas rotas de temas. Ao reativar, preservar as rotas e o carregamento sob demanda do Studio.
