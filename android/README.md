# Nooklie para Android

Esta prévia usa telas Android para pesquisar histórias públicas, abrir sinopses e sumários e ler capítulos. O leitor permite ajustar o tamanho da fonte e navegar entre capítulos. Os dados vêm da API pública do Nooklie. A prévia não pede credenciais, não baixa capítulos e abre a versão web quando a pessoa escolhe “Abrir no site”.

## Compilar a prévia

Abra a pasta `android` no Android Studio com JDK 17 ou 21 e Android SDK 35. Para gerar o APK pela linha de comando, execute `./gradlew :app:assembleDebug`. O arquivo fica em `app/build/outputs/apk/debug/app-debug.apk`.

O identificador `app.nooklie.reader.preview` permite instalar a prévia ao lado do beta web `app.nooklie.beta`. O APK de depuração é para testes. Uma distribuição que atualize o beta existente precisa conservar o identificador e usar sua chave original de assinatura.
