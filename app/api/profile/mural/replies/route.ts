import { createHash, randomUUID } from 'node:crypto';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid, privateHeaders } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { createWallReply, readWallReplies } from '@/lib/database/d1-wall-messages';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function respond(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

export async function GET(request: Request) {
  try {
    const messageId = new URL(request.url).searchParams.get('message_id') || '';
    if (!uuid.test(messageId)) return respond({ error: 'Mensagem inválida.' }, 400);
    const db = getD1PreviewDatabase('auth');
    if (!db) return respond({ error: 'O mural está indisponível.' }, 503);
    const comments = await readWallReplies(db, await getSessionTokenHash(), messageId.toLowerCase());
    return comments ? respond({ comments }) : respond({ error: 'Mensagem indisponível.' }, 404);
  } catch (error) {
    console.error('Wall replies read:', error);
    return respond({ error: 'Não foi possível carregar as respostas.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return respond({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return respond({ error: 'O mural está indisponível.' }, 503);
    const hash = await getSessionTokenHash();
    const auth = d1Auth(db);
    const actor = hash && await auth.session(hash);
    if (!hash || !actor) return respond({ error: 'Entre para responder.' }, 401);
    const body = await request.json().catch(() => null);
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    const messageId = body?.message_id;
    const parentId = body?.parent_id ?? null;
    if (typeof messageId !== 'string' || !uuid.test(messageId) || !content || content.length > 2000 ||
        (parentId !== null && (typeof parentId !== 'string' || !uuid.test(parentId)))) {
      return respond({ error: 'Escreva uma resposta de até 2.000 caracteres.' }, 400);
    }
    const rateKey = createHash('sha256').update('wall-reply:' + actor.user_id).digest('hex');
    if (!await auth.consumeRateLimit(rateKey, 15, 60)) return respond({ error: 'Aguarde antes de enviar outra resposta.' }, 429);
    const created = await createWallReply(db, hash, messageId.toLowerCase(), randomUUID(), content, parentId?.toLowerCase() ?? null);
    return created ? respond({ id: created.id }, 201) : respond({ error: 'Esta resposta ou mensagem está indisponível.' }, 404);
  } catch (error) {
    console.error('Wall reply write:', error);
    return respond({ error: 'Não foi possível enviar a resposta.' }, 503);
  }
}
