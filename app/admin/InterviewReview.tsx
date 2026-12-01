'use client';

import { useState, type FormEvent } from 'react';
import { interviewCriteria, interviewTemplates, type ApplicationInterview, type ApplicationPhase } from '@/lib/admin/interview';

type Props = {
  interview?: ApplicationInterview | null;
  department: string;
  canInvite: boolean;
  totalPhases?: number;
  busy: boolean;
  onInvite: (prompt: string, dueAt: string, title: string, phase: number) => void;
};

const field = 'mt-2 w-full rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-2 text-sm';
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo' });

function PhaseDetails({ phase }: { phase: ApplicationPhase }) {
  return <div className="mt-2 space-y-2 text-sm">
    <p className="whitespace-pre-wrap break-words">{phase.prompt}</p>
    <p className="text-xs text-[var(--ui-muted)]">Prazo em {dateFormat.format(new Date(phase.due_at))} (Brasília)</p>
    {phase.response ? <div className="rounded-lg bg-[var(--ui-bg)] p-3">
      <p className="font-semibold">Resposta recebida</p>
      <p className="mt-2 whitespace-pre-wrap break-words">{phase.response}</p>
    </div> : <p className="font-semibold text-ui-accent">{Date.parse(phase.due_at) <= Date.now() ? 'Prazo encerrado' : 'Aguardando entrega'}</p>}
  </div>;
}

export default function InterviewReview({ interview, department, canInvite, totalPhases, busy, onInvite }: Props) {
  const models = interviewTemplates(department);
  const [title, setTitle] = useState(models[0].title);
  const [prompt, setPrompt] = useState(models[0].prompt);
  const [due, setDue] = useState('');
  const [error, setError] = useState('');
  if (!interview && !canInvite) return null;

  const nextPhase = (interview?.phase ?? 1) + 1;
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const timestamp = Date.parse(due + ':00-03:00');
    if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
      setError('Escolha um prazo futuro no horário de Brasília.');
      return;
    }
    setError('');
    if (window.confirm(`Enviar a fase ${nextPhase} e notificar esta pessoa?`)) {
      onInvite(prompt, new Date(timestamp).toISOString(), title, nextPhase);
    }
  }

  return <section className="space-y-3 rounded-2xl border border-ui-accent/25 bg-ui-accent/5 p-4">
    <h3 className="font-bold text-ui-accent">Fases da seleção{totalPhases ? ` · ${totalPhases} etapas` : ''}</h3>
    {interview && <>
      <h4 className="font-semibold">Fase {interview.phase} · {interview.title}</h4>
      <PhaseDetails phase={interview} />
      {!!interview.history.length && <details className="rounded-xl border border-[var(--ui-border)] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Fases anteriores</summary>
        {interview.history.map(phase => <section key={phase.phase} className="mt-3 border-t border-[var(--ui-border)] pt-3">
          <h4 className="text-sm font-semibold">Fase {phase.phase} · {phase.title}</h4>
          <PhaseDetails phase={phase} />
        </section>)}
      </details>}
    </>}
    {canInvite && (!totalPhases || nextPhase <= totalPhases) && (!interview || interview.submitted_at) && <details className="rounded-xl border border-[var(--ui-border)] p-3">
      <summary className="cursor-pointer text-sm font-semibold">Preparar fase {nextPhase}</summary>
      <form className="mt-3 space-y-3" onSubmit={send}>
        <label className="block text-sm">Modelo de fase
          <select className={field} defaultValue="0" onChange={event => {
            const model = models[Number(event.target.value)];
            setTitle(model?.title ?? '');
            setPrompt(model?.prompt ?? '');
          }}>
            {models.map((model,index) => <option value={index} key={model.title}>{model.title}</option>)}
            <option value="custom">Começar do zero</option>
          </select>
        </label>
        <label className="block text-sm">Nome da fase
          <input className={field} value={title} onChange={event => setTitle(event.target.value)} required minLength={3} maxLength={100} />
        </label>
        <label className="block text-sm">Perguntas ou instruções
          <textarea className={field} value={prompt} onChange={event => setPrompt(event.target.value)} required minLength={20} maxLength={4000} rows={5} />
        </label>
        <label className="block text-sm">Prazo da atividade (horário de Brasília)
          <input className={field} type="datetime-local" required value={due} onChange={event => setDue(event.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-ui-accent">{error}</p>}
        <button type="submit" disabled={busy} className="nook-primary">Enviar fase {nextPhase}</button>
      </form>
    </details>}
    <details className="text-sm text-[var(--ui-muted)]">
      <summary className="cursor-pointer">Critérios para avaliação</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">{interviewCriteria.map(criterion => <li key={criterion}>{criterion}</li>)}</ul>
    </details>
  </section>;
}
