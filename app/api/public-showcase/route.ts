import { readerStoryDatabase } from '@/lib/database/d1-reader-story-filter';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const publicWorks = `
  FROM released_stories s
  JOIN profiles p ON p.id = s.author_id
  JOIN auth_accounts a ON a.id = p.user_id
  WHERE a.account_status = 'active' AND p.moderation_hidden_at IS NULL
    AND coalesce(p.is_private, 0) = 0
    AND s.rating IN ('Livre', '10', '12', '14', '16')
`;

const publicChapters = `
  JOIN chapters c ON c.story_id = s.id AND c.published = 1
`;

export async function GET() {
  try {
    const source = getD1PreviewDatabase('auth');
    const db = source ? await readerStoryDatabase(source, await getSessionTokenHash()) : undefined;
    if (!db) return Response.json({ error: 'A vitrine está indisponível.' }, { status: 503 });

    const [stories, authors] = await Promise.all([
      db.prepare(`
        SELECT s.id, s.title, s.cover_url,s.cover_orientation, s.story_kind, s.fandom, s.rating,
               p.username, p.display_name
        ${publicWorks}
        ORDER BY s.updated_at DESC, s.id
        LIMIT 12
      `).all(),
      db.prepare(`
        WITH public_works AS (
          SELECT s.id, p.id AS author_id, p.username, p.display_name, p.avatar_url
          ${publicWorks}
        )
        SELECT s.username, s.display_name, s.avatar_url, count(*) AS chapters
        FROM public_works s
        ${publicChapters}
        WHERE coalesce(c.republished_at, c.original_published_at, c.created_at)
              >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 hours', 'start of month', '+3 hours')
        GROUP BY s.author_id
        ORDER BY chapters DESC, s.username
        LIMIT 5
      `).all(),
    ]);

    if (!stories.success || !authors.success) throw new Error('Não foi possível carregar a vitrine.');
    return Response.json({ stories: stories.results, authors: authors.results }, {
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
    });
  } catch {
    return Response.json({ error: 'A vitrine está indisponível.' }, { status: 503 });
  }
}
