# Navegação e planejamento privado

Implementação baseada em release/cloudflare fbb7bfc. Ainda não publicada.

Menu: Calendário e eventos agrupa atualizações e eventos na mesma página; Universos agrupa fandoms, favoritos e personagens; Equipe reúne integrantes e oportunidades; Conexões reúne convites e solicitações; Feed agrupa busca e respostas salvas; Ajuda e comunidade agrupa ouvidoria, políticas e doações.

O editor de histórias possui um painel de planejamento recolhível com enredo, personagens, capítulos, referências, URL externa, meta de palavras, progresso manual e tarefas privadas com calendário mensal. Salvar é explícito. Não agenda publicação. O planejamento externo permanece sujeito às permissões do serviço onde está hospedado.

A API /api/story-planning exige sessão ativa e autoria principal tanto para leitura quanto escrita. Coautores e equipe não recebem acesso por seus papéis. Dados ficam na tabela separada story_planning e não entram no objeto público da obra. Respostas usam private/no-store e gravação exige mesma origem. URLs aceitam apenas HTTP/HTTPS.

Validação: TypeScript; compilação Vinext; testes de acesso de anônimos e terceiros, proprietário, CSRF e validação de entrada; migração SQLite repetível e exclusão em cascata. Sem verificação visual ou teste autenticado em produção.

Publicação pendente: aplicar d1/migrations/0017_story_planning.sql ao D1 vinculado ao Worker nooklie, enviar o pacote gerado por build:vinext preservando todos os bindings e segredos da versão atual, e validar salvar/reabrir com autor e negar acesso a outra conta. A migração é aditiva; não é necessário pausar gravações. Nenhuma mudança foi feita no D1 de produção durante esta tarefa.
