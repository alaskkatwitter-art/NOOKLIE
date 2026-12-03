export const experiments = {
  hidden: { title: 'Histórias Escondidas', description: 'Descubra obras publicadas que tiveram pouco alcance no último mês.' },
  letters: { title: 'Correio Literário', description: 'Mande cartas decoradas pelas conversas privadas que vocês já aceitaram.' },
  collection: { title: 'NookCollection', description: 'Veja seus colecionáveis e descubra como desbloquear os próximos.' },
  studio: { title: 'NookStudio', description: 'Organize personagens, relações, cronologia e inspirações dos seus documentos do NookDocs.' },
} as const;

export type Experiment = keyof typeof experiments;
export type ExperimentState = { experiment: Experiment; released: number; enabled: number; rating: number | null; feedback: string | null };
export type LabState = { experiments: ExperimentState[]; staff: boolean; owner: boolean; pilot: boolean };

export const suggestionStatuses = {
  pending: 'Aguardando triagem',
  review: 'Em análise',
  planned: 'Planejada',
  building: 'Em desenvolvimento',
  implemented: 'Implementada',
  declined: 'Arquivada pela equipe',
} as const;
export type SuggestionStatus = keyof typeof suggestionStatuses;
export type Suggestion = {
  id: string; title: string; body: string; status: SuggestionStatus; votes: number; voted: number; own: number;
};
export type HiddenStory = {
  id: string; title: string; cover_url: string | null; cover_orientation: string | null; rating: string | null; username: string;
};
export const papers = { linen: 'Linho', moon: 'Lua de tinta' } as const;
export const seals = { cloud: 'Nuvem', rose: 'Rosa dos leitores' } as const;
export const envelopes = { classic: 'Clássico', star: 'Céu de histórias' } as const;
export const collectibles = {
  linen: { name: papers.linen, kind: 'Papel de carta', goal: 'Disponível desde o início.', symbol: '▤' },
  cloud: { name: seals.cloud, kind: 'Selo', goal: 'Disponível desde o início.', symbol: '☁' },
  classic: { name: envelopes.classic, kind: 'Envelope', goal: 'Disponível desde o início.', symbol: '✉' },
  moon: { name: papers.moon, kind: 'Papel de carta', goal: 'Cadastre sua primeira ficha no NookStudio.', symbol: '☾' },
  rose: { name: seals.rose, kind: 'Selo', goal: 'Tenha uma sugestão aprovada na Central.', symbol: '✿' },
  ring: { name: 'Anel de tinta', kind: 'Moldura de perfil', goal: 'Tenha uma sugestão aprovada na Central.', symbol: '◉' },
  sky: { name: 'Céu de papel', kind: 'Fundo de perfil', goal: 'Cadastre sua primeira ficha no NookStudio.', symbol: '✦' },
  star: { name: envelopes.star, kind: 'Envelope', goal: 'Envie sua primeira carta literária.', symbol: '✧' },
} as const;
export type Collection = {
  owned: string[]; frame: boolean; background: boolean; stickers: {id:string;image_url:string}[];
};
export type Letter = {
  id: string; thread_id: string; username: string; outgoing: number; created_at: string; body: string;
  paper: keyof typeof papers; seal: keyof typeof seals; envelope: keyof typeof envelopes;
};
export const cardKinds = {
  character: 'Personagens', relationship: 'Relações e genealogia', event: 'Linha do tempo', inspiration: 'Painel de inspiração',
} as const;
export type CardKind = keyof typeof cardKinds;
export type StudioDocument = { id: string; title: string };
export type StudioCard = {
  id: string; kind: CardKind; title: string; body: string; event_date: string | null; image: string | null;
  source_id: string | null; target_id: string | null; relationship: 'parent' | 'other' | null; revision: number;
};

export const labPaths = { hidden: 'historias-escondidas', letters: 'correio', collection: 'colecao', studio: 'nookstudio' } as const;
