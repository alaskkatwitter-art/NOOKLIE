# NookBusiness

Worker nooklie-business na rota https://nooklie.app/nookbusiness* com binding DB para o D1 do site. Acesso derivado da equipe ativa, sem mutação de permissões. O último comando de welcome.sql dispara avisos para toda a equipe ainda sem registro de boas-vindas. Aplicar schema.sql antes de publicar e welcome.sql somente após verificar a rota.

Para reproduzir o bundle, use esbuild 0.28.2 no PATH e preact 11.3.0, lucide-react 1.96.0 e fflate 0.8.4 disponíveis na resolução de módulos. Execute bash build.sh e node test.mjs nesta pasta. O módulo de saída fica em /tmp/business.mjs.

O arquivo é independente do NookDocs. As simulações continuam locais. Acesso ao arquivo exige vínculo ativo. A saída da equipe preserva as cópias.
