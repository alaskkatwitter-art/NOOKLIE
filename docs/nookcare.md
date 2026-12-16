# NookCare

## Arquitetura

A implementação parte de `codex/comentarios-feed-e-selo-nookhelp` (`7d3801a`), que contém Workers, D1, R2, as rotas do feed e a interface web integrada ao Android. A branch padrão consultada (`51f7ac3`) usa a arquitetura anterior, sem esses diretórios. Antes de integrar, conferir a revisão que serve o Worker e levar o commit para a base Cloudflare correspondente.

| Área | Arquivos | Alteração |
| --- | --- | --- |
| Classificação e fluxo | `lib/nookcare/{classifier,server,client,moderation}.ts` | Regras em português, confirmação, fila privada e decisões |
| Publicações | `app/api/nook-posts/{route.ts,[id]/route.ts,attachments/route.ts,comments/[id]/route.ts,nookreads/route.ts,reposts/route.ts}`, `app/api/nook-comments/route.ts` | Validação no backend de conteúdo e edição, inclusive rotas de anexos e NookReads publicados no feed |
| Feed e notificações | `lib/database/{d1-feed,d1-mentions}.ts`, `app/feed/page.tsx`, formulários em `components/`, `app/configuracoes/conteudo/page.tsx` e `app/entre-nooks/EntreNooks.tsx` | Mantém visibilidade e notificações após publicação efetiva. Em Configurações, texto e imagens passam a ser enviados juntos, com o limite anterior de quatro imagens de até 10 MB cada |
| Modal | `public/nookcare/dialog.{mjs,css,d.mts}`, `app/layout.tsx` | SVG, foco, teclado, temas e movimento reduzido |
| Central | `app/moderacao/nookcare/`, `app/moderacao/page.tsx`, `app/moderacao/workspace.tsx`, `app/moderacao/repreensoes/page.tsx`, `app/api/moderation/nookcare/route.ts` | Fila, decisões, justificativas, reincidências e configuração com permissões existentes |
| Operação | `d1/migrations/0074_nookcare.sql`, `app/api/nookcare/revised/route.ts`, `cloudflare/deploy-preview.mjs` | Feature flag, métricas agregadas e migração aditiva |
| Testes | `tests/nookcare.test.mjs`, `tests/d1-http-integration.test.mjs`, `tests/community-improvements.test.mjs` | Classificador, fila, permissões, transações e exercício das rotas com SQLite |

## Fluxo e dados

- **Nível 0.** O formulário segue o fluxo de publicação.
- **Nível 1.** O Worker devolve um aviso. O envio confirmado segue o fluxo de publicação.
- **Nível 2.** A publicação e a sinalização são gravadas no mesmo lote D1. O caso guarda o texto enviado e o identificador do conteúdo para revisão.
- **Nível 3.** O envio confirmado grava o conteúdo na fila privada. O texto retido fica fora das tabelas públicas até a liberação. Nas edições, a versão publicada permanece disponível enquanto a alteração aguarda. Uma edição concorrente invalida a liberação da versão retida.
- A revisão no modal preserva o formulário e é contada sem gravar texto. O indicador mede revisões iniciadas, inclusive quando o autor decide abandonar o envio.
- Encaminhamentos usam a hierarquia da moderação. A configuração exige administração da plataforma ou a permissão `moderation.manage` no departamento de Moderação. O histórico registra quem alterou a configuração e os dados da alteração. A auditoria de ocorrências grava ator, decisão e justificativa. Aplicar uma punição continua sendo uma ação do sistema disciplinar existente.
- Anexos recém-enviados de casos retidos ficam no R2 privado. A API pública exige uma associação com conteúdo visível. Na fila, o anexo é servido a partir do caso e da sessão da equipe. Os dados necessários para a análise são removidos do caso após a decisão. O descarte solicita a remoção dos objetos do R2.
- A análise ocorre no backend apenas em tentativas de publicação. As regras são heurísticas em português brasileiro e podem errar em contextos novos, especialmente ironia, citações sem marcas e gírias regionais. O ajuste de expressões é literal e não aceita expressões regulares.

## Ativação após aprovação

1. Conferir a versão que serve o Worker e a ordem das migrações no D1 de destino. Aplicar a migração aditiva primeiro em um D1 isolado que já tenha a base Cloudflare. A configuração nasce desligada.
2. Usar o processo já existente de build e preparação do Worker. Habilitar `NOOKLIE_NOOKCARE=1` no candidato com autenticação D1. O script repassa a variável ao Worker.
3. Entrar em **Central de moderação → NookCare**, selecionar um espaço inicial e ativar a configuração. Usar sensibilidade equilibrada para o piloto.
4. Validar com contas de autor, moderador e administrador. Cobrir aprovação, anexos, exclusão de acesso, D1/R2, temas, WebView Android e comportamento após interrupção de conexão.
5. Expandir os espaços pelo mesmo painel somente após a aprovação visual e funcional.

## Rollback

Desligar **Ativar o NookCare** na central para interromper novas análises sem redeploy. Isso preserva a fila e as decisões existentes. Se precisar remover o código do Worker, publicar a versão anterior com `NOOKLIE_NOOKCARE=0` e manter a migração no D1. A fila privada continuará armazenada e volta a ser acessível com uma versão que inclua o painel. Resolver ocorrências abertas antes de remover definitivamente o código.

## Desempenho e custo

Sem bibliotecas adicionais ou serviços contratados. O caminho comum lê a configuração D1 uma vez por tentativa quando o recurso está habilitado. Uma sinalização ou retenção acrescenta a gravação do caso e da métrica agregada, além das escritas nos índices. Um envio confirmado após o modal faz outra requisição ao Worker. Anexos de casos retidos passam pelo R2 já usado pelo feed.

No Node local, com 500 amostras de 5.000 caracteres por cenário, o p95 da classificação foi de aproximadamente 0,62 ms para texto comum e 1,18 ms para uma entrada com letras isoladas repetidas. A medição exclui transporte, D1 e R2. A cobrança depende das linhas lidas e escritas, dos índices e da franquia do projeto. Medir no piloto com o painel da Cloudflare. [Preços do D1](https://developers.cloudflare.com/d1/platform/pricing/)

O Android usa a mesma interface web pelo WebView. O comportamento foi exercitado em Chromium com largura móvel e limitação de CPU. A validação em aparelho físico, com teclado virtual, upload real, instalação PWA e rede instável, é parte da aprovação funcional no ambiente candidato.
