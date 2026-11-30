import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { createWallMessage, pinWallMessage } from '@/lib/database/d1-wall-messages';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { wallMessageLimit } from '@/lib/social/wall-messages';

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function change(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'O mural está indisponível.' }, 503);
    const hash = await getSessionTokenHash();
    const actor = hash && await db.prepare('SELECT user_id FROM d1_social_actors WHERE token_hash=?')
      .bind(hash).first<{ user_id: string }>();
    if (!hash || !actor) return reply({ error: 'Entre na sua conta para usar o mural.' }, 401);
    const data = await request.json().catch(() => null);
    if (request.method === 'POST') {
      const body = typeof data?.body === 'string' ? data.body.trim() : '';
      if (!body || body.length > wallMessageLimit || typeof data?.profile_id !== 'string' || !uuid.test(data.profile_id)) {
        return reply({ error: 'Confira o perfil e escreva uma mensagem de até 5.000 caracteres.' }, 400);
      }
      const rateKey = createHash('sha256').update('wall-message:' + actor.user_id).digest('hex');
      if (!await d1Auth(db).consumeRateLimit(rateKey, 8, 60)) {
        return reply({ error: 'Aguarde um pouco antes de publicar outra mensagem.' }, 429);
      }
      const message = await createWallMessage(db, hash, randomUUID(), data.profile_id.toLowerCase(), body);
      return message ? reply({ message }, 201) : reply({ error: 'Você não pode publicar nesse mural agora.' }, 403);
    }
    if (typeof data?.id !== 'string' || !uuid.test(data.id)) return reply({ error: 'Mensagem inválida.' }, 400);
    if (typeof data.pinned !== 'boolean') return reply({ error: 'Ação inválida.' }, 400);
    const updated = await pinWallMessage(db, hash, data.id.toLowerCase(), data.pinned);
    return updated ? reply({ pinned: data.pinned }) : reply({ error: 'Mensagem indisponível.' }, 404);
  } catch (error) {
    console.error('Profile wall mutation:', error);
    return reply({ error: 'Não foi possível atualizar o mural.' }, 503);
  }
}

export const POST = change;
export const PATCH = change;
export async function DELETE() {
  return NextResponse.json(
    { error: 'A exclusão de postagens está desativada.' },
    { status: 405, headers: { Allow: 'POST, PATCH, OPTIONS', 'Cache-Control': 'private, no-store' } },
  );
}
