# Integração Android

O app usa o login do Nooklie e valida a sessão em `/api/auth/me`. Cadastros, recuperação de contas e autenticação da equipe usam as APIs existentes. As telas são renderizadas em React Native. Os links para os documentos de política abrem no navegador do aparelho.

## Build para a Play Store

A prévia mantém o pacote `app.nooklie.nativepreview`. A variante Play usa `app.nooklie`, o identificador do bundle anterior, e o código informado em `NOOKLIE_PLAY_VERSION_CODE`. Escolha um código maior que o último aceito na Play Console. O projeto Android gerado usa o SDK 36 do React Native.

A automação **Nooklie Android Play bundle** gera o AAB e permite assinar com a chave de upload cadastrada. Os segredos esperados são `NOOKLIE_PLAY_KEYSTORE_BASE64`, `NOOKLIE_PLAY_STORE_PASSWORD`, `NOOKLIE_PLAY_KEY_PASSWORD` e `NOOKLIE_PLAY_KEY_ALIAS`. Guarde esses valores fora do repositório. Sem a opção de assinatura, a automação entrega um AAB para assinar fora do GitHub.

## Validação antes do envio

Teste com uma conta comum e outra de equipe. Confira cadastro, recuperação, login, reabertura da sessão, leitura, salvamento, escrita, feed, denúncias, bloqueio, chat, notificações e exclusão com uma conta de teste. Compare a assinatura com o certificado de upload registrado na Play Console e confira a compatibilidade de páginas de memória de 16 KB no relatório do bundle. A publicação exige concluir as declarações da Play Console conforme o comportamento real do app e da infraestrutura.
