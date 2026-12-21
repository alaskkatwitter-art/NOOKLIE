'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';

const endpoint = '/api/auth/account/authenticator';
const field = 'rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-2';

type Setup = { secret: string; account: string };

export default function StaffAuthenticator() {
  const [eligible, setEligible] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [finished, setFinished] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(response => response.json()).then(state => {
        if (!controller.signal.aborted) {
          setEligible(state.eligible === true);
          setEnabled(state.enabled === true);
        }
      }).catch(() => {});
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const body = setup ? { action: 'confirm', code: fields.get('code') } :
        { action: 'start', password: fields.get('password'), recoveryKey: fields.get('recoveryKey') };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Não foi possível configurar o autenticador.');
      form.reset();
      if (setup) {
        setSetup(null);
        setFinished(true);
        setEnabled(true);
      } else {
        setSetup({ secret: result.secret, account: result.account });
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível configurar o autenticador.');
    } finally {
      setBusy(false);
    }
  }

  if (!eligible) return null;
  return (
    <section className="rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 text-[var(--ui-text)]">
      <h2 className="font-bold">Verificação em duas etapas da equipe</h2>
      {finished ? (
        <p role="status" className="mt-2 text-sm">Autenticador ativado. As sessões anteriores foram encerradas. <Link href="/login?entrar=1" className="font-bold text-ui-accent underline">Entre com um código novo.</Link></p>
      ) : enabled ? <p className="mt-2 text-sm">Seu autenticador está ativo.</p> : (
        <form onSubmit={submit} className="mt-4 grid max-w-md gap-3">
          {setup ? <>
            <p className="text-sm">Adicione uma conta baseada em tempo no seu aplicativo autenticador. Use o nome {setup.account} e esta chave.</p>
            <code className="break-all select-all rounded-xl bg-[var(--ui-bg)] p-3">{setup.secret}</code>
            <label className="grid gap-1 text-sm">Código do autenticador
              <input className={field} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
            </label>
          </> : <>
            <p className="text-sm">Tenha em mãos a chave de recuperação salva quando sua conta foi criada. Ativar o autenticador encerra suas sessões atuais.</p>
            <label className="grid gap-1 text-sm">Senha atual
              <input className={field} type="password" name="password" autoComplete="current-password" required maxLength={72} />
            </label>
            <label className="grid gap-1 text-sm">Chave de recuperação
              <input className={field} type="password" name="recoveryKey" autoComplete="off" required maxLength={32} />
            </label>
          </>}
          {error && <p role="alert" className="text-sm">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button className="nook-primary" disabled={busy}>{setup ? 'Ativar autenticador' : 'Gerar chave de configuração'}</button>
            {setup && <button type="button" className="text-sm underline" disabled={busy} onClick={() => { setSetup(null); setError(''); }}>Recomeçar</button>}
          </div>
        </form>
      )}
    </section>
  );
}
