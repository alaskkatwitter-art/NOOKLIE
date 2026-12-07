'use client';

import { useEffect, useState } from 'react';

export default function AiFanfictionPreference() {
  const [accountId, setAccountId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/reader/content-preferences', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setEnabled(data.hideAiFanfiction);
        setAccountId(data.accountId);
      }).catch(() => {
        if (!controller.signal.aborted) setMessage('Não foi possível carregar esta preferência.');
      });
    return () => controller.abort();
  }, []);

  async function save(value: boolean) {
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/reader/content-preferences', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, hideAiFanfiction: value }),
      });
      if (!response.ok) throw new Error();
      setEnabled(value);
      setMessage('Preferência salva na sua conta.');
    } catch {
      setMessage('Não foi possível salvar a preferência. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  return <div className="mt-5 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
    <label className="flex items-start gap-3 font-semibold">
      <input type="checkbox" checked={enabled} disabled={!accountId || saving}
        onChange={event => void save(event.target.checked)} className="mt-1 size-4 accent-ui-action" />
      Não mostrar histórias com IA sinalizada
    </label>
    <p className="mt-2 text-sm text-[var(--ui-muted)]">Oculta histórias que sinalizam uso de IA na obra ou na capa.</p>
    {message && <p className="mt-2 text-sm" role="status">{message}</p>}
  </div>;
}
