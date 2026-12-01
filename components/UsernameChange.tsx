'use client';

import { useRef, useState, type FormEvent } from 'react';

export default function UsernameChange({ username, onChange }: { username: string; onChange: (username: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/account/username', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name, password }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Não foi possível trocar o username.');
      onChange(data.username);
      setNotice('Seu username foi atualizado.');
      dialog.current?.close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível trocar o username.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="mt-3 min-h-10 font-semibold text-ui-accent hover:underline"
        onClick={() => { setName(username); setNotice(''); dialog.current?.showModal(); }}>
        Alterar username
      </button>
      {notice && <p role="status" className="text-sm text-ui-accent">{notice}</p>}
      <dialog ref={dialog} className="nook-dialog" aria-labelledby="username-change-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => { setPassword(''); setError(''); }}>
        <form className="space-y-4" onSubmit={submit}>
          <h2 id="username-change-title" className="text-xl font-bold">Alterar username</h2>
          <p className="text-sm text-white/70">Use o novo @ para entrar na conta. Seu @ antigo fica disponível. O link antigo aponta para seu perfil enquanto ninguém assumir esse @.</p>
          <label className="block text-sm font-semibold">Novo username
            <input className="nook-input mt-1 w-full" autoComplete="off" autoCapitalize="none"
              minLength={3} maxLength={30} pattern="[A-Za-z0-9_]{3,30}" value={name}
              onChange={event => setName(event.target.value.trimStart().replace(/^@/, ''))} required disabled={busy} />
          </label>
          <label className="block text-sm font-semibold">Senha atual
            <input className="nook-input mt-1 w-full" type="password" autoComplete="current-password"
              value={password} maxLength={1024} onChange={event => setPassword(event.target.value)} required disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="nook-choice w-auto" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="nook-primary" disabled={busy || name.toLowerCase() === username}>
              {busy ? 'Salvando…' : 'Salvar novo username'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
