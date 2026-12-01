'use client';

import Link from 'next/link';
import { ChevronDown, ReceiptText } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

type Status = 'pending' | 'approved' | 'rejected';

export default function DonationReceipt() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch('/api/doacoes/comprovante', { cache: 'no-store', signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (controller.signal.aborted) return;
      setSignedOut(response.status === 401);
      if (response.ok) setStatus(data.supporter ? 'approved' : data.receipt?.status);
      else if (response.status !== 401) setError(data.error);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível consultar o comprovante.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/doacoes/comprovante', { method: 'POST', body: new FormData(event.currentTarget) });
      const data = await response.json();
      if (response.status === 401) setSignedOut(true);
      if (!response.ok) throw Error(data.error);
      setStatus('pending');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar o comprovante.');
    } finally { setBusy(false); }
  }

  return <details id="comprovante" className="mt-6 rounded-2xl border border-ui-accent/35 bg-black/20" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 p-4 font-semibold text-ui-accent">
      <ReceiptText size={22} className="shrink-0" aria-hidden />
      <span className="flex-1">Já doou? Mande o comprovante e aguarde o seu selo</span>
      <ChevronDown size={18} aria-hidden />
    </summary>
    <div className="space-y-3 border-t border-ui-accent/20 p-4 text-sm">
      {loading ? <p role="status">Consultando comprovante…</p>
        : signedOut ? <Link href="/login" className="nook-primary">Entrar para enviar</Link>
        : status === 'approved' ? <p role="status">Seu selo Apoio ao Nooklie está no perfil. Obrigada por apoiar!</p>
        : status === 'pending' ? <p role="status">Comprovante recebido. Aguarde a conferência e acompanhe por aqui ou nas notificações.</p>
        : <form className="space-y-3" onSubmit={submit}>
          {status === 'rejected' && <p>O comprovante anterior não foi validado. Você pode enviar outro.</p>}
          <p className="text-[var(--ui-muted)]">O comprovante fica disponível para a administração. Envie pela conta que deve receber o selo.</p>
          <label className="nook-field">
            Comprovante Pix (PDF, JPG, PNG ou WebP de até 5 MB)
            <input type="file" name="receipt" accept="application/pdf,image/jpeg,image/png,image/webp" required className="nook-input" />
          </label>
          <button disabled={busy} type="submit" className="nook-primary">{busy ? 'Enviando…' : 'Enviar comprovante'}</button>
        </form>}
      {error && <p role="alert">{error}</p>}
    </div>
  </details>;
}
