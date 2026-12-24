'use client';

import { useEffect, useState } from 'react';
import type { StoryBadges } from '@/lib/discovery/christmas-badge';

let cached: Promise<Map<string, StoryBadges>> | undefined;
let expires = 0;

function participants() {
  if (!cached || Date.now() >= expires) {
    expires = Date.now() + 30_000;
    cached = fetch('/api/events/christmas-participants?badges=all').then(async response => {
      if (!response.ok) throw new Error('Unable to load event badges');
      const data: {storyIds: string[]; positions?: Record<string, 'top' | 'bottom' | null>; secretSantaIds?: string[]} = await response.json();
      const entries = new Map<string, StoryBadges>();
      for (const id of data.storyIds) entries.set(id, {christmas: data.positions?.[id] ?? 'default', secretSanta: false});
      for (const id of data.secretSantaIds ?? []) entries.set(id, {christmas: entries.get(id)?.christmas ?? null, secretSanta: true});
      return entries;
    }).catch(() => { expires = 0; return new Map<string, StoryBadges>(); });
  }
  return cached;
}

export default function ChristmasStoryBadge({storyId, top = false, badges}: {
  storyId: string | null; top?: boolean; badges?: StoryBadges;
}) {
  const [loaded, setLoaded] = useState<{id: string; badges?: StoryBadges} | null>(null);
  useEffect(() => {
    if (!storyId || badges) return;
    let active = true;
    void participants().then(entries => {
      if (active) setLoaded({id: storyId, badges: entries.get(storyId)});
    });
    return () => { active = false; };
  }, [storyId, badges]);
  const entry = badges ?? (loaded?.id === storyId ? loaded?.badges : undefined);
  if (!storyId || !entry) return null;
  const christmasTop = entry.christmas === 'top' || (entry.christmas === 'default' && top);
  return <>
    {entry.christmas && <i role="img" aria-label="Participante do Natal entre Histórias" title="Natal entre Histórias"
      className={`christmas-story-badge${christmasTop ? ' christmas-story-badge-top' : ''}`} />}
    {entry.secretSanta && <i role="img" aria-label="Participante do Amigo Oculto" title="Amigo Oculto"
      className={`christmas-story-badge secret-santa-story-badge${(entry.christmas ? !christmasTop : top) ? ' christmas-story-badge-top' : ''}`} />}
  </>;
}
