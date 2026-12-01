export type RecruitmentArticle = { title: string; summary: string; body: string };

export const roleGuideArticle: RecruitmentArticle = {
  title: 'O que cada cargo faz no Nooklie?',
  summary: 'Conheça as áreas da equipe, entenda os símbolos que aparecem no feed e saiba onde acompanhar as seleções.',
  body: `Se você já teve curiosidade sobre o que acontece nos bastidores do Nooklie, o Guia de cargos reúne as funções da equipe em um só lugar.

## Cargos de suporte
Moderação analisa denúncias e aplica as medidas previstas nas regras. O Secretário da Comunidade identifica ocorrências e as encaminha à equipe de Moderação. A Equipe Editorial apoia a escrita e a revisão de histórias. Design cuida das peças visuais. O Editor Legislativo redige e revisa as regras internas em linguagem clara e encaminha dúvidas jurídicas à administração. O símbolo azul identifica quem atua em suporte.

## Cargos sociais
O Jornal Nooklie apura e publica as novidades. A coordenação de mídias sociais prepara conteúdo para os canais oficiais. Eventos organiza atividades literárias. Comunidade acolhe quem chega e incentiva a participação. O Clube de Leitura promove leituras coletivas e conversas sobre as obras. O símbolo rosa identifica quem atua nessas áreas.

## Como acompanhar a seleção
Abra Vagas no menu e entre em Guia de cargos para conferir as atribuições de cada função. Em Minhas candidaturas, você pode acompanhar as próximas fases e conferir a decisão. Quem for aprovado recebe o acordo do cargo para ler e assinar antes de começar.`,
};

export function appointmentArticle(username: string, role: string, department: string): RecruitmentArticle {
  return {
    title: `Boas-vindas a @${username} na equipe do Nooklie`,
    summary: `@${username} assumiu o cargo de ${role} em ${department}.`,
    body: `Hoje damos as boas-vindas a @${username}, que passa a integrar a equipe do Nooklie como ${role} em ${department}.\n\nQuer saber o que cada função faz? Abra Vagas e consulte o Guia de cargos.`,
  };
}
