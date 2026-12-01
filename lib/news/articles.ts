export const readingAndConnectionsEditionSlug = 'grifos-coautoria-e-novidades';
export const entreNooksEditionSlug = 'entre-nooks';
export const readingEditionSlug = 'leitura-natal-e-apoio';
export const muralEditionSlug = 'mural-perfis-e-grupos';
export const openingEditionSlug = 'abertura-novidades-e-moderacao';

export const newsArticleSlugs = [readingAndConnectionsEditionSlug, entreNooksEditionSlug, readingEditionSlug, muralEditionSlug, openingEditionSlug, 'convites-e-vagas-moderacao', 'boas-vindas', 'originais', 'atualizacao-6-novembro-2026', 'doacoes-e-novidades', 'nooklie-de-volta'] as const;
export function isNewsArticle(value: unknown): value is typeof newsArticleSlugs[number] {
  return typeof value === 'string' && (newsArticleSlugs as readonly string[]).includes(value);
}

export const newsArticles = {
  [readingAndConnectionsEditionSlug]: {
    title: 'Grifos, coautoria e fanfics de presente',
    description: 'Marque seus trechos favoritos, vote no fim do capítulo e descubra o que mudou nas capas, nos stories e no feed.',
  },
  [entreNooksEditionSlug]: { title: 'Chegou o Entre Nooks', description: 'Descubra quem lê com você, troque bilhetes, entre em um clubinho e compartilhe o que marcou seu mês no Nooklie.' },
  [readingEditionSlug]: { title: 'Mais conforto para ler, selo de Natal e doação por Pix', description: 'Veja o que mudou na leitura e na edição de histórias, como ocultar fanfics sinalizadas com IA e onde apoiar o Nooklie.' },
  [muralEditionSlug]: { title: 'Respostas no mural, grupos maiores e novidades no perfil', description: 'Veja como responder e nooklar pelo mural, adicionar pronomes, trocar seu @ e acompanhar as visitas e os leitores de cada história.' },
  [openingEditionSlug]: { title: 'O Nooklie está aberto: novo endereço, novidades e regras de convivência', description: 'Conheça a vitrine do Nooklie, as novidades de 28 e 29 de novembro e os cinco níveis de repreensão. Saiba também como contestar uma medida.' },
  'convites-e-vagas-moderacao': { title: 'Autores e leitores mais perto: convites e vagas para moderação', description: 'Saiba como convidar leitores, acompanhar os novos cadastros e participar da seleção de 10 moderadores, com inscrições abertas de 20 de novembro a 12 de dezembro.' },
  'boas-vindas': { title: 'Boas-vindas ao Nooklie', description: 'Conheça os recursos e encontre seu próximo cantinho de leitura.' },
  'originais': { title: 'Um espaço para suas histórias originais', description: 'Conheça as opções para publicar e descobrir obras originais.' },
  'atualizacao-6-novembro-2026': { title: 'Novidades e correções do Nooklie', description: 'Personalização, capítulos, comentários e melhorias sugeridas pela comunidade.' },
  'doacoes-e-novidades': { title: 'Doação voluntária e novidades da ouvidoria', description: 'Conheça a meta mensal do Nooklie e veja o que mudou nas menções, nas notificações e na edição pelo celular.' },
  'nooklie-de-volta': { title: 'O Nooklie está de volta', description: 'Entenda por que o site ficou fora do ar, conheça o novo endereço e veja o que mudou para quem lê, escreve e participa da comunidade.' },
} satisfies Record<typeof newsArticleSlugs[number], {title:string;description:string}>;

export function isEditorialArticleId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export function articleHref(reference: string) {
  return isEditorialArticleId(reference) ? '/noticias/materia/' + reference : '/noticias/' + reference;
}
