export const roomLabels = {
  club: 'Clubinhos de leitura',
  sprint: 'Escreva comigo',
  review: 'Rodada de resenhas',
} as const;

export type RoomKind = keyof typeof roomLabels;

export type Person = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export type Story = { id: string; title: string; cover_url: string | null; cover_orientation?: string };
export type Room = {
  id: string; kind: RoomKind; title: string; body: string;
  story_id: string | null; story_title: string | null; story_cover: string | null; story_orientation?: string;
  ends_at: string; joined: number; owner: number; active: number; members: number; username: string;
};
export type Message = {
  id: string; body: string; username: string; display_name: string | null;
  chapter_title: string | null; reply_username: string | null;
};
export type ChapterUpdate = {
  id: string; title: string; story_title: string; published_at: string;
};
export type CirclePerson = Person & { reason: string };
export type Monthly = {
  writingGoal?: { words_goal: number; words_written: number; stories_goal: number; stories_published: number };
  stats: { stories: number; days: number; favorites: number; chapters: number };
  updates: ChapterUpdate[];
  circle: CirclePerson[];
  thanks: {id: string; title: string; body: string; person: Person}[];
};
export type RoomDetails = { room: Room; messages: Message[]; chapters: {id: string; title: string}[] };

const questions = [
  'Qual personagem você defenderia no tribunal sabendo que ele é culpado?',
  'Qual história você indicaria para alguém que quer voltar a ler?',
  'Que cena você gostaria de ler pela primeira vez de novo?',
  'Que personagem daria o pior conselho amoroso?',
  'Qual casal de uma história você gostaria de ver preso em um elevador?',
  'Que história você escolheria para uma noite de chuva?',
  'Que personagem você convidaria para escrever uma história com você?',
  'Qual clichê faz você abrir uma história na hora?',
];

const dayMs = 86_400_000;
const saoPauloOffset = 3 * 3_600_000;

export function weeklyQuestion(now = Date.now()) {
  const firstMonday = Date.UTC(2026, 10, 30);
  const index = Math.floor((now - saoPauloOffset - firstMonday) / (7 * dayMs));
  const monday = new Date(firstMonday + index * 7 * dayMs).toISOString().slice(0, 10);
  return { monday, question: questions[(index % questions.length + questions.length) % questions.length] };
}

export function monthlyWindow(month: string | null, now = Date.now()) {
  const current = new Date(now - saoPauloOffset).toISOString().slice(0, 7);
  const key = month ?? current;
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(key) || key > current) return null;
  const [year, monthNumber] = key.split('-').map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 7);
  return {
    key, startDay: key + '-01', nextDay: next + '-01',
    start: key + '-01T03:00:00.000Z', end: next + '-01T03:00:00.000Z',
  };
}

const cardPrefix = '✦ Entre Nooks · ';

export function noteMessage(storyId: string, body: string) {
  return `${cardPrefix}Bilhete\n${storyId}\n${body}`;
}

export function thanksMessage(body: string, shareAllowed: boolean) {
  return `${cardPrefix}${shareAllowed ? 'Agradecimento compartilhável' : 'Agradecimento'}\n${body}`;
}

export function readCommunityCard(text: string) {
  if (!text.startsWith(cardPrefix)) return null;
  const [kind, ...rest] = text.slice(cardPrefix.length).split('\n');
  if (kind === 'Agradecimento' || kind === 'Agradecimento compartilhável') {
    const body = rest.join('\n').trim();
    return body ? {title: 'Cartão de agradecimento', story: null, body, share: kind.endsWith('compartilhável')} : null;
  }
  if (kind !== 'Bilhete') return null;
  const [story, ...lines] = rest;
  const body = lines.join('\n').trim();
  return body && story && /^[a-f0-9-]{36}$/i.test(story) ? {title:'Uma história para você', story, body, share:false} : null;
}
