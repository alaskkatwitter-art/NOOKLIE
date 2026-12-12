'use client';

import { useEffect, useState } from 'react';
import { feedMutedWordsKey } from '@/lib/social/feed-muted-words';

export default function FeedMutedWordsPreference({ userId }: { userId: string }) {
  const [value, setValue] = useState('');
  const [ready, setReady] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    try {
      setValue(localStorage.getItem(feedMutedWordsKey(userId)) ?? '');
      setReady(true);
    } catch {
      setFeedback('As preferências deste dispositivo estão indisponíveis.');
    }
  }, [userId]);

  return (
    <form className="feed-preference-form" onSubmit={event => {
      event.preventDefault();
      try {
        const savedValue = value.trim();
        localStorage.setItem(feedMutedWordsKey(userId), savedValue);
        setValue(savedValue);
        setFeedback('Filtro do feed salvo neste dispositivo.');
      } catch {
        setFeedback('Não foi possível salvar o filtro neste dispositivo.');
      }
    }}>
      <label htmlFor="feed-muted-words">Palavras silenciadas</label>
      <p id="feed-muted-help">Separe palavras ou expressões por vírgulas. O filtro vale para este dispositivo.</p>
      <textarea id="feed-muted-words" aria-describedby="feed-muted-help" className="nook-input"
        maxLength={1000} rows={3} value={value} disabled={!ready}
        onChange={event => { setValue(event.target.value); setFeedback(''); }} />
      <button type="submit" className="editorial-action" disabled={!ready}>Salvar filtro</button>
      {feedback && <p role="status">{feedback}</p>}
    </form>
  );
}
