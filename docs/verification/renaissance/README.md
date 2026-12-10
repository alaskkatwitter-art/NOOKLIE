# Nooklie Renaissance · piloto de navegação

[Issue #130](https://github.com/alaskkatwitter-art/NOOKLIE/issues/130) · [Demonstração interativa](https://nooklie-renaissance-piloto-130.nooklie-the-app.workers.dev/)

## Base verificada em 10 de dezembro de 2026

| Superfície | Evidência |
| --- | --- |
| Site | O domínio `nooklie.app` aponta para o Worker `nooklie`. A versão `50ac9481-9cc9-4fc3-8fd0-c856c8e40afc` recebe 100% do tráfego e tem a revisão `768bee20c605f499f8f30a7f04fe11cc2e085cef` na anotação de deploy. A mesma revisão é a ponta de `release/android-web-0.9.1`. |
| Android distribuído pelo site | `Nooklie-0.9.2-Beta.apk`, com `versionName=0.9.2`, `versionCode=13` e pacote `app.nooklie.reader.preview.alertfix`, extraídos do manifesto do binário servido. O SHA‑256 desse arquivo e o do blob em `768bee20` são `3b85eaebc0491000991d34170c6cab26200a7e96732a649dae33f3b4deff7691`. |
| Fonte Android | `fix/android-0.9.2-leitura` (`2c1a4cf1819ef6af0e49d0c79ab1455d322bdfd5`) tem a versão 0.9.2, o método `markOpenedNotice` e o comportamento de voltar do feed encontrados no DEX. Essas evidências indicam a revisão candidata. A reprodução byte a byte da compilação e o status no Google Play ficaram pendentes. A árvore Android do commit web declara 0.7, enquanto carrega o APK 0.9.2 como artefato estático. |

## O que avaliar

- A barra usa `BottomNavigation` da Animate UI. Os destinos continuam sendo links do Next, a rota define a seleção e a preferência de ocultar o feed continua sendo aplicada.
- O menu lateral conserva o diálogo nativo e o gesto conserva a faixa do sistema para voltar. O piloto exige que o movimento tenha direção definida e evita iniciar o gesto sobre links e botões.
- A barra usa superfícies e rosa do tema ativo, com foco visível, alvos de toque de pelo menos 44 px e espaçamento para áreas seguras. O leitor tem um botão acessível além do gesto de revelar a barra.
- As transições de rota usam deslocamento menor. Rotas do leitor e de edição ficam fora da animação de entrada do conteúdo. A barra e os gestos respeitam `prefers-reduced-motion`.

A demo reaproveita os componentes e CSS do piloto, com navegação por hash e telas fictícias. Experimente as abas, abra o menu para trocar o tema e abra **Cidade de papel** para testar o botão de revelar a barra. O Worker da demo tem rota própria em `workers.dev` e funciona sem bindings, autenticação, dados reais ou contratação adicional.

![Comparativo da navegação e do menu no celular](comparativo-mobile.webp)

## Validação

- Builds Next e Vinext para Cloudflare concluídos com a flag ativa. No runtime local workerd, `/baixar`, `/biblioteca` e `/politicas` responderam com HTTP 200 e o marcador do piloto. Os chunks de entrada responderam com HTTP 200 e MIME JavaScript.
- Chromium em 390×844, 768×1024 e 1440×900 validou navegação, indicador da rota, histórico, tema após recarga, abertura por teclado, foco no diálogo e foco devolvido no Escape. A sessão de tablet usou movimento reduzido. Eventos de toque instrumentados confirmaram que o scroll vertical e o início na faixa reservada ao sistema não abrem o menu, enquanto um gesto horizontal deliberado abre.
- A demonstração hospedada abriu e navegou para a Biblioteca no Chrome. O mesmo HTML passou pelo fluxo de tema, leitura, revelação da barra e retorno de histórico em Chromium.
- Typecheck aprovado. Lint dos arquivos alterados sem erros. O lint global encontrou um erro preexistente de parsing de declaração em `lib/notifications/device-preview.d.mts`. Suíte com 260 de 264 testes aprovados, inclusive os dois novos de gesto. As quatro falhas de snapshot D1 e edição/exclusão de posts Supabase foram reproduzidas na revisão de produção.
- A suíte também exercita publicação, notificações e permissões do NookDocs. A aceitação completa ainda exige testar offline, upload e recuperação de rascunho através da interface, além de teclado/IME, WebView, voltar físico e áreas seguras em aparelhos Android reais. O redesign das demais áreas segue após a avaliação do piloto.

## Métricas locais

Três carregamentos frios por revisão em Chromium, com janela de 390×844, no mesmo runtime local workerd. Rota `/baixar`, seguida de abertura do menu pelo teclado. Os números abaixo são medianas, exceto pelo maior intervalo entre quadros. As medições avaliam uma página pública e não representam a experiência de campo ou do WebView.

| Medida | Base | Piloto |
| --- | ---: | ---: |
| JavaScript requisitado, gzip por arquivo | 174.744 B | 221.863 B |
| Chunks JavaScript | 46 | 47 |
| LCP | 84 ms | 88 ms |
| CLS | 0 | 0 |
| Maior duração de interação observada por execução | 24 ms | 32 ms |
| Intervalo mediano entre quadros | 16,7 ms | 16,7 ms |
| Maior intervalo entre quadros observado | 233,4 ms | 83,5 ms |
| Heap JS antes do menu | 4,68 MB | 4,79 MB |
| Heap JS após abrir o menu | 5,88 MB | 5,99 MB |

O piloto acrescentou 47.119 B de JavaScript comprimido (+27%). A amostra de eventos é um indicador de latência de laboratório e não estima INP de campo. A mediana entre quadros coincide com a cadência de 60 Hz do ambiente, com interrupções acima desse intervalo nas duas revisões. A confirmação em hardware Android fica pendente.

## Dependências e reversão

- `@animate-ui/react@2.4.6` usa MIT + Commons Clause. `motion@14.3.0` usa MIT. Os avisos foram copiados para `public/licencas/`. As versões diretas e transitivas estão fixadas no lockfile.
- O piloto é ativado no build com `NEXT_PUBLIC_NOOKLIE_RENAISSANCE=1`. Para reverter o comportamento, remova a flag e reconstrua. A revisão web usada para comparação está preservada em `release/android-web-0.9.1`.
- O build isolado pode ser gerado com `NEXT_PUBLIC_NOOKLIE_RENAISSANCE=1 npm run build:cloudflare-preview`. A demo pública usa um Worker separado sem D1, R2, segredos ou domínio de produção. Nenhum serviço pago foi contratado e nenhum APK/AAB foi gerado para este piloto.
