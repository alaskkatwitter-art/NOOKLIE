export type ApplicationPhase = {
  phase: number;
  title: string;
  prompt: string;
  due_at: string;
  response: string | null;
  submitted_at: string | null;
};

export type ApplicationInterview = ApplicationPhase & { history: ApplicationPhase[] };

const exercises: Record<string, string> = {
  'coordenador-de-redes-sociais': 'Uma mostra de fanfics abre na próxima semana. Escreva uma legenda curta para divulgar a abertura e descreva como você adaptaria o conteúdo para um vídeo curto.',
  moderacao: 'Uma discussão sobre uma obra vira ataque pessoal no feed. Duas pessoas enviam versões diferentes do ocorrido. Explique o que você verificaria, qual medida tomaria e como comunicaria a decisão.',
  'jornal-nooklie': 'Proponha uma pauta sobre o que faz alguém continuar lendo uma fanfic. Escreva o título, um parágrafo de abertura e duas perguntas para entrevistar uma autora.',
  'equipe-editorial': 'Imagine que uma autora pede ajuda com uma sinopse que revela o desfecho. Explique como daria a devolutiva e escreva um exemplo curto de sinopse que desperte curiosidade.',
  eventos: 'Proponha uma atividade de escrita de fim de semana para pessoas iniciantes. Explique como participar, apresente um cronograma curto e sugira como acolher quem chegar depois do início.',
  design: 'Descreva um banner para uma maratona de leitura. Especifique a hierarquia das informações, as escolhas de contraste e como manteria a leitura em telas pequenas.',
  comunidade: 'Uma pessoa nova publica que está perdida e recebe uma resposta ríspida. Escreva como você acolheria a pessoa e explique o que faria para encaminhar o conflito.',
  'clube-de-leitura': 'O clube tem uma semana para ler uma história de seis capítulos. Proponha um ritmo de leitura e duas perguntas que ajudem a conversar sobre a obra sem revelar o final.',
};

export function interviewPrompt(slug: string) {
  const exercise = exercises[slug] ?? 'Descreva uma situação comum neste departamento e mostre como você lidaria com ela, desde a primeira ação até a comunicação com a equipe.';
  return exercise + '\n\nExplique suas escolhas e diga o que faria se tivesse pouco tempo. Use uma situação fictícia e entregue a resposta em texto, com até 8.000 caracteres.';
}

export const interviewCriteria = [
  'Clareza da resposta e justificativa das escolhas',
  'Adequação à rotina do departamento',
  'Cuidado com a comunidade e viabilidade da proposta',
];

export const applicationQuestionTemplates = [
  'Por que você quer fazer parte deste departamento?',
  'Qual é sua disponibilidade semanal para as atividades da equipe?',
  'Conte uma experiência que te preparou para esta vaga.',
  'Como você lidaria com uma divergência dentro da equipe?',
];

export function interviewTemplates(department: string) {
  return [
    { title: 'Atividade prática', prompt: interviewPrompt(department) },
    { title: 'Entrevista escrita', prompt: '1. Por que você quer fazer parte deste departamento?\n2. Conte como lidou com um imprevisto em um trabalho em grupo.\n3. Qual é sua disponibilidade para participar da equipe?' },
    { title: 'Análise de caso', prompt: 'Imagine que duas demandas urgentes chegam ao mesmo tempo. Explique o que você faria primeiro, como organizaria o restante e como manteria a equipe informada.' },
    { title: 'Portfólio', prompt: 'Envie até três links para trabalhos seus que ajudem a conhecer sua experiência. Explique sua contribuição em cada trabalho e por que escolheu esses exemplos.' },
  ];
}
