type CatalogItem = { id: string; name: string; swatch: string; unlockAt?: number };

export const roomSlots = ['wall', 'rug', 'lamp', 'plant', 'print'] as const;
export const avatarSlots = ['skin', 'hair', 'outfit'] as const;
export const slots = [...roomSlots, ...avatarSlots];
export type Slot = typeof slots[number];
export type Decor = Record<Slot, string> & { bookArt?: string };
export type RoomCover = { id: string; title: string; cover_url: string };

export const decorCatalog: Record<Slot, readonly CatalogItem[]> = {
  wall: [
    { id: 'rose', name: 'Rosa antigo', swatch: '#b97887' },
    { id: 'dusk', name: 'Céu de fim de tarde', swatch: '#bd815f' },
    { id: 'moon', name: 'Noite de lavanda', swatch: '#7673a7' },
    { id: 'forest', name: 'Bosque depois da chuva', swatch: '#6d8e80' },
    { id: 'ginger', name: 'Terracota de livraria', swatch: '#b36f57' },
    { id: 'midnight', name: 'Céu de constelações', swatch: '#323861', unlockAt: 4 },
  ],
  rug: [
    { id: 'linen', name: 'Tapete de linho', swatch: '#d3b49e' },
    { id: 'berry', name: 'Tapete bordado', swatch: '#883f5b' },
    { id: 'petal', name: 'Tapete de pétalas', swatch: '#c67c95' },
    { id: 'checker', name: 'Xadrez de hortelã', swatch: '#84ad99' },
    { id: 'blue-stripes', name: 'Listras azul-noite', swatch: '#747da9' },
    { id: 'cloud', name: 'Tapete de nuvem', swatch: '#bacbe7', unlockAt: 2 },
  ],
  lamp: [
    { id: 'amber', name: 'Abajur de âmbar', swatch: '#d99953' },
    { id: 'cream', name: 'Abajur de papel', swatch: '#d3b49e' },
    { id: 'star', name: 'Luminária de estrela', swatch: '#f1ce82' },
    { id: 'mint', name: 'Abajur de vidro verde', swatch: '#96c9a7' },
    { id: 'mushroom', name: 'Abajur cogumelo', swatch: '#c46a66' },
    { id: 'lilac', name: 'Luz de concha', swatch: '#b899df', unlockAt: 3 },
  ],
  plant: [
    { id: 'fern', name: 'Samambaia', swatch: '#748653' },
    { id: 'sprout', name: 'Brotinho', swatch: '#a1a46c' },
    { id: 'flowers', name: 'Vaso em flor', swatch: '#cc6285' },
    { id: 'succulent', name: 'Suculenta', swatch: '#5a9a85' },
    { id: 'lavender', name: 'Vaso de lavanda', swatch: '#a08cbd' },
    { id: 'cherry', name: 'Cerejeira em miniatura', swatch: '#eb9cae', unlockAt: 2 },
  ],
  print: [
    { id: 'sparkle', name: 'Quadro de estrelas', swatch: '#ebbb9a' },
    { id: 'moon-garden', name: 'Pôster Jardim Lunar', swatch: '#8e82bb' },
    { id: 'reading-club', name: 'Pôster Clube da Leitura', swatch: '#85aa93' },
    { id: 'story-cover', name: 'Pôster com a capa da minha obra', swatch: '#d694ad' },
  ],
  skin: [
    { id: 'porcelain', name: 'Pele clara rosada', swatch: '#f4c0a8' },
    { id: 'sand', name: 'Pele bege', swatch: '#e7ae87' },
    { id: 'honey', name: 'Pele dourada', swatch: '#c98a60' },
    { id: 'copper', name: 'Pele acobreada', swatch: '#a86648' },
    { id: 'umber', name: 'Pele marrom', swatch: '#875038' },
    { id: 'ebony', name: 'Pele marrom-escura', swatch: '#583328' },
  ],
  hair: [
    { id: 'crop', name: 'Curto castanho', swatch: '#684043' },
    { id: 'coils', name: 'Cachos escuros', swatch: '#382737' },
    { id: 'long', name: 'Longo ondulado', swatch: '#673a4a' },
    { id: 'twin-buns', name: 'Coques ruivos', swatch: '#a4533d' },
    { id: 'braids', name: 'Tranças escuras', swatch: '#433042' },
    { id: 'shaved', name: 'Raspado', swatch: '#594043' },
  ],
  outfit: [
    { id: 'rose-pullover', name: 'Suéter de rosa', swatch: '#ce7596' },
    { id: 'denim', name: 'Jardineira azul', swatch: '#57749d' },
    { id: 'sage', name: 'Cardigã de sálvia', swatch: '#7ea183' },
    { id: 'plum-pajamas', name: 'Pijama de ameixa', swatch: '#8566a0' },
    { id: 'oversized-jacket', name: 'Jaqueta oversized lilás', swatch: '#ae9bd3' },
    { id: 'sport-stripes', name: 'Conjunto esportivo com listras', swatch: '#447b70' },
    { id: 'coquette-knit', name: 'Cardigã cereja com laço', swatch: '#bf4d64' },
    { id: 'stargazer', name: 'Suéter de constelações', swatch: '#495798', unlockAt: 2 },
    { id: 'petal-overalls', name: 'Jardineira de pétalas', swatch: '#c76f7e', unlockAt: 3 },
  ],
};

export const slotNames: Record<Slot, string> = {
  wall: 'Parede', rug: 'Tapete', lamp: 'Luz', plant: 'Planta', print: 'Pôster', skin: 'Pele', hair: 'Cabelo', outfit: 'Roupa',
};
export const defaultDecor: Decor = {
  wall: 'rose', rug: 'linen', lamp: 'amber', plant: 'fern', print: 'sparkle', skin: 'honey', hair: 'crop', outfit: 'rose-pullover',
};

export const missions = [
  { id: 'read', title: 'Mais uma página', description: 'Registre leitura em 3 histórias diferentes de outras pessoas.', goal: 3, slot: 'wall', item: 'moon', href: '/explorar' },
  { id: 'save', title: 'Um lugar na estante', description: 'Adicione 2 histórias diferentes de outras pessoas às suas listas de leitura.', goal: 2, slot: 'rug', item: 'petal', href: '/biblioteca' },
  { id: 'reading_days', title: 'Ritual de leitura', description: 'Leia histórias de outras pessoas em 5 dias diferentes neste mês.', goal: 5, slot: 'rug', item: 'blue-stripes', href: '/biblioteca' },
  { id: 'votes', title: 'Aplausos para a história', description: 'Curta 3 capítulos de histórias de outras pessoas neste mês.', goal: 3, slot: 'plant', item: 'lavender', href: '/explorar' },
  { id: 'write', title: 'História ao mundo', description: 'Publique um capítulo novo de uma das suas histórias.', goal: 1, slot: 'lamp', item: 'star', href: '/minhas-historias' },
  { id: 'invite', title: 'Portas abertas', description: 'Compartilhe seu convite. A missão avança quando outra conta confirma a visita pelo link.', goal: 1, slot: 'plant', item: 'flowers', href: null },
] as const;

export type MissionId = typeof missions[number]['id'];
export type RoomState = RoomUnlocks & {
  revision: number;
  invitation: string;
  decor: Decor;
  month: string;
  progress: Record<MissionId, number>;
  claimed: MissionId[];
  keepsakes: string[];
  covers: RoomCover[];
};

export type RoomUnlocks = { unlocked: MissionId[]; rescueCount: number };

export function decorAccess(slot: Slot, item: string, unlocks: RoomUnlocks) {
  const option = decorCatalog[slot].find(entry => entry.id === item);
  if (!option) return null;
  const mission = missions.find(entry => entry.slot === slot && entry.item === item);
  const available = (!mission || unlocks.unlocked.includes(mission.id)) && (option.unlockAt ?? 0) <= unlocks.rescueCount;
  return { available, mission, unlockAt: option.unlockAt, name: option.name, swatch: option.swatch };
}

export function validDecoration(value: unknown, unlocks: RoomUnlocks): value is Decor {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const decor = value as Decor;
  if (Object.keys(decor).some(key => key !== 'bookArt' && !slots.some(slot => slot === key))) return false;
  if (decor.bookArt !== undefined && (typeof decor.bookArt !== 'string' || !/^[0-9a-f-]{36}$/i.test(decor.bookArt))) return false;
  return slots.every(slot => decorAccess(slot, decor[slot] ?? (slot === 'print' ? defaultDecor.print : ''), unlocks)?.available);
}

export function restoreDecoration(value: unknown, unlocks: RoomUnlocks): Decor {
  const restored = { ...defaultDecor };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const saved = value as Partial<Record<Slot, unknown>>;
    for (const slot of slots) {
      const item = saved[slot];
      if (typeof item === 'string' && decorAccess(slot, item, unlocks)?.available) restored[slot] = item;
    }
  }
  return restored;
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
