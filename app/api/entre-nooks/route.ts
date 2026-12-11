import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { monthlyWindow, weeklyQuestion, roomLabels, type RoomKind } from '@/lib/community/entre-nooks';
import { entreNooks } from '@/lib/database/d1-entre-nooks';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const respond = (data: object, status = 200) => NextResponse.json(data, { status, headers });
const fail = (error: string, status = 400) => respond({ error }, status);

async function current() {
  const db = getD1PreviewDatabase('auth');
  if (!db) return { error: fail('Entre Nooks está indisponível neste ambiente.', 503) };
  const hash = await getSessionTokenHash();
  if (!hash || !await db.prepare('SELECT 1 FROM d1_social_actors WHERE token_hash=?').bind(hash).first()) {
    return { error: fail('Entre na sua conta para participar.', 401) };
  }
  return { hub: entreNooks(db, hash) };
}

function isKind(value: unknown): value is RoomKind {
  return typeof value === 'string' && Object.hasOwn(roomLabels, value);
}
function isId(value: unknown): value is string {
  return typeof value === 'string' && uuid.test(value);
}

export async function GET(request: Request) {
  try {
    const { hub, error } = await current();
    if (!hub) return error;
    const p = new URL(request.url).searchParams;
    const view = p.get('view');
    if (view === 'month') {
      const month = monthlyWindow(p.get('month'));
      if (!month) return fail('Mês inválido.');
      const [summary, writingGoal] = await Promise.all([hub.monthly(month),hub.writingGoal(month)]);
      return respond({ ...summary, writingGoal });
    }
    if (view === 'week') return respond(await hub.week());
    if (view === 'common') return respond({ people: await hub.common() });
    if (view === 'stories') {
      const query = (p.get('q') ?? '').trim().slice(0,100);
      return respond({ stories: query ? await hub.stories(query, p.get('own') === '1') : [] });
    }
    const kind = p.get('kind');
    if (view === 'rooms' && isKind(kind)) return respond({ rooms: await hub.rooms(kind) });
    const id = p.get('id');
    const chapter = p.get('chapter');
    if (view === 'room' && isId(id) && (chapter === null || isId(chapter))) {
      const room = await hub.room(id, chapter);
      return room ? respond(room) : fail('Encontro não encontrado.', 404);
    }
    return fail('Seção inválida.');
  } catch (error) {
    console.error('Entre Nooks GET', error);
    return fail('Não foi possível carregar Entre Nooks.', 503);
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return fail('Acesso restrito.', 403);
    const { hub, error } = await current();
    if (!hub) return error;
    if (Number(request.headers.get('content-length')) > 8192) return fail('Texto muito longo.', 413);
    const raw = await request.text();
    const data = raw.length <= 4096 ? JSON.parse(raw || '{}') : {};
    if (!data || typeof data !== 'object') return fail('Pedido inválido.');
    if (data.action === 'weeklyQuestion') {
      const question = typeof data.question === 'string' ? data.question.trim() : '';
      if (!question || question.length > 500) return fail('Escreva uma pergunta de até 500 caracteres.');
      const { monday } = weeklyQuestion();
      if (data.week !== monday) return fail('A semana mudou. Atualize a página antes de salvar.',409);
      return await hub.saveWeek(monday,question) ? respond({ ok:true })
        : fail('Apenas a equipe de Comunidade e a administração podem editar a pergunta.',403);
    }
    if (data.action === 'writingGoal') {
      const month = typeof data.month === 'string' && monthlyWindow(data.month);
      const { wordsGoal, wordsWritten, storiesGoal } = data;
      if (!month || ![wordsGoal,wordsWritten,storiesGoal].every(value => Number.isSafeInteger(value) && value >= 0)
        || wordsGoal > 1000000 || wordsWritten > 1000000 || storiesGoal > 1000) return fail('Confira a meta e o mês.');
      return await hub.saveWritingGoal(month.key,wordsGoal,wordsWritten,storiesGoal)
        ? respond({ ok: true }) : fail('Não foi possível salvar a meta.',409);
    }
    if (data.action === 'create' && isKind(data.kind)) {
      const title = typeof data.title === 'string' ? data.title.trim() : '';
      const body = typeof data.body === 'string' ? data.body.trim() : '';
      const sprint = data.kind === 'sprint';
      if (!title || title.length > 100 || body.length > 600 || (sprint && ![25,50].includes(data.duration))
        || (!sprint && !isId(data.story))) return fail('Confira o título, a descrição e a história escolhida.');
      const id = await hub.create(data.kind,title,body,sprint ? null : data.story,sprint ? data.duration : (data.kind === 'club' ? 7 : 14) * 1440);
      return id ? respond({id},201) : fail('História indisponível ou limite diário de encontros atingido.',409);
    }
    if ((data.action === 'join' || data.action === 'leave') && isId(data.room)) {
      await hub.join(data.room,data.action === 'join');
      return respond({ ok: true });
    }
    if (data.action === 'say') {
      const body = typeof data.body === 'string' ? data.body.trim() : '';
      const room = data.room ?? null;
      const chapter = data.chapter ?? null;
      const reply = data.reply ?? null;
      if (!body || body.length > 1000 || (room !== null && !isId(room))
        || (chapter !== null && (!room || !isId(chapter))) || (reply !== null && !isId(reply))) {
        return fail('Escreva uma resposta de até 1.000 caracteres.');
      }
      return await hub.say(room,body,chapter,reply) ? respond({ ok: true },201)
        : fail('A conversa está encerrada, indisponível ou recebeu muitas mensagens seguidas.',409);
    }
    return fail('Pedido inválido.');
  } catch (error) {
    if (error instanceof SyntaxError) return fail('Pedido inválido.');
    console.error('Entre Nooks POST', error);
    return fail('Não foi possível concluir a ação.',503);
  }
}
