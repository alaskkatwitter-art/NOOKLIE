import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { cardKinds, envelopes, experiments, papers, seals, suggestionStatuses, type Experiment } from '@/lib/community/nooklie-labs';
import { nooklieLabs } from '@/lib/database/d1-nooklie-labs';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body: object, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
});
const fail = (error: string, status = 400) => reply({ error }, status);
const unavailable = () => fail('Ative este experimento no Nooklie Labs para acessar.', 403);
const saved = () => reply({ ok: true });
const key = <T extends object>(values: T, value: unknown): value is keyof T =>
  typeof value === 'string' && Object.hasOwn(values, value);
const id = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);
const text = (value: unknown, max: number, min = 0): value is string =>
  typeof value === 'string' && value.trim().length >= min && value.length <= max;

async function context() {
  const db = getD1PreviewDatabase('auth');
  if (!db) return { error: fail('Nooklie Labs está indisponível neste ambiente.', 503) };
  const hash = await getSessionTokenHash();
  const labs = hash ? await nooklieLabs(db, hash) : null;
  return labs ? { labs } : { error: fail('Entre na sua conta para participar.', 401) };
}

export async function GET(request: Request) {
  try {
    const { labs, error } = await context();
    if (!labs) return error;
    const query = new URL(request.url).searchParams;
    const view = query.get('view');
    if (view === 'suggestions') {
      const scope = query.get('scope') ?? 'public';
      const status = query.get('status');
      const page = Number(query.get('page') ?? 0);
      if (!Number.isInteger(page) || page < 0 || page > 500 || (status && !key(suggestionStatuses,status))) {
        return fail('Filtro inválido.');
      }
      if (scope !== 'mine' && scope !== 'queue' && scope !== 'public') return fail('Filtro inválido.');
      if (scope === 'queue' && !labs.staff) return fail('Acesso reservado à equipe.',403);
      const results = await labs.suggestions(scope,page,key(suggestionStatuses,status) ? status : null);
      return reply({ suggestions: results.slice(0,20), more: results.length > 20, staff: labs.staff });
    }
    if (view === 'feedback') return labs.staff ? reply({ reviews: await labs.reviews() }) : fail('Acesso reservado à equipe.',403);
    if (!view || view === 'state') return reply(await labs.state());
    if (!key(experiments,view)) return fail('Área inválida.');
    if (!await labs.enabled(view)) return unavailable();
    if (view === 'hidden') return reply({ stories: await labs.hiddenStories() });
    if (view === 'collection') return reply(await labs.collectionDetails());
    if (view === 'letters') return reply({ ...await labs.letters(), owned: await labs.collection() });
    const document = query.get('document');
    if (!document) return reply({ documents: await labs.documents() });
    if (!id(document)) return fail('Documento inválido.');
    const cards = await labs.cards(document);
    return cards ? reply({ cards }) : fail('Documento indisponível.',404);
  } catch (error) {
    console.error('Nooklie Labs GET', error instanceof Error ? error.message : '');
    return fail('Não foi possível carregar esta seção.',503);
  }
}

const views = { appearance: 'collection', receive: 'letters', letter: 'letters', card: 'studio', removeCard: 'studio' } as const;

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Origem não permitida.',403);
  try {
    const { labs, error } = await context();
    if (!labs) return error;
    if (Number(request.headers.get('content-length')) > 16384) return fail('Pedido muito longo.',413);
    const raw = await request.text();
    if (raw.length > 8192) return fail('Pedido muito longo.',413);
    const input = JSON.parse(raw);
    if (!input || typeof input !== 'object') return fail('Pedido inválido.');
    const { action, experiment, enabled, rating, body, title } = input;
    if (action === 'choose' || action === 'release') {
      if (!key(experiments,experiment) || typeof enabled !== 'boolean') return fail('Experimento inválido.');
      const done = action === 'choose' ? await labs.choose(experiment,enabled) : await labs.release(experiment,enabled);
      return done ? saved() : fail('Experimento indisponível para esta conta.',403);
    }
    if (action === 'suggest') {
      if (!text(title,100,3) || !text(body,1500,10)) return fail('Confira o título e descreva sua ideia em pelo menos 10 caracteres.');
      return await labs.suggest(title.trim(),body.trim()) ? saved() : fail('Você já enviou três sugestões nas últimas 24 horas.',429);
    }
    if (action === 'classify') {
      if (!labs.staff) return fail('Acesso reservado à equipe.',403);
      if (!id(input.id) || !key(suggestionStatuses,input.status)) return fail('Sugestão ou status inválido.');
      return await labs.classify(input.id,input.status) ? saved() : fail('Sugestão indisponível.',404);
    }
    if (action === 'vote') {
      if (!id(input.id) || typeof enabled !== 'boolean') return fail('Voto inválido.');
      return await labs.vote(input.id,enabled) ? saved() : fail('Sugestão indisponível.',404);
    }
    let feature: Experiment;
    if (action === 'feedback' && key(experiments,experiment)) feature = experiment;
    else if (key(views,action)) feature = views[action];
    else return fail('Ação inválida.');
    if (!await labs.enabled(feature)) return unavailable();
    if (action === 'feedback') {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !text(body,1000)) return fail('Dê uma nota entre 1 e 5.');
      await labs.feedback(feature,rating,body.trim());
      return saved();
    }
    if (action === 'appearance') {
      if ((input.kind !== 'frame' && input.kind !== 'background') || typeof enabled !== 'boolean') return fail('Preferência inválida.');
      return await labs.setAppearance(input.kind,enabled) ? saved() : fail('Desbloqueie o item primeiro.',403);
    }
    if (action === 'receive') {
      if (typeof enabled !== 'boolean') return fail('Preferência inválida.');
      await labs.letterPreferences(enabled);
      return saved();
    }
    if (action === 'letter') {
      const { thread, paper, seal, envelope } = input;
      if (!id(thread) || !text(body,2000,1) || !key(papers,paper) || !key(seals,seal) || !key(envelopes,envelope)) {
        return fail('Confira o destinatário, a decoração e o texto da carta.');
      }
      return await labs.sendLetter(thread,body.trim(),paper,seal,envelope) ? saved()
        : fail('Não foi possível enviar a carta. Confira a conversa, os itens desbloqueados e o limite diário.',409);
    }
    const { document, revision } = input;
    if (!id(document) || !Number.isSafeInteger(revision) || revision < 0) return fail('Documento ou revisão inválida.');
    if (action === 'removeCard') {
      if (!id(input.id) || !revision) return fail('Ficha inválida.');
      return await labs.removeCard(document,input.id,revision) ? saved() : fail('A ficha mudou. Recarregue e tente de novo.',409);
    }
    const { kind } = input;
    if (!key(cardKinds,kind) || !text(title,100,1) || !text(body,2500) || (revision > 0 && !id(input.id))) return fail('Confira os campos da ficha.');
    const date = kind === 'event' ? input.date || null : null;
    if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date)) return fail('Data inválida.');
    const image = kind === 'inspiration' ? input.image || null : null;
    if (image !== null && (typeof image !== 'string' || !image.startsWith('/api/nookdocs/images/' + document + '/') ||
      !id(image.slice(('/api/nookdocs/images/' + document + '/').length)))) return fail('Adicione uma imagem deste documento.');
    const source = kind === 'relationship' ? input.source : null;
    const target = kind === 'relationship' ? input.target : null;
    const relation = kind === 'relationship' ? input.relation : null;
    if (kind === 'relationship' && (!id(source) || !id(target) || source === target || !['parent','other'].includes(relation))) {
      return fail('Escolha dois personagens diferentes e o tipo de relação.');
    }
    return await labs.putCard(document,revision ? input.id : crypto.randomUUID(),kind,revision,title.trim(),body.trim(),
      date,image,source,target,relation) ? saved() : fail('Confira a relação, a revisão e o limite de 150 fichas por documento.',409);
  } catch (error) {
    if (error instanceof SyntaxError) return fail('Pedido inválido.');
    console.error('Nooklie Labs POST', error instanceof Error ? error.message : '');
    return fail('Não foi possível concluir a ação.',503);
  }
}
