'use client';

import { useEffect, useState } from 'react';
import { reasons, surfaces, type Reason, type Sensitivity, type Surface } from '@/lib/nookcare/classifier';

const endpoint = '/api/moderation/nookcare';
const states = {
  pending: 'Aguardando análise', flagged: 'Sinalizado', forwarded: 'Encaminhado',
  approved: 'Aprovado', confirmed: 'Sinalização confirmada', dismissed: 'Encerrado sem aprovação', false_positive: 'Falso positivo',
};
const spaces = { feed: 'Publicações', comments: 'Comentários', replies: 'Respostas', quotes: 'Republicações com texto', edits: 'Edições' };
const metricLabels = { revised: 'Revisões iniciadas', flagged: 'Sinalizações', held: 'Envios para análise', false_positive: 'Falsos positivos' };
const actionLabels = {
  approve: 'Aprovar', confirm: 'Confirmar sinalização', false_positive: 'Marcar como falso positivo', escalate: 'Encaminhar para avaliação superior', dismiss: 'Encerrar sem aprovação',
};
type Case = {
  id: string; content_id: string; content_type: 'post' | 'comment'; surface: Surface; level: number; reasons: Reason[];
  status: keyof typeof states; created_at: string; username: string; prior_confirmed: number; text: string | null;
  attachments: number; justification: string | null;
};
type Settings = { enabled: number; surfaces: Surface[]; sensitivity: Sensitivity; expressions: string[]; revision: number; runtime: boolean };
type Queue = {
  cases: Case[]; hasMore: boolean; access: { can_decide: number; can_escalated: number };
  metrics: { event: keyof typeof metricLabels; total: number }[]; settings: Settings | null;
};

async function fetchCare(path: string, options: RequestInit) {
  const response = await fetch(path,{ ...options,cache:'no-store' });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

function SettingsForm({ settings, save, busy }: { settings: Settings; save: (payload: object) => Promise<void>; busy: boolean }) {
  return <details className="nook-card p-4">
    <summary className="cursor-pointer font-bold">Configuração</summary>
    {!settings.runtime && <p className="mt-3">A variável do Worker está desligada. As regras salvas entram em vigor quando ela é ativada.</p>}
    <form className="mt-4 grid gap-4" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      void save({ type: 'settings', enabled: fields.has('enabled'), spaces: fields.getAll('space'),
        sensitivity: fields.get('sensitivity'), revision: settings.revision,
        expressions: String(fields.get('expressions')).split('\n').map(line => line.trim()).filter(Boolean),
      });
    }}>
      <label><input type="checkbox" name="enabled" defaultChecked={Boolean(settings.enabled)} /> Ativar o NookCare</label>
      <fieldset className="grid gap-2">
        <legend>Espaços públicos</legend>
        {surfaces.map(space => <label key={space}>
          <input type="checkbox" name="space" value={space} defaultChecked={settings.surfaces.includes(space)} /> {spaces[space]}
        </label>)}
      </fieldset>
      <label className="grid gap-1">Sensibilidade
        <select name="sensitivity" className="nook-choice" defaultValue={settings.sensitivity}>
          <option value="low">Baixa</option><option value="balanced">Equilibrada</option><option value="high">Alta</option>
        </select>
      </label>
      <label className="grid gap-1">Expressões monitoradas, uma por linha
        <textarea className="nook-choice" name="expressions" rows={5} defaultValue={settings.expressions.join('\n')} />
      </label>
      <button className="discovery-primary" disabled={busy}>Salvar configuração</button>
    </form>
  </details>;
}

export default function NookCareWorkspace() {
  const [queue,setQueue] = useState<Queue | null>(null);
  const [filter,setFilter] = useState('');
  const [page,setPage] = useState(1);
  const [refresh,setRefresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [feedback,setFeedback] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetchCare(endpoint + '?' + new URLSearchParams({ page: String(page), status: filter }),{ signal: controller.signal })
      .then(setQueue, failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[filter,page,refresh]);

  async function save(payload: object) {
    if (busy) return;
    setBusy(true); setError(''); setFeedback('');
    try {
      await fetchCare(endpoint,{ method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload) });
      setFeedback('Alteração registrada.');
      setRefresh(value => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar.');
    } finally { setBusy(false); }
  }

  return <div className="grid gap-4">
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {queue?.settings && <SettingsForm key={queue.settings.revision} settings={queue.settings} save={save} busy={busy} />}
    {queue && <>
      <section className="nook-card p-4">
        <h2 className="font-bold">Últimos 30 dias</h2>
        <dl className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(Object.keys(metricLabels) as Array<keyof typeof metricLabels>).map(key => <div key={key}>
            <dt>{metricLabels[key]}</dt><dd className="font-bold">{queue.metrics.find(metric => metric.event === key)?.total ?? 0}</dd>
          </div>)}
        </dl>
      </section>
      <label className="grid gap-1">Ocorrências
        <select className="nook-choice" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
          <option value="">Todas</option>
          {Object.entries(states).filter(([value]) => value !== 'forwarded' || queue.access.can_escalated)
            .map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {!queue.cases.length && <p>Nenhuma ocorrência encontrada.</p>}
      {queue.cases.map(item => {
        const open = ['pending','flagged','forwarded'].includes(item.status);
        return <article className="nook-card grid gap-3 p-4" key={item.id}>
          <header>
            <h2 className="font-bold">@{item.username} · {spaces[item.surface]}</h2>
            <p>{states[item.status]} · Nível {item.level}</p>
            <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString('pt-BR')}</time>
          </header>
          <ul className="list-disc pl-5">{item.reasons.map(reason => <li key={reason}>{reasons[reason]}</li>)}</ul>
          <p>Ocorrências anteriores confirmadas em 90 dias: {item.prior_confirmed}</p>
          {item.text && <blockquote className="whitespace-pre-wrap break-words rounded-xl bg-black/5 p-3">{item.text}</blockquote>}
          {!!item.attachments && <div className="flex flex-wrap gap-3">
            {Array.from({ length:item.attachments },(_,index) => <a className="discovery-secondary" key={index}
              href={endpoint + '?' + new URLSearchParams({ case:item.id,attachment:String(index) })}
              target="_blank" rel="noreferrer">Abrir anexo {index + 1}</a>)}
          </div>}
          {item.level === 2 && item.content_type === 'post' && <a className="discovery-secondary" href={'/feed?post=' + encodeURIComponent(item.content_id)}>Abrir publicação</a>}
          {item.justification && <p>Justificativa registrada: {item.justification}</p>}
          {open && Boolean(queue.access.can_decide) && <form className="grid gap-2" onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void save({ id:item.id,decision:data.get('decision'),reason:data.get('reason') });
          }}>
            <label className="grid gap-1">Ação
              <select className="nook-choice" name="decision" required defaultValue="">
                <option value="" disabled>Selecione</option>
                {Object.entries(actionLabels).filter(([value]) =>
                  (value !== 'escalate' || item.status !== 'forwarded') &&
                  (value !== 'approve' || item.level === 3) && (value !== 'confirm' || item.level === 2))
                  .map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {item.level === 3 && <p>Ao aprovar ou confirmar um falso positivo, o conteúdo retido será publicado.</p>}
            <label className="grid gap-1">Justificativa
              <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="nook-choice" />
            </label>
            <button className="discovery-primary" disabled={busy}>Registrar decisão</button>
          </form>}
        </article>;
      })}
      {(page > 1 || queue.hasMore) && <nav aria-label="Páginas de ocorrências" className="flex gap-3">
        <button className="discovery-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
        <button className="discovery-secondary" disabled={!queue.hasMore} onClick={() => setPage(page + 1)}>Próxima</button>
      </nav>}
    </>}
    {!queue && !error && <p role="status">Carregando ocorrências…</p>}
  </div>;
}
