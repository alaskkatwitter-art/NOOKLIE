import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, privateHeaders } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

async function account() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  const row = db && hash ? await db.prepare(`SELECT a.user_id, f.user_id IS NOT NULL AS enabled
    FROM d1_social_actors a LEFT JOIN reader_ai_filters f ON f.user_id=a.user_id
    WHERE a.token_hash=?`).bind(hash).first<{ user_id: string; enabled: number }>() : null;
  return { db, hash, row };
}

export async function GET() {
  const { row } = await account();
  return row ? reply({ accountId: row.user_id, hideAiFanfiction: Boolean(row.enabled) })
    : reply({ error: 'Entre para configurar o conteúdo.' }, 401);
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const { db, hash, row } = await account();
  if (!db || !hash || !row) return reply({ error: 'Entre para configurar o conteúdo.' }, 401);
  const body = await request.json().catch(() => null);
  if (typeof body?.hideAiFanfiction !== 'boolean') return reply({ error: 'Preferência inválida.' }, 400);
  if (body.accountId !== row.user_id) return reply({ error: 'A conta mudou. Reabra as configurações.' }, 409);

  const result = await db.prepare(body.hideAiFanfiction
    ? `INSERT INTO reader_ai_filters(user_id) SELECT user_id FROM d1_social_actors
       WHERE token_hash=? AND user_id=? ON CONFLICT DO NOTHING`
    : `DELETE FROM reader_ai_filters WHERE user_id=(SELECT user_id FROM d1_social_actors WHERE token_hash=? AND user_id=?)`)
    .bind(hash, row.user_id).run();
  if (!result.success) return reply({ error: 'Não foi possível salvar a preferência.' }, 503);
  return reply({ hideAiFanfiction: body.hideAiFanfiction });
}
