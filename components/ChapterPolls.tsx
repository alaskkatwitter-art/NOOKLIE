'use client';

import { feedback } from '@/lib/motion/system';
import { useEffect, useState } from 'react';

export type ChapterPoll = {
  id: string;
  question: string;
  voted: string | null;
  options: { id: string; text: string; votes: number }[];
};

export default function ChapterPolls({ chapterId, editor = false, initial = null }: {
  chapterId: string; editor?: boolean; initial?: ChapterPoll[] | null;
}) {
  const url = `/api/chapters/${chapterId}/reader-tools${editor ? '?editor=1' : ''}`;
  const [updated, setPolls] = useState<ChapterPoll[] | null>(null);
  const polls = updated ?? initial;
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editor) return;
    const controller = new AbortController();
    void fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!controller.signal.aborted) setPolls(data.polls);
    }).catch(() => {
      if (editor && !controller.signal.aborted) setError('Não foi possível carregar a enquete.');
    });
    return () => controller.abort();
  }, [url, editor]);

  async function change(data: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      if (!response.ok) throw Error((await response.json()).error || 'Não foi possível atualizar a enquete.');
      const updated = await fetch(url);
      if (!updated.ok) throw Error('Não foi possível recarregar a enquete.');
      setPolls((await updated.json()).polls);
      if (data.action === 'vote') feedback();
      if (data.action === 'create-poll') {
        setQuestion('');
        setOptions(['', '']);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (!editor && !polls?.length) return null;
  return <section className="my-6 space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4" aria-label="Enquete do capítulo">
    <h2 className="font-bold">Enquete do capítulo</h2>
    {error && <p role="alert" className="text-sm text-[var(--ui-muted)]">{error}</p>}
    {polls?.map(poll => {
      const total = poll.options.reduce((sum, option) => sum + option.votes, 0);
      return <div key={poll.id} className="space-y-2">
        <p className="font-semibold">{poll.question}</p>
        {poll.options.map(option => editor || poll.voted ? (
          <p key={option.id} data-motion-lift={poll.voted === option.id || undefined} className="flex justify-between gap-2 text-sm">
            <span>{option.text}{poll.voted === option.id ? ' · Seu voto' : ''}</span>
            <span>{Math.round(total ? option.votes * 100 / total : 0)}%</span>
          </p>
        ) : <button key={option.id} type="button" disabled={busy} className="nook-choice w-full text-left"
          onClick={() => void change({ action: 'vote', pollId: poll.id, optionId: option.id })}>{option.text}</button>)}
        {(editor || poll.voted) && <p role="status" className="text-xs text-[var(--ui-muted)]">{total} {total === 1 ? 'voto' : 'votos'}</p>}
        {editor && total === 0 && <button type="button" disabled={busy} className="nook-choice"
          onClick={() => void change({ action: 'remove-poll', pollId: poll.id })}>Remover enquete</button>}
      </div>;
    })}
    {editor && polls?.length === 0 && <div className="space-y-2">
      <label className="block text-sm">Pergunta
        <input className="nook-input w-full" value={question} maxLength={240} onChange={event => setQuestion(event.target.value)} />
      </label>
      {options.map((option, index) => <div key={index} className="flex items-end gap-1">
        <label className="block min-w-0 flex-1 text-sm">Opção {index + 1}
          <input className="nook-input w-full" value={option} maxLength={100}
            onChange={event => setOptions(current => current.map((text, i) => i === index ? event.target.value : text))} />
        </label>
        {options.length > 2 && <button type="button" className="nook-choice" aria-label={`Remover opção ${index + 1}`}
          onClick={() => setOptions(current => current.filter((_, i) => i !== index))}>×</button>}
      </div>)}
      {options.length < 6 && <button type="button" className="nook-choice" onClick={() => setOptions(current => [...current, ''])}>Adicionar opção</button>}
      <button type="button" className="nook-primary w-full" disabled={busy || !question.trim() || options.some(option => !option.trim())}
        onClick={() => void change({ action: 'create-poll', question, options })}>Salvar enquete</button>
    </div>}
  </section>;
}
