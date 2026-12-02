'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

export default function PasswordChange() {
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const newPassword = form.get('newPassword');
    if (newPassword !== form.get('confirmation')) {
      setError('As novas senhas precisam ser iguais.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/account/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: form.get('currentPassword'), newPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.changed) throw Error(result.error || 'Não foi possível alterar a senha.');
      setChanged(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar a senha.');
    } finally {
      setBusy(false);
    }
  }

  const input = 'rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-2';
  return (
    <section className="rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 text-[var(--ui-text)]">
      <h2 className="font-bold">Alterar senha</h2>
      {changed ? (
        <p role="status" className="mt-2 text-sm">Senha alterada. <Link href="/login" className="font-bold text-ui-accent underline">Entre com a nova senha</Link>.</p>
      ) : (
        <form onSubmit={submit} className="mt-4 grid max-w-md gap-3">
          <p className="text-sm text-[var(--ui-muted)]">A alteração encerra as sessões em todos os dispositivos.</p>
          <label className="grid gap-1 text-sm">Senha atual
            <input className={input} type="password" name="currentPassword" autoComplete="current-password" required maxLength={1024} disabled={busy} />
          </label>
          <label className="grid gap-1 text-sm">Nova senha
            <input className={input} type="password" name="newPassword" autoComplete="new-password" required minLength={8} maxLength={72} disabled={busy} />
          </label>
          <label className="grid gap-1 text-sm">Confirme a nova senha
            <input className={input} type="password" name="confirmation" autoComplete="new-password" required minLength={8} maxLength={72} disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm">{error}</p>}
          <button className="nook-primary justify-self-start" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
        </form>
      )}
    </section>
  );
}
