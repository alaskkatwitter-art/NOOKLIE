export type Tier = 'free' | 'cloud' | 'sky' | 'cosmo';
export const tiers: Tier[] = ['free', 'cloud', 'sky', 'cosmo'];

export const plans = {
  free: {
    name: 'Nooklie', price: 0, subtitle: 'Leia, escreva e publique',
    features: ['Biblioteca, listas, grifos e leitura offline', 'NookDocs, publicação e agendamento', 'Coautoria, leitura beta e comunidade'],
  },
  cloud: {
    name: 'NooklieCloud', price: 6, subtitle: 'Encontre sua próxima história',
    features: ['Radar com buscas salvas', 'Estantes automáticas', 'Busca entre grifos e notas', 'Avisos por obra, do seu jeito'],
  },
  sky: {
    name: 'NookSky', price: 12, subtitle: 'Cuide da obra inteira',
    features: ['Importação de capítulos em lote', 'Busca e revisão em vários capítulos', 'Guia de estilo por projeto', 'Conferência de publicação e relatório de leitura'],
  },
  cosmo: {
    name: 'NookCosmo', price: 18, subtitle: 'Prepare o original para publicar',
    features: ['Rodadas beta com versão fixa', 'Formulário e devolutiva de revisão', 'Aprovação editorial por versão', 'Prova de e-book e pacote de entrega'],
  },
} satisfies Record<Tier, {name: string; price: number; subtitle: string; features: string[]}>;

export type ToolId = 'radar' | 'shelves' | 'journal' | 'alerts' | 'import' | 'review' | 'style' | 'release' | 'analytics'
  | 'beta' | 'approval' | 'edition' | 'handoff';

export const workspaces = [
  { tier: 'cloud', tools: [['radar', 'Radar'], ['shelves', 'Estantes'], ['journal', 'Grifos e notas'], ['alerts', 'Avisos por obra']] },
  { tier: 'sky', tools: [['import', 'Importação'], ['review', 'Revisão em lote'], ['style', 'Guia de estilo'], ['release', 'Conferência'], ['analytics', 'Relatório de leitura']] },
  { tier: 'cosmo', tools: [['beta', 'Rodada beta'], ['approval', 'Aprovações'], ['edition', 'Prova de e-book'], ['handoff', 'Pacote editorial']] },
] as const satisfies readonly { tier: Tier; tools: readonly (readonly [ToolId, string])[] }[];

export type Chapter = { title: string; text: string; date: string; cover: string };

export const sampleChapters: Chapter[] = [
  { title: 'Capítulo 1 — O mapa', text: 'Lia abriu o mapa sobre a mesa. A torre de Avelar aparecia onde deveria estar o mar. «Talvez o mapa também saiba mentir», disse ela.', date: '2027-01-12', cover: '' },
  { title: 'Capítulo 2 — A ponte', text: 'Lia reconheceu a ponte de Avellar pela pedra verde no primeiro arco. Uma lanterna acesa os esperava do outro lado.', date: '2027-01-12', cover: '' },
  { title: 'Capítulo 3 — A maré', text: '', date: '', cover: '' },
];

export const sampleManuscript = sampleChapters.map(chapter => `${chapter.title}\n\n${chapter.text.trim()}`).join('\n\n');

export function splitManuscript(text: string): Chapter[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const chapters: Chapter[] = [];
  let current: Chapter | undefined;
  for (const line of lines) {
    const heading = line.trim().replace(/^#{1,6}\s+/, '');
    if (/^(cap[ií]tulo\s+\d+\b|pr[oó]logo\b|ep[ií]logo\b)/i.test(heading)) {
      current = { title: heading.slice(0, 160), text: '', date: '', cover: '' };
      chapters.push(current);
    } else {
      if (!current && !line.trim()) continue;
      if (!current) {
        current = { title: 'Capítulo 1', text: '', date: '', cover: '' };
        chapters.push(current);
      }
      current.text += line + '\n';
    }
  }
  return chapters.map(chapter => ({ ...chapter, text: chapter.text.trim() }));
}

export function normalized(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim();
}
