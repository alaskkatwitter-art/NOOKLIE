import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Books } from '@/lib/database/d1-books';
import { d1LatestReading } from '@/lib/database/d1-discovery';
import { d1Nookroom } from '@/lib/database/d1-nookroom';
import { readerStoryDatabase } from '@/lib/database/d1-reader-story-filter';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { nookdocsWordCount } from '@/lib/nookdocs-word-count';

const kinds = ['READING', 'WRITING', 'MOOD', 'SHELF', 'ROOM', 'STATS'] as const;
type Kind = typeof kinds[number];
const reply = (body: object, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' },
});

export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Widgets indisponíveis.' }, 404);
    const hash = await getSessionTokenHash();
    if (!hash) return reply({ error: 'Entre no Nooklie.' }, 401);

    const requested = new Set(new URL(request.url).searchParams.get('kinds')?.split(',') ?? []);
    const selected = kinds.filter(kind => requested.has(kind));
    if (!selected.length || requested.size !== selected.length) return reply({ error: 'Seleção inválida.' }, 400);

    const actor = await db.prepare(`SELECT a.user_id,a.profile_id,p.mood FROM d1_social_actors a
      JOIN profiles p ON p.id=a.profile_id WHERE a.token_hash=?`).bind(hash)
      .first<{ user_id: string; profile_id: string; mood: string | null }>();
    if (!actor) return reply({ error: 'Entre no Nooklie.' }, 401);
    const readers = selected.includes('READING') || selected.includes('SHELF')
      ? await readerStoryDatabase(db, hash) : db;

    async function snapshot(kind: Kind) {
      if (!db || !actor || !hash) return null;
      switch (kind) {
        case 'READING': {
          const entry = await d1LatestReading(readers, hash);
          if (!entry) return {};
          const { title, cover_url, chapter_id, chapter_title, chapter_number, progress_percent } = entry;
          return { title, cover_url, chapter_id, chapter_title, chapter_number, progress_percent };
        }
        case 'WRITING': {
          const latest = await db.prepare(`SELECT d.id,d.title,d.body,d.word_goal,
            COALESCE((SELECT max(0, words) FROM widget_writing_days
              WHERE user_id=?1 AND activity_day=date('now','-3 hours')),0) AS today
            FROM nookdocs_documents d
            WHERE d.archived=0 AND (d.owner_id=?1 OR EXISTS(
              SELECT 1 FROM nookdocs_shares s WHERE s.user_id=?1 AND s.document_id=d.id AND s.permission='edit'))
            ORDER BY d.updated_at DESC,d.id LIMIT 1`).bind(actor.user_id)
            .first<{ id: string; title: string; body: string; word_goal: number; today: number }>();
          return latest ? {
            id: latest.id, title: latest.title, goal: latest.word_goal,
            today: latest.today, total: nookdocsWordCount(latest.body),
          } : {};
        }
        case 'MOOD':
          return { mood: actor.mood };
        case 'SHELF': {
          const books = await d1Books(readers, text => text).libraryCards(hash, 4);
          return { items: books.map(({ story_id, story_title, story_cover_url }) => ({
            story_id, story_title, story_cover_url,
          })) };
        }
        case 'ROOM': {
          const existing = await db.prepare('SELECT 1 FROM nookrooms WHERE owner_id=?').bind(actor.user_id).first();
          if (!existing) return {};
          const room = await d1Nookroom(db, hash);
          if (!room) return null;
          const { decor, covers } = await room.state();
          return { decor, covers: covers.filter(cover => cover.id === decor.bookArt) };
        }
        case 'STATS':
          return db.prepare(`WITH recent AS (
              SELECT story_id, chapter_id, activity_day, seconds FROM widget_read_sessions WHERE reader_id=?1
            ), historical AS (
              SELECT story_id, activity_day FROM story_daily_engagement WHERE reader_id=?1 AND read=1
            )
            SELECT (SELECT count(*) FROM (SELECT story_id FROM recent UNION SELECT story_id FROM historical)) AS stories,
              (SELECT count(DISTINCT chapter_id) FROM recent) AS chapters,
              coalesce((SELECT sum(seconds) FROM recent),0) AS seconds,
              (SELECT count(*) FROM (SELECT activity_day FROM recent UNION SELECT activity_day FROM historical)) AS days`)
            .bind(actor.profile_id).first<{ stories: number; chapters: number; seconds: number; days: number }>();
      }
    }

    const snapshots = await Promise.allSettled(selected.map(snapshot));
    return reply(Object.fromEntries(selected.map((kind, index) => {
      const result = snapshots[index];
      return [kind, result.status === 'fulfilled' ? result.value : null];
    })));
  } catch {
    return reply({ error: 'Não foi possível sincronizar os widgets.' }, 503);
  }
}
