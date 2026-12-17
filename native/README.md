# Nooklie Native

APK de teste Android (`app.nooklie.nativepreview`). A interface é renderizada por componentes React Native e os dados vêm das APIs do Nooklie, com autenticação de piloto.

Execute `npm ci`, `npm run typecheck` e `npm run android` com o SDK Android disponível. O workflow `Native preview APK` gera o pacote instalável e verifica a assinatura e a ausência de dependências Android de WebView.

O app usa as rotas JSON já disponíveis. O catálogo de clubes, as capas e as prévias completas do Chat dependem da atualização correspondente no servidor. O Jornal usa `GET /api/news/article` para o catálogo e as matérias.
