# Nooklie para Android

Ao abrir o APK, aparece a mesma página inicial do nooklie.app. O site fornece a navegação, os temas e o conteúdo das áreas do Nooklie. A camada visual do Android adapta o cabeçalho, a barra de navegação, o feed e a biblioteca usando as cores do tema escolhido. O comando de recarregar aparece para falhas de conexão da página ativa. Deslize da lateral esquerda para abrir o menu. A barra inferior se recolhe ao rolar e volta com um gesto para cima a partir da parte de baixo da tela. O botão Voltar do Android fecha primeiro o menu aberto e depois usa o histórico da página.

O atalho **Leitor nativo** no menu do ícone abre o catálogo, a busca, o leitor e a biblioteca pessoal em telas Android. A plataforma e o leitor usam a mesma sessão dentro do app.

O app usa o seletor de arquivos do Android ao anexar arquivos. Os downloads de livros em PDF e EPUB e as exportações do NookDocs em TXT e Markdown abrem o seletor de salvamento nas versões do WebView que oferecem o suporte necessário.

## Compilar a prévia

Abra a pasta `android` no Android Studio com JDK 17 ou 21 e Android SDK 36. Para gerar o APK pela linha de comando, execute `./gradlew :app:assembleDebug`. O arquivo fica em `app/build/outputs/apk/debug/app-debug.apk`.

O identificador `app.nooklie.reader.preview` permite instalar a prévia ao lado do beta web `app.nooklie.beta`. Para atualizar uma prévia já instalada, use o mesmo identificador e o certificado usado no APK anterior.

## Gerar o bundle para Google Play

A variante de lançamento usa o identificador `app.nooklie`. Execute `./gradlew :app:bundleRelease` para gerar `app/build/outputs/bundle/release/app-release.aab`. No Android Studio também é possível gerar o bundle assinado pelo menu **Build > Generate Signed App Bundle or APK**.

Para enviar pela linha de comando, assine uma cópia do bundle com `jarsigner` e a chave de upload registrada no Play Console. Use a mesma chave de upload nas próximas versões e aumente o `versionCode`. O Google Play App Signing assina os APKs instalados pela loja.

## NookWidgets

A central fica em **Configurações → Configurar NookWidgets**. Cada widget também pode ser adicionado pelo seletor do Android e começa em modo discreto. A central permite ativar o conteúdo pessoal, exibir as imagens, escolher a cor e ajustar o fundo de cada instância.

A sincronização usa a sessão existente e a rota privada `/api/android/widgets`. Aplique a migração D1 `0059_nookwidgets_activity.sql` antes de publicar a versão do site que contém a rota. O APK continua consultando as APIs anteriores enquanto a rota de widgets estiver indisponível por ausência de implantação. Palavras do dia, capítulos e tempo de leitura registrados dependem da nova versão do servidor.

Os widgets atualizam ao abrir o app e depois de alterações salvas. O Android pode redesenhar os widgets em segundo plano sem consultar a rede. Cópias locais privadas expiram após 24 horas e são descartadas ao sair ou trocar de conta.
