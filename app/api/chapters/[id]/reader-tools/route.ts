import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { d1Books } from '@/lib/database/d1-books';
import { d1Events } from '@/lib/database/d1-events';
import { readerStoryDatabase } from '@/lib/database/d1-reader-story-filter';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { safeChapterHtml } from '@/lib/security/html';

type Context = { params: Promise<{ id: string }> };
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: privateHeaders });
const actor = '(SELECT profile_id FROM d1_social_actors WHERE token_hash=?1)';
const owner = `EXISTS(SELECT 1 FROM stories s JOIN chapters c ON c.story_id=s.id
  WHERE c.id=?2 AND s.author_id=${actor} AND s.moderation_hidden_at IS NULL)`;

async function handle(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    if (!uuid.test(id)) return reply({}, 404);
    const writing = request.method === 'POST';
    if (writing && !sameOrigin(request)) return reply({}, 403);
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Recurso indisponível.' }, 503);
    const hash = await getSessionTokenHash();
    if (writing && !hash) return reply({ error: 'Entre na sua conta para continuar.' }, 401);
    const editing = new URL(request.url).searchParams.get('editor') === '1';
    const canEdit = editing && Boolean(await db.prepare(`SELECT 1 WHERE ${owner}`).bind(hash, id).first());
    if (editing && !canEdit) return reply({}, 403);
    const readDb = canEdit ? db : await readerStoryDatabase(db, hash, true);
    const chapter = await d1Books(readDb, safeChapterHtml).chapter(hash, id);
    if (!chapter) return reply({}, 404);

    if (!writing) {
      const [polls, highlights] = await Promise.all([
        db.prepare(`SELECT p.id,p.question,
          (SELECT json_group_array(json_object('id',o.id,'text',o.option_text,'votes',
            (SELECT count(*) FROM poll_votes WHERE poll_id=p.id AND option_id=o.id)))
            FROM (SELECT * FROM poll_options WHERE poll_id=p.id ORDER BY rowid) o) AS options,
          (SELECT option_id FROM poll_votes WHERE poll_id=p.id AND user_id=${actor}) AS voted
          FROM polls p WHERE p.chapter_id=?2 ORDER BY p.created_at,p.id`).bind(hash, id)
          .all<{ id: string; question: string; options: string; voted: string | null }>(),
        canEdit || !hash ? null : db.prepare(`SELECT id,start_offset AS start,quote FROM chapter_highlights
          WHERE profile_id=${actor} AND chapter_id=?2 ORDER BY start_offset,id`).bind(hash, id).all(),
      ]);
      if (!polls.success || highlights?.success === false) throw Error('Reader tools unavailable');
      return reply({
        polls: polls.results.map(poll => ({ ...poll, options: JSON.parse(poll.options) })),
        highlights: highlights?.results ?? [],
      });
    }

    const raw = await request.text();
    if (raw.length > 8000) return reply({}, 413);
    const body = JSON.parse(raw);
    if (canEdit && body?.action === 'create-poll') {
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const options = Array.isArray(body.options) ? body.options.map((option: unknown) => typeof option === 'string' ? option.trim() : '') : [];
      if (!question || question.length > 240 || options.length < 2 || options.length > 6 ||
        options.some((option: string) => !option || option.length > 100) || new Set(options.map((option: string) => option.toLowerCase())).size !== options.length) {
        return reply({ error: 'Escreva uma pergunta e de 2 a 6 opções diferentes.' }, 400);
      }
      const pollId = crypto.randomUUID();
      const result = await db.batch([
        db.prepare(`INSERT INTO polls(id,chapter_id,question) SELECT ?3,?2,?4 WHERE ${owner}
          AND NOT EXISTS(SELECT 1 FROM polls WHERE chapter_id=?2)`).bind(hash, id, pollId, question),
        ...options.map((option: string) => db.prepare(`INSERT INTO poll_options(id,poll_id,option_text)
          SELECT ?2,id,?3 FROM polls WHERE id=?1`).bind(pollId, crypto.randomUUID(), option)),
      ]);
      if (result.some(row => !row.success)) throw Error('Poll not saved');
      return result[0].meta.changes ? reply({}, 201) : reply({ error: 'Este capítulo já tem uma enquete.' }, 409);
    }

    if (canEdit && body?.action === 'remove-poll' && typeof body.pollId === 'string' && uuid.test(body.pollId)) {
      const row = await db.prepare(`DELETE FROM polls WHERE id=?3 AND chapter_id=?2 AND ${owner}
        AND NOT EXISTS(SELECT 1 FROM poll_votes WHERE poll_id=?3) RETURNING id`).bind(hash, id, body.pollId).first();
      return row ? reply({}) : reply({ error: 'A enquete pode ser removida antes do primeiro voto.' }, 409);
    }

    if (!hash) return reply({}, 401);
    if (body?.action === 'vote' && typeof body.pollId === 'string' && typeof body.optionId === 'string' &&
      uuid.test(body.pollId) && uuid.test(body.optionId) && chapter.published) {
      const scoped = await db.prepare('SELECT 1 FROM polls WHERE id=? AND chapter_id=?').bind(body.pollId, id).first();
      const row = scoped && await d1Events(db).vote(hash, body.pollId, body.optionId);
      return row ? reply({}) : reply({ error: 'O voto não pôde ser registrado. Você pode já ter votado.' }, 409);
    }

    if (body?.action === 'highlight' && typeof body.quote === 'string' && body.quote.trim() && body.quote.length <= 1000 &&
      Number.isSafeInteger(body.start) && body.start >= 0 && body.start <= 10_000_000) {
      const row = await db.prepare(`INSERT INTO chapter_highlights(id,chapter_id,profile_id,start_offset,quote)
        SELECT ?3,c.id,${actor},?4,?5 FROM chapters c WHERE c.id=?2 AND ${actor} IS NOT NULL
          AND (SELECT count(*) FROM chapter_highlights WHERE chapter_id=?2 AND profile_id=${actor})<200
        ON CONFLICT DO NOTHING RETURNING id,start_offset AS start,quote`)
        .bind(hash, id, crypto.randomUUID(), body.start, body.quote).first();
      return row ? reply({ highlight: row }, 201) : reply({ error: 'O trecho já foi marcado ou o limite de 200 grifos foi atingido.' }, 409);
    }

    if (body?.action === 'remove-highlight' && typeof body.id === 'string' && uuid.test(body.id)) {
      const result = await db.prepare(`DELETE FROM chapter_highlights WHERE id=?3 AND chapter_id=?2 AND profile_id=${actor}`)
        .bind(hash, id, body.id).run();
      if (!result.success) throw Error('Highlight not removed');
      return reply({});
    }
    return reply({ error: 'Operação inválida.' }, 400);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: 'Dados inválidos.' }, 400);
    console.error('Chapter reader tools:', error);
    return reply({ error: 'Não foi possível concluir a ação.' }, 503);
  }
}

export const GET = handle;
export const POST = handle;
