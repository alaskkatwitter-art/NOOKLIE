# Nooklie Renaissance · telas

[Issue #130](https://github.com/alaskkatwitter-art/NOOKLIE/issues/130) · [Demonstração](https://nooklie-renaissance-piloto-130.nooklie-the-app.workers.dev/) · [PR #131](https://github.com/alaskkatwitter-art/NOOKLIE/pull/131)

A extensão do piloto segue na branch `codex/nooklie-renaissance-piloto`, com a flag `NEXT_PUBLIC_NOOKLIE_RENAISSANCE=1`. A referência de produção e os dados do APK estão no [relatório do piloto](README.md). A demonstração usa o mesmo Worker isolado, sem bindings com produção.

| Tela | Alteração |
| --- | --- |
| Feed | Seções com seleção visual e alvos maiores. O diálogo de publicação usa a superfície do tema. Os componentes de publicação, paginação e histórico foram preservados. |
| Perfil | Abas compactas, com espaço para os nomes e preservação do tema da pessoa. O deslize a partir de uma aba exige 96 px e a faixa lateral de voltar é reservada. |
| Notificações | Seções agrupadas, cartões com distinção de leitura e feedback Animate UI com região de status. A apresentação das repreensões mantém as cores de nível. |
| Leitor | Indicador de posição na página via Animate UI, separado do progresso salvo, com a paleta do leitor e sem interceptar seleção ou comentários. |
| NookDocs | Alvos de toque maiores na biblioteca e menu do editor adaptado à largura disponível. Estado, seleção, salvamento, recuperação e revisão continuam nos fluxos existentes. |
| Biblioteca | Cabeçalho, visualizações e foco coerentes com o tema. Camadas fixas de blur removidas no piloto. |
| Central da Equipe | Controles de departamento com seleção e alvos maiores. Permissões e rotas continuam a cargo dos controles existentes. |
| Configurações | Grade no desktop, cartões empilhados no celular e controles com nome acessível e animação por transform. |
| Apoio | Tokens aplicados à área existente de doação voluntária. A aplicação não tem rota Premium e esta etapa não introduz cobrança. |

![Capturas da demonstração móvel](telas-mobile.webp)

## Verificação

- A demonstração passou no Chromium com larguras de 360, 768 e 1440 px. Foram verificados navegação, filtros de exemplo, leitura, rolagem, edição e recuperação do rascunho fictício, preferências e tema. A sessão de 768 px usou movimento reduzido.
- As páginas reais de notificações, configurações e biblioteca foram exercitadas no build Next com endpoints locais simulados. O teste conferiu a atualização do estado de leitura e do filtro, a requisição de alteração de privacidade por teclado e a persistência do tema ao mudar de tela.
- Builds Next e Vinext/Cloudflare aprovados. Lint das telas alteradas sem erros. A suíte registrou 260 de 264 testes aprovados, com as mesmas quatro falhas confirmadas na base do piloto.
- As capturas representam a prévia de interface, com conteúdo fictício. Elas não validam escrita offline, upload, recuperação em caso de falha de rede ou o WebView em Android físico. Os fluxos de publicação, rascunhos e permissões existentes não foram substituídos pelo comportamento da demo.

Para voltar à interface anterior, remova a flag e reconstrua. Esta etapa reaproveita as versões de Animate UI e Motion já fixadas no piloto. Produção, APK e dados reais ficam fora da publicação da demo.
