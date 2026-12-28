# NookMe
Execute node build.mjs nesta pasta com as dependências do projeto. Use Node 24 e Playwright para executar node test.mjs (CHROME opcional).
Aplique schema.sql na D1 do site e implante dist.mjs como módulo do Worker nooklie-nookme com binding DB, rota https://nooklie.app/nookme*.
O script /acervo-literario/home.js também invoca nookMeLink de link.js para integrar a navegação. Preserve essa chamada ao atualizar o acervo.
Cada obra usa um registro comprimido com limite de 1.800.000 caracteres em base64. A senha opcional protege o conteúdo no navegador. Obras sem senha usam controle de acesso pela sessão. Não há recuperação de senha adicional. O PDF usa a impressão do navegador. A cópia para uma história vazia usa a API de capítulos em modo draft, sem notas nem imagens.
