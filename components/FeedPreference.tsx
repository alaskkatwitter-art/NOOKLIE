'use client';

import { useState } from 'react';
import { setFeedHidden, useFeedHidden } from '@/lib/social/feed-visibility';

export default function FeedPreference() {
  const hidden = useFeedHidden();
  const [error, setError] = useState('');
  return <div>
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" checked={hidden} onChange={event => {
        try { setFeedHidden(event.target.checked); setError(''); }
        catch { setError('Não foi possível salvar neste dispositivo.'); }
      }} />
      Ocultar o feed neste dispositivo
    </label>
    {error && <p role="alert">{error}</p>}
  </div>;
}
