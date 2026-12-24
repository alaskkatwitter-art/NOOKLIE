import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, privateHeaders } from '@/lib/chat/server';
import { uuid } from '@/lib/discovery/server';
import { christmasEventId, secretSantaEventId } from '@/lib/discovery/christmas-badge';

export async function GET(request: Request) {
  const db = getD1PreviewDatabase('auth');
  if (!db) return Response.json({ storyIds: [], positions: {} });

  try {
    const params = new URL(request.url).searchParams;
    const own = params.get('own') === '1';
    const allBadges = !own && params.get('badges') === 'all';
    const hash = own ? await getSessionTokenHash() : null;
    const entries = await db.prepare(`
      SELECT entries.story_id, entries.event_id, badge.position
      FROM story_event_entries entries
      JOIN story_events event ON event.id = entries.event_id AND (event.active = 1 OR ?4=1)
      JOIN released_stories story ON story.id = entries.story_id
      JOIN profiles author ON author.id = story.author_id AND author.moderation_hidden_at IS NULL
      JOIN auth_accounts account ON account.id=author.user_id AND account.account_status='active'
      LEFT JOIN christmas_badge_positions badge ON badge.story_id=story.id
      WHERE (entries.event_id = ?1 OR (?4=1 AND entries.event_id=?5)) AND (
        (?2=0 AND author.is_private=0) OR
        (?2=1 AND EXISTS(SELECT 1 FROM d1_social_actors a WHERE a.profile_id=author.id AND a.token_hash=?3))
      )
    `).bind(christmasEventId, Number(own), hash, Number(allBadges), secretSantaEventId).all<{ story_id: string; event_id: string; position: 'top' | 'bottom' | null }>();
    if (!entries.success) throw new Error('Unable to look up Christmas participation');

    const christmas = entries.results.filter(entry => entry.event_id === christmasEventId);
    return Response.json({
      ...(allBadges && {secretSantaIds: entries.results.filter(entry => entry.event_id === secretSantaEventId).map(entry => entry.story_id)}),
      storyIds: christmas.map(entry => entry.story_id),
      positions: Object.fromEntries(christmas.map(entry => [entry.story_id, entry.position])),
    }, { headers: own ? privateHeaders : { 'Cache-Control': 'public, max-age=30, s-maxage=30' } });
  } catch {
    return Response.json({ storyIds: [], positions: {} }, { status: 503, headers: privateHeaders });
  }
}

export async function PUT(request: Request) {
  const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash) return reply({ error: 'Entre na sua conta.' }, 401);
  const body = await request.json().catch(() => null);
  if (typeof body?.storyId !== 'string' || !uuid.test(body.storyId) ||
    (body.position !== 'top' && body.position !== 'bottom')) {
    return reply({ error: 'Selecione uma posição válida.' }, 400);
  }
  const saved = await db.prepare(`INSERT INTO christmas_badge_positions(story_id,position)
    SELECT x.story_id,?4 FROM story_event_entries x
    JOIN story_events e ON e.id=x.event_id AND e.active=1
    JOIN released_stories s ON s.id=x.story_id
    JOIN d1_social_actors a ON a.profile_id=s.author_id
    WHERE a.token_hash=?1 AND x.event_id=?2 AND s.id=?3
    ON CONFLICT(story_id) DO UPDATE SET position=excluded.position RETURNING position`)
    .bind(hash, christmasEventId, body.storyId, body.position).first();
  return saved ? reply(saved) : reply({ error: 'A inscrição desta história não está disponível.' }, 404);
}
