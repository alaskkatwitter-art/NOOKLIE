'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { applicationQuestionTemplates } from '@/lib/admin/interview';

export type OpportunityQuestion = { id: string; prompt: string; required: boolean };

const control = 'inline-flex size-10 items-center justify-center rounded-lg border border-white/10 text-ui-accent disabled:opacity-30';

export default function OpportunityQuestions({ questions, onChange }: {
  questions: OpportunityQuestion[];
  onChange: (questions: OpportunityQuestion[]) => void;
}) {
  function add(prompt: string) {
    if (questions.length >= 10) return;
    onChange([...questions, { id: 'q-' + crypto.randomUUID(), prompt, required: true }]);
  }

  function change(id: string, field: Partial<Omit<OpportunityQuestion,'id'>>) {
    onChange(questions.map(question => question.id === id ? { ...question, ...field } : question));
  }

  function move(index: number, step: number) {
    const next = [...questions];
    const target = index + step;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return <fieldset className="space-y-3 rounded-2xl border border-[var(--ui-border)] p-4">
    <legend className="px-2 text-sm font-bold">Perguntas da inscrição</legend>
    <p className="text-sm text-[var(--ui-muted)]">Edite os enunciados, escolha o que é obrigatório e organize a ordem. {questions.length} de 10.</p>
    {questions.map((question,index) => <div key={question.id} className="space-y-2 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-3">
      <label className="nook-field font-semibold">
        Pergunta {index + 1}
        <textarea required minLength={3} maxLength={300} rows={2} className="nook-input" value={question.prompt} onChange={event => change(question.id, { prompt:event.target.value })} />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={question.required} className="accent-ui-action" onChange={event => change(question.id,{required:event.target.checked})} /> Obrigatória
        </label>
        <div className="flex gap-1">
          <button className={control} type="button" disabled={index === 0} aria-label={`Subir pergunta ${index + 1}`} onClick={() => move(index,-1)}><ArrowUp size={16} /></button>
          <button className={control} type="button" disabled={index === questions.length - 1} aria-label={`Descer pergunta ${index + 1}`} onClick={() => move(index,1)}><ArrowDown size={16} /></button>
          <button className={control} type="button" aria-label={`Remover pergunta ${index + 1}`} onClick={() => onChange(questions.filter(item => item.id !== question.id))}><Trash2 size={16} /></button>
        </div>
      </div>
    </div>)}
    {questions.length < 10 && <div className="flex flex-wrap items-end gap-2">
      <button type="button" className="nook-choice !min-h-11 !py-2" onClick={() => add('')}><Plus size={16} aria-hidden /> Nova pergunta</button>
      <label className="nook-field grow">
        Usar uma pergunta pronta
        <select className="nook-input !py-2" value="" onChange={event => { if (event.target.value) add(event.target.value); }}>
          <option value="">Escolher modelo</option>
          {applicationQuestionTemplates.filter(prompt => !questions.some(question => question.prompt === prompt)).map(prompt => <option key={prompt}>{prompt}</option>)}
        </select>
      </label>
    </div>}
  </fieldset>;
}
