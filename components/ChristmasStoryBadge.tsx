'use client';

import { useEffect, useState } from 'react';

let cachedParticipants: Promise<Map<string, 'top' | 'bottom' | null>> | undefined;
let cacheExpires = 0;

function participants() {
  if (!cachedParticipants || Date.now() >= cacheExpires) {
    cacheExpires = Date.now() + 30_000;
    cachedParticipants = fetch('/api/events/christmas-participants')
      .then(async response => {
        if (!response.ok) throw new Error('Unable to load Christmas participants');
        const data: { storyIds: string[]; positions?: Record<string, 'top' | 'bottom' | null> } = await response.json();
        return new Map(data.storyIds.map(id => [id, data.positions?.[id] ?? null]));
      })
      .catch(() => { cacheExpires = 0; return new Map(); });
  }
  return cachedParticipants;
}

export default function ChristmasStoryBadge({ storyId, top = false }: {
  storyId: string | null;
  top?: boolean;
}) {
  const [badge, setBadge] = useState<{ id: string; position: 'top' | 'bottom' | null } | null>(null);

  useEffect(() => {
    if (!storyId) return;
    let active = true;
    void participants().then(entries => {
      if (active) setBadge(entries.has(storyId) ? { id: storyId, position: entries.get(storyId) ?? null } : null);
    });
    return () => { active = false; };
  }, [storyId]);

  if (!storyId || badge?.id !== storyId) return null;
  return (
    <i
      role="img"
      aria-label="Participante do Natal entre Histórias"
      title="Participante do Natal entre Histórias"
      className={`christmas-story-badge${(badge.position ? badge.position === 'top' : top) ? ' christmas-story-badge-top' : ''}`}
    />
  );
}
