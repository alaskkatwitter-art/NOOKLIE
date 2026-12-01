'use client';

import { useState } from 'react';
import type { CandidateAgreement } from '@/lib/team/agreement';

export default function AppointmentAgreement({ id, agreement, refresh }: {
  id: string; agreement: CandidateAgreement; refresh: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [allowAnnouncement, setAllowAnnouncement] = useState(false);
  const { document, accepted_at, declined_at } = agreement;
  const pending = !accepted_at && !declined_at;

  async function respond(action: 'accept' | 'decline' | 'withdraw_announcement') {
    const confirmed = action === 'accept' ? confirm : window.confirm(action === 'decline'
      ? 'Recusar a nomeação e liberar a vaga?' : 'Retirar a autorização para novos anúncios de boas-vindas?');
    if (!confirmed) return;
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/applications/agreement', {
        method: action === 'withdraw_announcement' ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, confirm: confirmed, allowAnnouncement, version: document.version }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Não foi possível registrar sua decisão.');
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível registrar sua decisão.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="w-full space-y-3 rounded-xl border border-ui-accent/25 bg-ui-accent/5 p-4">
    <h3 className="font-bold">{accepted_at ? 'Acordo assinado' : declined_at ? 'Nomeação recusada' : 'Assine o acordo para confirmar o cargo'}</h3>
    <p className="text-sm text-white/75">{document.role} · {document.department}</p>
    {accepted_at && <p className="text-sm text-white/75">Aceite em {new Date(accepted_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (horário de Brasília).</p>}
    <details open={pending} className="rounded-lg border border-white/15 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Acordo da equipe · versão {document.version}</summary>
      <div className="mt-3 space-y-3 text-sm leading-6 text-white/80">
        <h4 className="font-bold">{document.title}</h4>
        <p className="whitespace-pre-wrap break-words"><strong className="block">Atribuições do cargo</strong>{document.duties}</p>
        {document.clauses.map(clause => <div key={clause.title}><h5 className="font-bold">{clause.title}</h5><p>{clause.text}</p></div>)}
      </div>
    </details>
    <a className="inline-block text-sm font-semibold text-ui-accent underline" href={`/api/applications/agreement?id=${id}`}>Baixar uma cópia do acordo</a>
    {!!agreement.allow_announcement && <button type="button" disabled={busy}
      onClick={() => void respond('withdraw_announcement')} className="block text-sm font-semibold text-ui-accent underline">
      Retirar autorização para novos anúncios
    </button>}
    {pending && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void respond('accept'); }}>
      <fieldset disabled={busy} className="space-y-3">
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required checked={confirm} onChange={e => setConfirm(e.target.checked)} /> Li o acordo e concordo em assiná-lo com a minha conta.</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={allowAnnouncement} onChange={e => setAllowAnnouncement(e.target.checked)} /> Autorizo, se meu perfil for público, o uso do meu @ em uma matéria de boas-vindas. Esta opção é facultativa.</label>
        <div className="flex flex-wrap gap-2">
          <button disabled={!confirm} className="rounded-xl bg-ui-action px-4 py-2 text-sm font-bold text-ui-on-action disabled:opacity-50">Assinar e assumir cargo</button>
          <button type="button" onClick={() => void respond('decline')} className="rounded-xl border border-white/15 px-4 py-2 text-sm">Recusar nomeação</button>
        </div>
      </fieldset>
    </form>}
    {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
  </section>;
}
