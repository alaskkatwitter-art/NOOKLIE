export const reprimandLevels = {
  1: 'Orientação formal',
  2: 'Advertência oficial',
  3: 'Strike disciplinar',
  4: 'Suspensão temporária',
  5: 'Banimento permanente',
} as const;

export const reprimandRules = {
  respect: 'Respeito entre leitores e escritores',
  privacy: 'Conta e privacidade',
  copyright: 'Direitos autorais e traduções',
  classification: 'Classificação, avisos e conteúdo proibido',
  collaboration: 'Colaboração, autoria e créditos',
  moderation: 'Denúncias, reincidência e evasão de medidas',
  ai: 'Identificação e uso de inteligência artificial',
  training: 'Proteção de obras contra treinamento de IA',
} as const;

export const suspensionDays = [3, 7, 15, 30] as const;
export const permanentBanAppealEmail = 'appnookie@gmail.com';
export const reprimandPath = '/minhas-repreensoes';
export const reprimandId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const reprimandUsername = /^[a-z0-9_]{3,30}$/;
export const moderationDate = (value: string) =>
  new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

export type ReprimandLevel = keyof typeof reprimandLevels;
export type ReprimandRule = keyof typeof reprimandRules;
export type PersonalReprimand = {
  id: string;
  level: ReprimandLevel;
  rule: ReprimandRule;
  reason: string;
  applied_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  appeal_until?: string | null;
  delete_at?: string | null;
  active: number;
  appeal_status: 'pending' | 'upheld' | 'revoked' | null;
  decision_reason: string | null;
};
