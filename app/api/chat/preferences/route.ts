import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

export async function PATCH(request: Request) {
  const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const input = await request.json().catch(() => null);
  if (typeof input?.thread !== 'string' || !uuid.test(input.thread) || typeof input.muted !== 'boolean') {
    return reply({ error: 'Preferência inválida.' }, 400);
  }
  const db = getD1PreviewDatabase('auth');
  if (!db) return reply({ error: 'Preferências indisponíveis.' }, 503);
  const hash = await getSessionTokenHash();
  if (!hash) return reply({ error: 'Entre para configurar suas conversas.' }, 401);
  const thread = input.thread.toLowerCase();
  const allowed = `SELECT t.id,a.user_id FROM d1_chat_access t
    JOIN d1_social_actors a ON a.token_hash=t.token_hash
    WHERE t.token_hash=?1 AND t.id=?2 AND t.member_status='accepted' AND t.blocked=0`;
  try {
    const access = await db.prepare(allowed).bind(hash, thread).first();
    if (!access) return reply({ error: 'Conversa indisponível.' }, 404);
    const change = await db.prepare(input.muted
      ? `INSERT INTO chat_thread_mutes(thread_id,user_id) ${allowed} ON CONFLICT DO NOTHING`
      : `DELETE FROM chat_thread_mutes WHERE (thread_id,user_id) IN (${allowed})`).bind(hash, thread).run();
    if (!change.success) throw Error('Unable to update chat preferences');
    return reply({ muted: input.muted });
  } catch {
    return reply({ error: 'Não foi possível atualizar a conversa.' }, 503);
  }
}
