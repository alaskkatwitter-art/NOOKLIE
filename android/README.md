# Nooklie para Android

A prévia tem catálogo, busca, leitor e biblioteca pessoal em telas Android. O menu **Meu Nooklie** abre as áreas da plataforma, como feed, chat, editor, NookDocs, perfil e jornal, na interface web integrada ao app. O login usa a página oficial e a biblioteca nativa usa a mesma sessão para carregar as histórias salvas.

A prévia usa a API e o conteúdo em produção. Notificações fora do app, downloads e leitura offline precisam de validação própria no Android.

## Compilar a prévia

Abra a pasta `android` no Android Studio com JDK 17 ou 21 e Android SDK 35. Para gerar o APK pela linha de comando, execute `./gradlew :app:assembleDebug`. O arquivo fica em `app/build/outputs/apk/debug/app-debug.apk`.

O identificador `app.nooklie.reader.preview` permite instalar a prévia ao lado do beta web `app.nooklie.beta`. O APK de depuração é para testes. Uma distribuição que atualize o beta existente precisa conservar o identificador e usar sua chave original de assinatura.
