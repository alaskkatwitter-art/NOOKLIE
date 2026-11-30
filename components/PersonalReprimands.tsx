'use client';

import { useState, type FormEvent } from 'react';
import { moderationDate, reprimandLevels, reprimandRules, type PersonalReprimand } from '@/lib/moderation/reprimands';

export default function PersonalReprimands({ cases, onAppeal }: {
  cases: PersonalReprimand[];
  onAppeal: (id: string, reason: string) => Promise<void>;
}) {
  const [submitted, setSubmitted] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [appealing, setAppealing] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '');
    setBusy(id);
    setError('');
    try {
      await onAppeal(id, reason);
      setSubmitted(current => [...current, id]);
      setAppealing(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar seu recurso.');
    } finally {
      setBusy(null);
    }
  }

  return <div className="space-y-4">
    {error && <p role="alert" className="nook-status">{error}</p>}
    {cases.map(item => {
      const appeal = submitted.includes(item.id) ? 'pending' : item.appeal_status;
      return <article key={item.id} className="rounded-2xl border border-ui-accent/20 bg-ui-accent/5 p-4 sm:p-5">
        <h2 className="text-base font-bold text-ui-accent">{reprimandLevels[item.level]}</h2>
        <p className="mt-1 text-sm text-white/70">{reprimandRules[item.rule]}</p>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.reason}</p>
        <p className="mt-3 text-xs text-white/60">Aplicada em {moderationDate(item.applied_at)}</p>
        {item.revoked_at ? <p className="mt-1 text-sm text-ui-accent">Revogada</p>
          : item.expires_at ? <p className="mt-1 text-sm text-ui-accent">{item.active ? 'Válida até ' : 'Encerrada em '}{moderationDate(item.expires_at)}</p>
          : item.level === 5 && <p className="mt-1 text-sm text-ui-accent">Bloqueio por tempo indeterminado, sujeito a revisão.</p>}
        {appeal && <p role="status" className="mt-3 text-sm text-ui-accent">
          {appeal === 'pending' ? 'Recurso enviado e aguardando análise.' : appeal === 'upheld' ? 'Recurso analisado. A medida foi mantida.' : 'Recurso analisado. A medida foi revogada.'}
        </p>}
        {item.decision_reason && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.decision_reason}</p>}
        {!appeal && !item.revoked_at && item.level >= 2 && (appealing === item.id
          ? <form className="mt-4 space-y-3" onSubmit={event => void submit(event, item.id)}>
            <label className="nook-field">Explique por que a medida deve ser revisada
              <textarea name="reason" className="nook-input" rows={4} required minLength={10} maxLength={2000} />
            </label>
            <button className="nook-primary" disabled={busy !== null}>Enviar recurso</button>
            <button type="button" className="discovery-secondary ml-2" disabled={busy !== null} onClick={() => setAppealing(null)}>Cancelar</button>
          </form>
          : <button type="button" className="discovery-secondary mt-4" onClick={() => { setError(''); setAppealing(item.id); }}>Contestar medida</button>)}
      </article>;
    })}
  </div>;
}
