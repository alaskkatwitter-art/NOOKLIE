import { getD1PreviewDatabase } from '@/lib/database/preview';

const christmasEventId = 'cf992c4c-8872-4e6f-870e-c9c2f35cf9cd';

export async function GET() {
  const db = getD1PreviewDatabase('auth');
  if (!db) return Response.json({ storyIds: [] });

  try {
    const entries = await db.prepare(`
      SELECT entries.story_id
      FROM story_event_entries entries
      JOIN story_events event ON event.id = entries.event_id AND event.active = 1
      JOIN released_stories story ON story.id = entries.story_id
      JOIN profiles author ON author.id = story.author_id AND author.moderation_hidden_at IS NULL
      WHERE entries.event_id = ?
    `).bind(christmasEventId).all<{ story_id: string }>();
    if (!entries.success) throw new Error('Unable to look up Christmas participation');

    return Response.json({ storyIds: entries.results.map(entry => entry.story_id) }, {
      headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30' },
    });
  } catch {
    return Response.json({ storyIds: [] }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
