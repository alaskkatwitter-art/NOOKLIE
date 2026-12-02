'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { moderationDate, reprimandLevels, reprimandRules, suspensionDays, type ReprimandLevel } from '@/lib/moderation/reprimands';
import type { StaffReprimand } from '@/lib/database/d1-moderation-reprimands';

const endpoint = '/api/moderation/reprimands';
const views = {
  pending: 'Casos em análise',
  active: 'Restrições ativas',
  appeals: 'Recursos recebidos',
  forwarded: 'Casos encaminhados',
} as const;
type Filter = 'all' | keyof typeof views;
type Mode = 'open' | 'forward' | 'apply';
type Action = 'apply' | 'dismiss' | 'escalate' | 'uphold' | 'revoke';

type HistoryResponse = {
  cases: StaffReprimand[];
  hasMore: boolean;
  state: Record<keyof typeof views, number> & { canReview: number };
  target: { id: string; username: string; display_name: string | null } | null;
};

const statusLabels = {
  pending: 'Em análise',
  forwarded: 'Encaminhada à moderação',
  applied: 'Medida aplicada',
  dismissed: 'Encerrada sem medida',
};

function MeasureFields({ maxLevel }: { maxLevel: number }) {
  const [level, setLevel] = useState<ReprimandLevel>(1);
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className="nook-field">Medida
      <select name="level" className="nook-input" value={level} onChange={e => setLevel(Number(e.target.value) as ReprimandLevel)}>
        {Object.entries(reprimandLevels).map(([value, label]) => <option key={value} value={value} disabled={Number(value)>maxLevel}>
          {value} · {label}{Number(value)>maxLevel ? ' (restrito)' : ''}
        </option>)}
      </select>
    </label>
    {level === 4 && <label className="nook-field">Duração da suspensão
      <select name="days" className="nook-input">{suspensionDays.map(days => <option key={days} value={days}>{days} dias</option>)}</select>
    </label>}
    {level === 3 && <p className="nook-muted self-end pb-2">Bloqueia comentários, publicações no feed e mensagens por 24 horas.</p>}
    {level === 5 && <p className="nook-muted self-end pb-2">Encerra as sessões imediatamente. A pessoa tem 24 horas para se manifestar por e-mail. A conta é excluída em 48 horas se a medida continuar válida.</p>}
  </div>;
}

function CaseCard({ item, maxLevel, canReview, busy, onDecision }: {
  item: StaffReprimand;
  maxLevel: number;
  canReview: boolean;
  busy: boolean;
  onDecision: (id: string, action: Action, data?: object) => void;
}) {
  const unresolved = item.status === 'pending' || (item.status === 'forwarded' && maxLevel === 5);
  const reviewable = canReview && item.status === 'applied' && !item.revoked_at;
  const displayStatus = item.revoked_at ? 'Revogada' : item.expires_at && !item.active ? 'Restrição encerrada' : statusLabels[item.status];
  return <details className="nook-card">
    <summary className="cursor-pointer">
      <span className="font-bold">@{item.username} · {item.level ? reprimandLevels[item.level] : reprimandRules[item.rule]}</span>
      <span className="mt-1 block text-xs text-ui-accent/70">{displayStatus} · {moderationDate(item.created_at)}</span>
    </summary>
    <div className="mt-4 space-y-3 text-sm">
      {item.level && <p>{reprimandRules[item.rule]}</p>}
      <p className="whitespace-pre-wrap break-words text-white/80">{item.reason}</p>
      <p className="nook-muted">Registrada por @{item.created_by}{item.applied_by ? ' · Aplicada por @' + item.applied_by : ''}</p>
      {item.prior_applied > 0 && <p className="nook-muted">Medidas anteriores no momento do registro · {item.prior_applied}</p>}
      {item.appeal_until && !item.revoked_at && <p className="nook-muted">Manifestação por e-mail até {moderationDate(item.appeal_until)} · Referência {item.id}</p>}
      {item.delete_at && !item.revoked_at && <p className="nook-muted">Exclusão programada para {moderationDate(item.delete_at)}</p>}
      {item.expires_at && <p className="nook-muted">Término previsto · {moderationDate(item.expires_at)}</p>}
      {(item.evidence_links.length > 0 || item.evidence_files.length > 0) && <ul aria-label="Evidências" className="flex flex-wrap gap-2">
        {item.evidence_links.map((url, index) => <li key={url}><a className="discovery-secondary" href={url} target="_blank" rel="noopener noreferrer">Link {index+1}</a></li>)}
        {item.evidence_files.map((file, index) => <li key={file}>
          <a className="discovery-secondary" href={endpoint+'/evidence/'+item.id+'/'+file} target="_blank" rel="noopener noreferrer">Imagem {index+1}</a>
        </li>)}
      </ul>}
      {item.appeal_status && <section className="rounded-xl border border-ui-accent/20 p-3">
        <h3 className="font-semibold">Recurso {item.appeal_status === 'pending' ? 'em análise' : 'analisado'}</h3>
        <p className="mt-2 whitespace-pre-wrap break-words">{item.appeal_reason}</p>
        {item.decision_reason && <p className="mt-2 whitespace-pre-wrap break-words text-ui-accent">{item.decision_reason}</p>}
      </section>}
      {unresolved && <form className="space-y-3 border-t border-white/10 pt-4" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const level = Number(form.get('level'));
        if (window.confirm(`Aplicar ${reprimandLevels[level as ReprimandLevel]} a @${item.username}?`)) {
          onDecision(item.id,'apply',{ level, days: Number(form.get('days')) });
        }
      }}>
        <MeasureFields maxLevel={maxLevel} />
        <div className="flex flex-wrap gap-2">
          <button className="nook-primary" disabled={busy}>Aplicar medida</button>
          {item.status === 'pending' && <button type="button" className="discovery-secondary" disabled={busy}
            onClick={() => onDecision(item.id,'escalate')}>Encaminhar à moderação</button>}
          <button type="button" className="discovery-secondary" disabled={busy} onClick={() => {
            if (window.confirm('Encerrar esta ocorrência sem aplicar medida?')) onDecision(item.id,'dismiss');
          }}>Encerrar ocorrência</button>
        </div>
      </form>}
      {reviewable && <form className="space-y-3 border-t border-white/10 pt-4" onSubmit={event => {
        event.preventDefault();
        const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'uphold' ? 'uphold' : 'revoke';
        const reason = String(new FormData(event.currentTarget).get('reason') ?? '');
        if (window.confirm(action === 'revoke' ? 'Revogar esta medida?' : 'Manter esta medida e concluir o recurso?')) {
          onDecision(item.id,action,{ reason });
        }
      }}>
        <label className="nook-field">Justificativa da revisão
          <textarea name="reason" className="nook-input" required minLength={10} maxLength={2000} rows={3} />
        </label>
        <div className="flex flex-wrap gap-2">
          {item.appeal_status === 'pending' && <button className="discovery-secondary" value="uphold" disabled={busy}>Manter medida</button>}
          <button className="discovery-secondary" value="revoke" disabled={busy}>Revogar medida</button>
        </div>
      </form>}
    </div>
  </details>;
}

export default function ReprimandWorkspace({ maxLevel }: { maxLevel: number }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [username, setUsername] = useState('');
  const [targetUsername, setTargetUsername] = useState('');
  const [mode, setMode] = useState<Mode>('open');
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submissionId = useRef('');

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const params = new URLSearchParams({ username, filter, page: String(page) });
      const response = await fetch(endpoint + '?' + params, { cache: 'no-store', signal });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (!signal?.aborted) setData(result);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o histórico.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [username, filter, page]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    if (mode === 'apply' && !window.confirm(`Aplicar ${reprimandLevels[Number(body.get('level')) as ReprimandLevel]} a ${body.get('username')}?`)) return;
    submissionId.current ||= crypto.randomUUID();
    body.set('id', submissionId.current);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(endpoint, { method: 'POST', body });
      if (!response.ok) throw Error((await response.json()).error);
      submissionId.current = '';
      form.reset();
      setTargetUsername('');
      setMode('open');
      setNotice(mode === 'apply' ? 'Medida aplicada. O usuário foi notificado.' : mode === 'forward' ? 'Ocorrência encaminhada à moderação.' : 'Ocorrência registrada para análise.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível registrar a ocorrência.');
    } finally { setBusy(false); }
  }

  async function decide(id: string, action: Action, fields = {}) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, ...fields }),
      });
      if (!response.ok) throw Error((await response.json()).error);
      setNotice('Decisão registrada no histórico.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível registrar a decisão.');
    } finally { setBusy(false); }
  }

  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Filtrar ocorrências">
      {(Object.entries(views) as [keyof typeof views, string][]).map(([value, label]) => <button type="button" key={value}
        className={`nook-card text-left ${filter === value ? 'ring-1 ring-ui-accent/70' : 'hover:border-ui-accent/40'}`}
        aria-pressed={filter === value} onClick={() => { setLoading(true); setError(''); setFilter(filter === value ? 'all' : value); setPage(1); }}>
        <strong className="block text-xl text-ui-accent">{data?.state[value] ?? '—'}</strong>
        <span className="text-sm text-white/75">{label}</span>
      </button>)}
    </div>
    {error && <p role="alert" className="nook-status mt-4">{error}</p>}
    {notice && <p role="status" className="nook-status mt-4">{notice}</p>}
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="nook-card">
        <h2 className="text-lg font-bold">Registrar ocorrência</h2>
        <form className="mt-4 space-y-4" onSubmit={event => void create(event)}>
          <label className="nook-field">Usuário envolvido
            <input name="username" className="nook-input" placeholder="@username" value={targetUsername} onChange={event => setTargetUsername(event.target.value)}
              autoComplete="off" maxLength={31} required />
          </label>
          <label className="nook-field">Regra violada
            <select name="rule" defaultValue="" className="nook-input" required>
              <option value="" disabled>Selecione a regra</option>
              {Object.entries(reprimandRules).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <Link href="/politicas" target="_blank" className="inline-block text-sm text-ui-accent underline">Consultar políticas</Link>
          <label className="nook-field">Justificativa
            <textarea name="reason" className="nook-input" rows={4} minLength={10} maxLength={2000} required />
            <span className="nook-muted text-xs">A pessoa recebe esta justificativa se uma medida for aplicada.</span>
          </label>
          <label className="nook-field">Links de evidência
            <textarea name="links" className="nook-input" rows={2} placeholder="Um link por linha, até cinco" maxLength={2505} />
          </label>
          <label className="nook-field">Capturas de tela
            <input type="file" name="evidence" multiple accept="image/jpeg,image/png,image/webp" className="nook-input" />
            <span className="nook-muted text-xs">Até três imagens JPG, PNG ou WebP de 2 MB cada.</span>
          </label>
          <label className="nook-field">O que deseja fazer?
            <select name="mode" className="nook-input" value={mode} onChange={event => setMode(event.target.value as Mode)}>
              <option value="open">Salvar para análise</option>
              <option value="forward">Encaminhar à moderação</option>
              <option value="apply">Aplicar uma medida agora</option>
            </select>
          </label>
          {mode === 'apply' && <MeasureFields maxLevel={maxLevel} />}
          <button className="nook-primary" disabled={busy}>
            {busy ? 'Salvando…' : mode === 'apply' ? 'Aplicar medida' : mode === 'forward' ? 'Encaminhar ocorrência' : 'Salvar ocorrência'}
          </button>
        </form>
      </section>
      <section className="min-w-0">
        <h2 className="text-lg font-bold">{filter === 'all' ? 'Histórico disciplinar' : views[filter]}</h2>
        <form className="my-4 flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const next = search.trim();
          if (next === username && page === 1) return;
          setError('');
          setLoading(true);
          setPage(1);
          setUsername(next);
        }}>
          <label className="nook-field min-w-0 flex-1">Buscar por @username
            <input className="nook-input" value={search} onChange={event => setSearch(event.target.value)} placeholder="@username" maxLength={31} />
          </label>
          <button className="discovery-secondary">Buscar</button>
          {username && <button type="button" className="discovery-secondary" onClick={() => { setLoading(true); setUsername(''); setSearch(''); setPage(1); setError(''); }}>Limpar</button>}
        </form>
        {username && !loading && data?.target && <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="nook-muted">@{data.target.username}{data.target.display_name ? ' · '+data.target.display_name : ''}</p>
          <button type="button" className="discovery-secondary" onClick={() => setTargetUsername('@'+data.target!.username)}>Usar no registro</button>
        </div>}
        {loading ? <p role="status" className="nook-muted">Carregando ocorrências…</p> : data && !data.cases.length
          ? <p className="nook-card nook-muted">{username && !data.target ? 'Conta não localizada para este registro.' : 'Nenhuma ocorrência nesta seleção.'}</p>
          : <div className="space-y-3">{data?.cases.map(item => <CaseCard
            key={item.id} item={item} maxLevel={maxLevel} busy={busy} canReview={Boolean(data.state.canReview)}
            onDecision={(id, action, fields) => void decide(id, action, fields)} />)}</div>}
        {!loading && (page > 1 || data?.hasMore) && <nav aria-label="Paginação do histórico" className="mt-4 flex items-center gap-3">
          <button type="button" className="discovery-secondary" disabled={page===1} onClick={() => { setLoading(true); setError(''); setPage(page-1); }}>Anterior</button>
          <span className="nook-muted">Página {page}</span>
          <button type="button" className="discovery-secondary" disabled={!data?.hasMore} onClick={() => { setLoading(true); setError(''); setPage(page+1); }}>Próxima</button>
        </nav>}
      </section>
    </div>
  </>;
}
