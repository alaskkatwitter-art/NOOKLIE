import { sameOrigin } from '@/lib/chat/server';
import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { d1Reprimands } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { reprimandId } from '@/lib/moderation/reprimands';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: object, status = 200) => Response.json(body, { status, headers });

async function context() {
  const user = await getAuthenticatedUserContext();
  if (!user) return reply({ error: 'Entre na sua conta para ver suas repreensões.' }, 401);
  const db = getD1PreviewDatabase('auth');
  if (!db) return reply({ error: 'Seu histórico está indisponível no momento.' }, 503);
  return { user, repo: d1Reprimands(db) };
}

export async function GET() {
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    return reply({ cases: await ctx.repo.personalHistory(ctx.user.userId) });
  } catch (error) {
    console.error('Cannot read personal reprimand history:', error);
    return reply({ error: 'Não foi possível carregar seu histórico.' }, 500);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origem não permitida.' }, 403);
  }
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    const body = await request.json().catch(() => null);
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (typeof body?.id !== 'string' || !reprimandId.test(body.id) || reason.length < 10 || reason.length > 2000) {
      return reply({ error: 'Escreva um recurso de 10 a 2.000 caracteres.' }, 400);
    }
    const appeal = await ctx.repo.appeal(body.id, reason, { hash: ctx.user.sessionTokenHash });
    return appeal ? reply({ ok: true }, 201) : reply({ error: 'Esta repreensão não aceita um novo recurso.' }, 409);
  } catch (error) {
    console.error('Cannot submit reprimand appeal:', error);
    return reply({ error: 'Não foi possível enviar seu recurso.' }, 500);
  }
}
