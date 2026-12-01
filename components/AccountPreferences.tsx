'use client';

import { useEffect, useState } from 'react';

export default function AccountPreferences() {
  const [age, setAge] = useState('');
  const [mood, setMood] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth/account/preferences', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setAge(data.age == null ? '' : String(data.age));
        setMood(data.mood ?? '');
        setReady(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('Não foi possível carregar idade e mood.');
      });
    return () => controller.abort();
  }, []);

  return <form className="mt-6 grid gap-3" onSubmit={async event => {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/auth/account/preferences', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ age: age === '' ? null : Number(age), mood }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setMood(data.mood);
      setMessage('Idade e mood salvos.');
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }}>
    <label className="grid gap-1 text-sm">Idade (opcional, só você vê)
      <input type="number" min={1} max={120} className="nook-input" value={age}
        disabled={!ready || saving} onChange={event => setAge(event.target.value)} />
    </label>
    <label className="grid gap-1 text-sm">Meu mood (visível no seu perfil)
      <input className="nook-input" maxLength={80} value={mood}
        placeholder="Como você está hoje?" disabled={!ready || saving} onChange={event => setMood(event.target.value)} />
    </label>
    <button className="nook-choice justify-self-start" disabled={!ready || saving}>{saving ? 'Salvando…' : 'Salvar idade e mood'}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
