'use client';

import { useState } from 'react';
import { Share2 } from 'lucide-react';
import NookPostComposer from './NookPostComposer';

export default function ShareStory({ storyId }: { storyId: string }) {
  const [destination, setDestination] = useState<'feed' | 'mural' | null>(null);
  const [notice, setNotice] = useState('');

  return <div className="min-w-0">
    <details className="relative">
      <summary className="discovery-secondary cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <Share2 size={16} aria-hidden="true" /> Compartilhar história
      </summary>
      <div className="mt-2 grid gap-1 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-1 text-sm">
        {(['feed', 'mural'] as const).map(place => <button key={place} type="button"
          className="min-h-11 rounded-lg px-3 text-left hover:bg-[var(--ui-surface-raised)]" onClick={event => {
            const menu = event.currentTarget.closest('details');
            if (menu) menu.open = false;
            setNotice('');
            setDestination(place);
          }}>
          {place === 'feed' ? 'Compartilhar no feed' : 'Compartilhar no meu mural'}
        </button>)}
      </div>
    </details>
    {notice && <p role="status" className="mt-2 text-sm text-[var(--ui-accent)]">{notice}</p>}
    {destination && <NookPostComposer open origin={destination} initialStoryId={storyId} sharedStory
      onClose={() => setDestination(null)}
      onPublished={() => setNotice(destination === 'feed' ? 'História compartilhada no feed.' : 'História compartilhada no seu mural.')} />}
  </div>;
}
