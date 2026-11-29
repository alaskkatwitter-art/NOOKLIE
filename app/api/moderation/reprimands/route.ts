import { sameOrigin } from '@/lib/chat/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Reprimands, getReprimandAccess } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { evidenceKey, evidenceLinks, evidenceType, prepareEvidence } from '@/lib/moderation/reprimand-evidence';
import { reprimandId, reprimandRules, reprimandUsername, suspensionDays, type ReprimandRule } from '@/lib/moderation/reprimands';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: object, status = 200) => Response.json(body, { status, headers });
const fail = (error: string, status: number) => reply({ error }, status);

async function context() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!hash) return fail('Entre na sua conta.', 401);
  if (!db) return fail('Central de repreensões indisponível.', 503);
  const access = await getReprimandAccess(db, hash);
  if (!access?.max_level) return fail('Você não tem acesso à central de repreensões.', 403);
  return { hash, maxLevel: access.max_level, repo: d1Reprimands(db) };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (/permission required/.test(message)) return fail('Você não tem permissão para esta ação.', 403);
  if (/unavailable|UNIQUE constraint failed/.test(message)) return fail('A ocorrência já foi atualizada ou está indisponível. Recarregue o histórico.', 409);
  if (/Invalid reprimand/.test(message)) return fail('Confira a medida, o prazo e a justificativa.', 400);
  console.error('Moderation reprimands:', error);
  return fail('Não foi possível concluir a ação.', 500);
}

function levelDecision(level: number, days: number, maxLevel: number) {
  if (!Number.isInteger(level) || level < 1 || level > 5 || (level === 4 && !suspensionDays.some(day => day === days))) {
    return fail('Selecione um nível e um prazo válido para suspensão.', 400);
  }
  if (level > maxLevel) return fail('Seu cargo não pode aplicar essa medida.', 403);
  return { level, days };
}

export async function GET(request: Request) {
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    const url = new URL(request.url);
    const username = (url.searchParams.get('username') ?? '').trim().toLowerCase().replace(/^@/, '');
    if (username && !reprimandUsername.test(username)) return fail('Informe um @username válido.', 400);
    const filter = url.searchParams.get('filter') ?? 'all';
    const page = Number(url.searchParams.get('page') ?? '1');
    if (!['all','pending','active','appeals','forwarded'].includes(filter) || !Number.isSafeInteger(page) || page < 1 || page > 10000) {
      return fail('Filtro inválido.', 400);
    }
    const [rows, state, target] = await Promise.all([
      ctx.repo.staffHistory(ctx.hash, username || null, filter, (page-1)*30),
      ctx.repo.staffState(ctx.hash),
      username ? ctx.repo.target(ctx.hash, username) : null,
    ]);
    if (!state) return fail('Você não tem acesso à central de repreensões.', 403);
    return reply({ cases: rows.slice(0,30), hasMore: rows.length > 30, state, target });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return fail('Origem não permitida.', 403);
  }
  const keys: string[] = [];
  const bucket = getMediaBucket();
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    if (Number(request.headers.get('content-length') ?? 0) > 7 * 1024 * 1024) {
      return fail('Anexe até três imagens de 2 MB cada.', 413);
    }
    const form = await request.formData().catch(() => null);
    if (!form) return fail('Dados da ocorrência inválidos.', 400);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const id = field('id');
    const username = field('username').toLowerCase().replace(/^@/, '');
    const rule = field('rule');
    const reason = field('reason');
    const mode = field('mode');
    if (!reprimandId.test(id) || !reprimandUsername.test(username) || !Object.hasOwn(reprimandRules, rule) ||
        reason.length < 10 || reason.length > 2000 || (mode !== 'open' && mode !== 'forward' && mode !== 'apply')) {
      return fail('Informe o @username, a regra e uma justificativa de 10 a 2.000 caracteres.', 400);
    }
    const decision = mode === 'apply' ? levelDecision(Number(field('level')), Number(field('days')), ctx.maxLevel) : {};
    if (decision instanceof Response) return decision;
    const target = await ctx.repo.target(ctx.hash, username);
    if (!target) return fail('Conta indisponível para esta medida.', 404);

    let links: string[];
    try { links = evidenceLinks(field('links')); }
    catch (error) { return fail((error as Error).message, 400); }
    const uploads = form.getAll('evidence').filter(file => typeof file !== 'string' && file.size > 0);
    if (uploads.length > 3) return fail('Anexe até três imagens.', 400);
    const files = await Promise.all(uploads.map(file => typeof file === 'string' ? null : prepareEvidence(file)));
    if (files.some(file => !file)) return fail('Envie imagens JPG, PNG ou WebP de até 2 MB cada.', 400);
    if (uploads.length && !bucket) return fail('Os anexos estão indisponíveis no momento.', 503);
    for (const file of files) {
      if (!file || !bucket) continue;
      const key = evidenceKey(id, file.name)!;
      keys.push(key);
      if (!await bucket.put(key, file.bytes, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: evidenceType(file.name) } })) {
        throw Error('Cannot store evidence');
      }
    }

    await ctx.repo.open(ctx.hash, id, { target: target.id, rule: rule as ReprimandRule, reason, links, files: files.flatMap(file => file ? [file.name] : []) }, mode, decision);
    return reply({ id }, 201);
  } catch (error) {
    if (keys.length) await bucket?.delete(keys).catch(cause => console.error('Cannot clean unused moderation evidence:', cause));
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return fail('Origem não permitida.', 403);
  }
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    const body = await request.json().catch(() => null);
    const action = body?.action;
    const id = body?.id;
    if (typeof id !== 'string' || !reprimandId.test(id) ||
        (action !== 'apply' && action !== 'dismiss' && action !== 'escalate' && action !== 'uphold' && action !== 'revoke')) {
      return fail('Decisão inválida.', 400);
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if ((action === 'uphold' || action === 'revoke') && (reason.length < 10 || reason.length > 2000)) {
      return fail('Registre uma justificativa de 10 a 2.000 caracteres.', 400);
    }
    const decision = action === 'apply' ? levelDecision(body.level, body.days, ctx.maxLevel) : { reason };
    if (decision instanceof Response) return decision;
    await ctx.repo.decide(ctx.hash, id, action, decision);
    return reply({ ok: true });
  } catch (error) { return failure(error); }
}
