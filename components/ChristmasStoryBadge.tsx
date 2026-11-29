'use client';

import { useEffect, useState } from 'react';

let cachedParticipants: Promise<Set<string>> | undefined;
let cacheExpires = 0;

function participants() {
  if (!cachedParticipants || Date.now() >= cacheExpires) {
    cacheExpires = Date.now() + 30_000;
    cachedParticipants = fetch('/api/events/christmas-participants')
      .then(async response => {
        if (!response.ok) throw new Error('Unable to load Christmas participants');
        const data: { storyIds: string[] } = await response.json();
        return new Set(data.storyIds);
      })
      .catch(() => new Set<string>());
  }
  return cachedParticipants;
}

export default function ChristmasStoryBadge({ storyId, top = false }: {
  storyId: string | null;
  top?: boolean;
}) {
  const [participantId, setParticipantId] = useState<string | null>(null);

  useEffect(() => {
    if (!storyId) return;
    let active = true;
    void participants().then(ids => {
      if (active) setParticipantId(ids.has(storyId) ? storyId : null);
    });
    return () => { active = false; };
  }, [storyId]);

  if (!storyId || participantId !== storyId) return null;
  return (
    <i
      role="img"
      aria-label="Participante do Natal entre Histórias"
      title="Participante do Natal entre Histórias"
      className={`christmas-story-badge${top ? ' christmas-story-badge-top' : ''}`}
    />
  );
}
