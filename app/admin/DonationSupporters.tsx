'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

type Receipt = { id: string; username: string | null; created_at: string };

export default function DonationSupporters() {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const [open, setOpen] = useState(false);
  const [receipts, setReceipts] = useState<Receipt[]>();
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/admin/doacoes', { cache:'no-store',signal });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    if (!signal?.aborted) setReceipts(data.receipts);
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void load(controller.signal).catch(error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
  }, [open,load]);

  async function review(receipt: Receipt, status: 'approved' | 'rejected') {
    if (busy || !window.confirm(status === 'approved' ? 'O Pix foi conferido? Ao confirmar, o perfil recebe o selo.' : 'Recusar este comprovante? A pessoa poderá enviar outro.')) return;
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/admin/doacoes', {
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ id:receipt.id,status }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setReceipts(current => current?.filter(item => item.id !== receipt.id));
      setNotice(status === 'approved' ? 'Doação confirmada. O selo e o agradecimento foram registrados.' : 'Comprovante recusado.');
      void load().catch(() => undefined);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível analisar o comprovante.');
    } finally { setBusy(false); }
  }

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

  return <details onToggle={event => setOpen(event.currentTarget.open)} className="mb-5 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)]">
    <summary className="cursor-pointer font-semibold">Doações voluntárias</summary>
    <section className="my-4 space-y-3">
      <h3 className="font-semibold">Comprovantes para analisar</h3>
      {!receipts ? <p className="text-sm text-[var(--ui-muted)]">Consultando comprovantes…</p> :
        !receipts.length ? <p className="text-sm text-[var(--ui-muted)]">Nenhum comprovante em análise.</p> :
        <ul className="space-y-2">{receipts.map(receipt => <li key={receipt.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--ui-border)] p-3">
          <div className="min-w-36 flex-1">
            <p className="font-semibold">{receipt.username ? '@' + receipt.username : 'Perfil indisponível'}</p>
            <time className="text-xs text-[var(--ui-muted)]" dateTime={receipt.created_at}>{new Date(receipt.created_at).toLocaleDateString('pt-BR', { timeZone:'America/Sao_Paulo' })}</time>
          </div>
          <a className="text-sm font-semibold text-ui-accent underline" href={'/api/admin/doacoes?receipt=' + receipt.id}>Baixar comprovante</a>
          <button type="button" className="nook-primary" disabled={busy || !receipt.username} onClick={() => void review(receipt,'approved')}>Confirmar e dar selo</button>
          <button type="button" className="nook-choice !min-h-11 !py-2" disabled={busy} onClick={() => void review(receipt,'rejected')}>Recusar</button>
        </li>)}</ul>}
    </section>
    <h3 className="my-3 font-semibold">Confirmação manual por @</h3>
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
