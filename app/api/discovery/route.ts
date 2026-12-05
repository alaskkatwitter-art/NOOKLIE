import { readerStoryDatabase } from '@/lib/database/d1-reader-story-filter';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Discovery } from '@/lib/database/d1-discovery';
import { NextResponse } from 'next/server';
import { discoveryDb, getDiscoveryReader, privateHeaders } from '@/lib/discovery/server';
import type { DiscoveryHome, DiscoveryStory } from '@/lib/discovery/types';

const shelves = ['for_you', 'weekly', 'most_viewed', 'most_read', 'new_fandom', 'new_voices'] as const;

export async function GET() {
  try {
    const source = getD1PreviewDatabase('auth');
    const hash = source ? await getSessionTokenHash() : null;
    const db = source ? await readerStoryDatabase(source, hash) : undefined;
    if (db) {
      const home = hash ? await d1Discovery(db,hash) : null;
      return home ? NextResponse.json(home,{headers:privateHeaders})
        : NextResponse.json({error:'Entre para acessar seu início.'},{status:401,headers:privateHeaders});
    }
    const reader = await getDiscoveryReader();
    if (!reader) return NextResponse.json({ error: 'Entre para acessar seu início.' }, { status: 401, headers: privateHeaders });
    const { data, error } = await discoveryDb.rpc('discovery_home', { p_account: reader.accountId });
    if (error) throw error;

    const home = data as Omit<DiscoveryHome, 'user'>;
    const stories = [...shelves.flatMap(key => home[key]), ...home.events.flatMap(event => event.stories)];
    const authorIds = [...new Set(stories.map(story => story.author_id))];
    const storyIds = home.continue_reading.map(entry => entry.id);
    const [authors, hidden] = await Promise.all([
      authorIds.length ? discoveryDb.from('profiles').select('id, verified, is_official').in('id', authorIds) : { data: [], error: null },
      storyIds.length ? discoveryDb.from('reading_progress').select('story_id').eq('user_id', reader.profile.id)
        .eq('hidden_from_home', true).in('story_id', storyIds) : { data: [], error: null },
    ]);
    if (authors.error || hidden.error) throw authors.error || hidden.error;
    const hiddenStories = new Set((hidden.data ?? []).map(row => row.story_id));
    const badges = new Map((authors.data ?? []).map(author => [author.id, author]));

    function addBadge(story: DiscoveryStory) {
      const author = badges.get(story.author_id);
      return author ? { ...story, verified: author.verified, is_official: author.is_official } : story;
    }

    return NextResponse.json({
      ...home,
      continue_reading: home.continue_reading.filter(entry => !hiddenStories.has(entry.id)),
      ...Object.fromEntries(shelves.map(key => [key, home[key].map(addBadge)])),
      events: home.events.map(event => ({
        ...event,
        description: event.description.length > 240 ? event.description.slice(0, 240).trimEnd() + '…' : event.description,
        stories: event.stories.map(addBadge),
      })),
      user: reader.profile,
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: 'Não foi possível carregar suas leituras. Tente novamente.' }, { status: 503, headers: privateHeaders });
  }
}
