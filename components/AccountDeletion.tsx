'use client';

import { useRef, useState, type FormEvent } from 'react';

export default function AccountDeletion() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !password || confirmation !== 'EXCLUIR') return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/account', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, confirmation }),
      });
      const data = await response.json();
      if (!response.ok || !data.deleted) throw Error(data.error || 'Não foi possível excluir a conta.');
      window.location.replace('/');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível excluir a conta.');
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[2rem] border border-red-500/20 bg-red-500/[0.025] p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold text-red-300">Excluir conta</h2>
          <p className="mt-1 text-sm text-white/60">Encerra permanentemente o acesso à sua conta.</p>
        </div>
        <button type="button" className="min-h-11 rounded-full border border-red-400/30 px-5 text-sm font-bold text-red-200"
          onClick={() => dialog.current?.showModal()}>Excluir conta</button>
      </div>
      <dialog ref={dialog} className="nook-dialog" aria-labelledby="account-deletion-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => { setPassword(''); setConfirmation(''); setError(''); }}>
        <form className="space-y-4" onSubmit={submit}>
          <h2 id="account-deletion-title" className="text-xl font-bold">Excluir sua conta?</h2>
          <p className="text-sm leading-6 text-white/70">A exclusão é permanente, retira seu perfil de circulação e encerra todas as suas sessões. Registros associados à conta podem permanecer armazenados.</p>
          <label className="block text-sm font-semibold">Senha atual
            <input className="nook-input mt-1 w-full" type="password" autoComplete="current-password"
              value={password} maxLength={1024} onChange={event => setPassword(event.target.value)} required disabled={busy} />
          </label>
          <label className="block text-sm font-semibold">Digite EXCLUIR para confirmar
            <input className="nook-input mt-1 w-full" value={confirmation} autoComplete="off"
              onChange={event => setConfirmation(event.target.value)} required disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="nook-choice w-auto" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="min-h-11 rounded-xl bg-red-300 px-4 text-sm font-bold text-red-950 disabled:opacity-50"
              disabled={busy || !password || confirmation !== 'EXCLUIR'}>
              {busy ? 'Excluindo…' : 'Excluir definitivamente'}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
