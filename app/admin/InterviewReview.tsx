'use client';

import { useState, type FormEvent } from 'react';
import { interviewCriteria, interviewPrompt, type ApplicationInterview } from '@/lib/admin/interview';

type Props = {
  interview?: ApplicationInterview | null;
  department: string;
  canInvite: boolean;
  busy: boolean;
  onInvite: (prompt: string, dueAt: string) => void;
};

export default function InterviewReview({ interview, department, canInvite, busy, onInvite }: Props) {
  const [prompt, setPrompt] = useState(() => interviewPrompt(department));
  const [due, setDue] = useState('');
  if (!interview && !canInvite) return null;

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const timestamp = Date.parse(due);
    if (!Number.isFinite(timestamp)) return;
    if (window.confirm('Enviar a atividade e notificar esta pessoa sobre a segunda fase?')) {
      onInvite(prompt, new Date(timestamp).toISOString());
    }
  }

  const field = 'mt-2 w-full rounded-xl border border-white/15 bg-[#100b12] px-3 py-2 text-sm text-white';
  return <div className="rounded-xl border border-ui-accent/20 bg-ui-accent/5 p-4">
    <h3 className="font-bold text-ui-accent">Segunda fase · atividade prática</h3>
    {interview ? <div className="mt-2 space-y-2 text-sm">
      <p className="whitespace-pre-wrap break-words text-white/80">{interview.prompt}</p>
      <p className="text-xs text-white/65">Prazo em {new Date(interview.due_at).toLocaleString('pt-BR')}</p>
      {interview.response ? <div className="rounded-lg bg-black/25 p-3">
        <p className="font-semibold">Resposta recebida</p>
        <p className="mt-2 whitespace-pre-wrap break-words text-white/80">{interview.response}</p>
      </div> : <p className="font-semibold text-ui-accent">{Date.parse(interview.due_at) <= Date.now() ? 'Prazo encerrado' : 'Aguardando entrega'}</p>}
    </div> : <details className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold">Preparar convite para a segunda fase</summary>
      <form className="mt-3 space-y-3" onSubmit={send}>
        <label className="block text-sm">Enunciado para esta pessoa
          <textarea className={field} value={prompt} onChange={event => setPrompt(event.target.value)} required minLength={20} maxLength={4000} rows={5} />
        </label>
        <label className="block text-sm">Prazo da atividade
          <input className={field} type="datetime-local" required value={due} onChange={event => setDue(event.target.value)} />
        </label>
        <button disabled={busy} className="rounded-xl bg-ui-action px-4 py-2 text-sm font-bold text-ui-on-action disabled:opacity-50">Enviar convite</button>
      </form>
    </details>}
    <div className="mt-3 border-t border-white/10 pt-3 text-xs text-white/70">
      <p className="font-semibold">Critérios para registrar nas observações internas</p>
      <ul className="mt-1 list-disc space-y-1 pl-4">{interviewCriteria.map(criterion => <li key={criterion}>{criterion}</li>)}</ul>
    </div>
  </div>;
}
