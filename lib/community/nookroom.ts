export const decorCatalog = {
  wall: [
    { id: 'rose', name: 'Rosa antigo' },
    { id: 'dusk', name: 'Céu de fim de tarde' },
    { id: 'moon', name: 'Noite de lavanda' },
  ],
  rug: [
    { id: 'linen', name: 'Tapete de linho' },
    { id: 'berry', name: 'Tapete bordado' },
    { id: 'petal', name: 'Tapete de pétalas' },
  ],
  lamp: [
    { id: 'amber', name: 'Abajur de âmbar' },
    { id: 'cream', name: 'Abajur de papel' },
    { id: 'star', name: 'Luminária de estrela' },
  ],
  plant: [
    { id: 'fern', name: 'Samambaia' },
    { id: 'sprout', name: 'Brotinho' },
    { id: 'flowers', name: 'Vaso em flor' },
  ],
} as const;

export type Slot = keyof typeof decorCatalog;
export type Decor = Record<Slot, string>;
export const slots = Object.keys(decorCatalog) as Slot[];
export const slotNames: Record<Slot, string> = { wall: 'Parede', rug: 'Tapete', lamp: 'Luz', plant: 'Planta' };
export const defaultDecor: Decor = { wall: 'rose', rug: 'linen', lamp: 'amber', plant: 'fern' };

export const missions = [
  { id: 'read', title: 'Mais uma página', description: 'Registre leitura em 3 histórias diferentes de outras pessoas.', goal: 3, slot: 'wall', item: 'moon', href: '/explorar' },
  { id: 'save', title: 'Um lugar na estante', description: 'Adicione 2 histórias diferentes de outras pessoas às suas listas de leitura.', goal: 2, slot: 'rug', item: 'petal', href: '/biblioteca' },
  { id: 'write', title: 'História ao mundo', description: 'Publique um capítulo novo de uma das suas histórias.', goal: 1, slot: 'lamp', item: 'star', href: '/minhas-historias' },
  { id: 'invite', title: 'Portas abertas', description: 'Compartilhe seu convite. A missão avança quando outra conta confirma a visita pelo link.', goal: 1, slot: 'plant', item: 'flowers', href: null },
] as const;

export type MissionId = typeof missions[number]['id'];
export type RoomState = {
  revision: number;
  invitation: string;
  decor: Decor;
  month: string;
  progress: Record<MissionId, number>;
  claimed: MissionId[];
  unlocked: MissionId[];
  keepsakes: string[];
};

export function validDecoration(value: unknown, unlocked: MissionId[]): value is Decor {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== slots.length) return false;
  const decor = value as Partial<Decor>;
  return slots.every(slot => {
    const item = decor[slot];
    const reward = missions.find(mission => mission.slot === slot && mission.item === item);
    return decorCatalog[slot].some(option => option.id === item) && (!reward || unlocked.includes(reward.id));
  });
}

export function roomMonthLabel(month: string) {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(month + '-01T00:00:00Z'));
}

export function nookroomLoginDestination(value: string | null) {
  if (value === '/nookroom' || /^\/nookroom\/convite\?codigo=[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value ?? '')) {
    return value;
  }
  return null;
}
