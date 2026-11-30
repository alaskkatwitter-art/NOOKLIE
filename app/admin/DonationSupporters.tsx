'use client';

import { useState, type FormEvent } from 'react';

export default function DonationSupporters() {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/admin/doacoes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setNotice(data.awarded
        ? `Selo concedido e agradecimento enviado a @${data.username}.`
        : `@${data.username} já tem o selo e recebeu o agradecimento.`);
      setUsername('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível confirmar a doação.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="mb-5 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)]">
    <summary className="cursor-pointer font-semibold">Doações voluntárias</summary>
    <p className="my-3 text-sm text-[var(--ui-muted)]">Após conferir o Pix, confirme o @ para conceder o selo e enviar o agradecimento individual.</p>
    <form onSubmit={confirm} className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-semibold">
        Username da pessoa
        <input className="nook-input mt-1 block" value={username} maxLength={31} required
          placeholder="@username" onChange={event => setUsername(event.target.value)} disabled={busy} />
      </label>
      <button type="submit" className="nook-primary" disabled={busy}>{busy ? 'Confirmando…' : 'Confirmar doação'}</button>
    </form>
    {notice && <p className="mt-3 text-sm" role="status">{notice}</p>}
  </details>;
}
