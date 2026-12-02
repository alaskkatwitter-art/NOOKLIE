import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const viewer = 'WITH viewer AS (SELECT profile_id AS id FROM d1_social_actors WHERE token_hash=?1)';
const ownerVisibility = `p.moderation_hidden_at IS NULL AND u.account_status='active'
  AND (p.id=v.id OR p.is_private=0 OR EXISTS(SELECT 1 FROM follows f WHERE f.following_id=p.id AND f.follower_id=v.id))
  AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE (b.blocked_id=p.id AND b.blocker_id=v.id)
    OR (b.blocker_id=p.id AND b.blocked_id=v.id))`;
const isId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Caixinhas indisponíveis.' }, 503);
    const hash = await getSessionTokenHash();
    const params = new URL(request.url).searchParams;
    const box = params.get('id');
    const story = params.get('story');
    if (story !== null) {
      if (!isId(story)) return reply({ error: 'História inválida.' }, 400);
      const result = await db.prepare(viewer + ` SELECT q.id,q.prompt FROM entre_nooks_question_boxes q
        JOIN released_stories s ON s.id=q.story_id AND s.author_id=q.owner_id
        JOIN profiles p ON p.id=q.owner_id JOIN auth_accounts u ON u.id=p.user_id
        LEFT JOIN viewer v ON 1=1 WHERE q.story_id=?2 AND q.closed=0 AND ${ownerVisibility}
        ORDER BY q.created_at DESC,q.id LIMIT 5`).bind(hash,story).all();
      if (!result.success) throw Error('Question boxes unavailable');
      return reply({ boxes: result.results });
    }
    if (!hash || !await db.prepare('SELECT 1 FROM d1_social_actors WHERE token_hash=?').bind(hash).first()) {
      return reply({ error: 'Entre na sua conta para usar as caixinhas.' }, 401);
    }
    if (box === null) {
      const result = await db.prepare(viewer + ` SELECT q.id,q.prompt,q.closed,q.story_id,s.title AS story_title
        FROM entre_nooks_question_boxes q JOIN viewer v ON v.id=q.owner_id LEFT JOIN stories s ON s.id=q.story_id
        ORDER BY q.created_at DESC,q.id LIMIT 30`).bind(hash).all();
      if (!result.success) throw Error('Question boxes unavailable');
      return reply({ boxes: result.results });
    }
    if (!isId(box)) return reply({ error: 'Caixinha inválida.' }, 400);
    const result = await db.prepare(viewer + ` SELECT q.id,q.prompt,q.closed,p.username,q.owner_id=v.id AS is_owner
      FROM entre_nooks_question_boxes q JOIN profiles p ON p.id=q.owner_id
      JOIN auth_accounts u ON u.id=p.user_id CROSS JOIN viewer v
      WHERE q.id=?2 AND ${ownerVisibility}`).bind(hash,box).first();
    if (!result) return reply({ error: 'Caixinha indisponível.' }, 404);
    const questions = await db.prepare(viewer + ` SELECT m.id,m.body,m.created_at,p.username
      FROM entre_nooks_question_messages m JOIN profiles p ON p.id=m.sender_id
      JOIN entre_nooks_question_boxes q ON q.id=m.box_id JOIN viewer v ON v.id=q.owner_id
      WHERE q.id=?2 ORDER BY m.created_at DESC,m.id LIMIT 100`).bind(hash,box).all();
    if (!questions.success) throw Error('Questions unavailable');
    return reply({ box: result, questions: questions.results });
  } catch {
    return reply({ error: 'Não foi possível carregar as caixinhas.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Caixinhas indisponíveis.' }, 503);
    const hash = await getSessionTokenHash();
    if (!hash) return reply({ error: 'Entre na sua conta.' }, 401);
    const { action, id, story = null, body, closed } = await request.json().catch(() => null) ?? {};
    const text = typeof body === 'string' ? body.trim() : '';
    if (action === 'create' && text && text.length <= 160 && (story === null || isId(story))) {
      const result = await db.prepare(viewer + ` INSERT INTO entre_nooks_question_boxes(id,owner_id,story_id,prompt)
        SELECT ?2,v.id,?3,?4 FROM viewer v WHERE (?3 IS NULL OR EXISTS(
          SELECT 1 FROM released_stories s WHERE s.id=?3 AND s.author_id=v.id))
        AND (SELECT count(*) FROM entre_nooks_question_boxes q WHERE q.owner_id=v.id AND q.closed=0)<10
        RETURNING id`).bind(hash,crypto.randomUUID(),story,text).first();
      return result ? reply(result,201) : reply({ error: 'Você pode ter até 10 caixinhas abertas. Confira também se a história é sua e está publicada.' },409);
    }
    if (action === 'close' && isId(id) && typeof closed === 'boolean') {
      const result = await db.prepare(viewer + ` UPDATE entre_nooks_question_boxes SET closed=?3
        WHERE id=?2 AND owner_id=(SELECT id FROM viewer) AND (?3=1 OR
          (SELECT count(*) FROM entre_nooks_question_boxes WHERE owner_id=(SELECT id FROM viewer) AND closed=0)<10)
        RETURNING id`).bind(hash,id,Number(closed)).first();
      return result ? reply(result) : reply({ error: 'Caixinha indisponível ou limite de caixinhas abertas atingido.' },409);
    }
    if (action === 'ask' && isId(id) && text && text.length <= 500) {
      const result = await db.prepare(viewer + ` INSERT INTO entre_nooks_question_messages(id,box_id,sender_id,body)
        SELECT ?3,q.id,v.id,?4 FROM entre_nooks_question_boxes q JOIN profiles p ON p.id=q.owner_id
        JOIN auth_accounts u ON u.id=p.user_id CROSS JOIN viewer v
        WHERE q.id=?2 AND q.closed=0 AND q.owner_id<>v.id AND ${ownerVisibility}
        AND (SELECT count(*) FROM entre_nooks_question_messages m WHERE m.sender_id=v.id
          AND m.created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))<10 RETURNING id`)
        .bind(hash,id,crypto.randomUUID(),text).first();
      return result ? reply({ ok: true },201) : reply({ error: 'Caixinha indisponível ou limite de perguntas da última hora atingido.' },409);
    }
    return reply({ error: 'Confira os dados da caixinha.' },400);
  } catch {
    return reply({ error: 'Não foi possível concluir a ação.' },503);
  }
}
