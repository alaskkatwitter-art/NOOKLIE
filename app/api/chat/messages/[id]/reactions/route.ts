import { getSessionTokenHash } from '@/lib/auth/session';
import { chatCipherVersion } from '@/lib/chat/crypto';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const emojis = new Set(['❤️', '😂', '😮', '😢', '👏', '👍']);

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const { id } = await params;
  const input = await request.json().catch(() => null);
  if (!uuid.test(id) || !(input?.emoji === null || emojis.has(input?.emoji))) {
    return reply({ error: 'Reação inválida.' }, 400);
  }

  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'As reações estão indisponíveis.' }, 503);
    const hash = await getSessionTokenHash();
    if (!hash) return reply({ error: 'Entre para reagir à mensagem.' }, 401);
    const access = `SELECT t.actor_id FROM d1_chat_access t JOIN chat_messages m ON m.thread_id=t.id
      WHERE t.token_hash=?1 AND m.id=?2 AND m.cipher_version=?3 AND m.revoked_at IS NULL
        AND t.member_status='accepted' AND t.blocked=0`;
    const allowed = await db.prepare(access).bind(hash, id, chatCipherVersion()).first<{ actor_id: string }>();
    if (!allowed) return reply({ error: 'Mensagem indisponível.' }, 404);
    const write = input.emoji === null
      ? db.prepare(`DELETE FROM chat_message_reactions WHERE message_id=?2 AND profile_id IN (${access}) RETURNING profile_id`)
        .bind(hash, id, chatCipherVersion())
      : db.prepare(`INSERT INTO chat_message_reactions(message_id,profile_id,emoji)
          SELECT ?2,actor_id,?4 FROM (${access}) WHERE true
          ON CONFLICT(message_id,profile_id) DO UPDATE SET emoji=excluded.emoji RETURNING profile_id`)
        .bind(hash, id, chatCipherVersion(), input.emoji);
    const saved = await write.run();
    if (!saved.success) throw Error('Unable to update chat reaction');
    return reply({ emoji: input.emoji });
  } catch {
    return reply({ error: 'Não foi possível atualizar a reação.' }, 503);
  }
}
