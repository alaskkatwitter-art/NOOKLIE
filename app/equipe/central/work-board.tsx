'use client';

import Link from 'next/link';
import { Archive, CheckCircle2, ChevronRight, ClipboardList, Clock3, FilePenLine, Inbox, Plus } from 'lucide-react';
import { StaffMetric, StaffStatus } from '@/components/StaffDashboard';
import EditorialEditor from '@/components/EditorialEditor';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { TeamDepartment, WorkItem, WorkListItem, WorkStatus } from '@/lib/database/d1-team-work';

import type { RecruitmentArticle } from '@/lib/team/recruitment-news';

const labels: Record<WorkStatus, string> = {
  draft: 'Rascunho', review: 'Em revisão', approved: 'Aprovada', published: 'Publicada',
  todo: 'A fazer', doing: 'Em andamento', done: 'Concluída',
};

const button = 'min-h-11 rounded-xl border border-ui-accent/40 px-4 py-2 text-sm font-bold text-ui-accent hover:bg-ui-accent/10 disabled:opacity-50';
const field = 'mt-2 w-full rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-2 font-normal';
const panel = 'staff-surface';
const statusIcons = {
  draft: FilePenLine, review: Clock3, approved: CheckCircle2, published: Archive,
  todo: ClipboardList, doing: Clock3, done: CheckCircle2,
};

const tasks: Record<string, { name: string; hint: string }> = {
  comunidade: { name: 'Atividade de comunidade', hint: 'Descreva a ação de acolhimento ou participação.' },
  'equipe-editorial': { name: 'Demanda editorial', hint: 'Registre o apoio solicitado e os próximos passos.' },
  eventos: { name: 'Tarefa de evento', hint: 'Registre o evento e o que precisa ser preparado.' },
  design: { name: 'Briefing de design', hint: 'Informe a peça, as dimensões e o prazo.' },
  'clube-de-leitura': { name: 'Atividade do clube', hint: 'Informe a leitura, a data e a atividade proposta.' },
  'coordenador-de-redes-sociais': { name: 'Pauta para redes sociais', hint: 'Informe o canal, a data e o conteúdo proposto.' },
};

export default function WorkBoard({
  department, items, selected, page, hasNext, actor, admin, journal, review, publish, article, appointmentId, unavailableAppointment, statusFilter, mine, counts, query, creating, missingItem,
}: {
  department: TeamDepartment; items: WorkListItem[]; selected?: WorkItem; page: number; hasNext: boolean; actor: string;
  admin: boolean; journal: boolean; review: boolean; publish: boolean;
  article?: RecruitmentArticle; appointmentId?: string; unavailableAppointment: boolean;
  statusFilter?: WorkStatus; mine: boolean; counts: Partial<Record<WorkStatus, number>>;
  query: string; creating: boolean; missingItem: boolean;
}) {
  const href = `?area=${encodeURIComponent(department.slug)}`;
  const filteredHref = href + (statusFilter ? `&status=${statusFilter}` : '') + (mine ? '&escopo=minhas' : '') + (query ? `&q=${encodeURIComponent(query)}` : '');
  const listHref = page > 1 ? `${filteredHref}&page=${page}` : filteredHref;
  const states: WorkStatus[] = journal ? ['draft', 'review', 'approved', 'published'] : ['todo', 'doing', 'done'];
  function changeFilters(key: 'status' | 'escopo' | 'q', value: string) {
    const query = new URLSearchParams(filteredHref.slice(1));
    if (value) query.set(key, value);
    else query.delete(key);
    return '?' + query.toString();
  }
  const task = tasks[department.slug] ?? { name: 'Tarefa', hint: 'Descreva a atividade e os próximos passos.' };
  const showEditor = selected || creating || article || unavailableAppointment;
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{department.name}</h2>
        <Link href={`${listHref}&novo=1#editor-de-trabalho`} className="staff-link">
          <Plus size={17} aria-hidden="true" /> {journal ? 'Nova matéria' : 'Criar tarefa'}
        </Link>
      </header>
      <div className="staff-metrics" role="group" aria-label={journal ? 'Etapas das matérias' : 'Etapas das tarefas'}>
        <Link href={changeFilters('status', '')} aria-current={!statusFilter ? 'page' : undefined}>
          <StaffMetric label="Todas" icon={Inbox} value={states.reduce((total, state) => total + (counts[state] ?? 0), 0)} />
        </Link>
        {states.map(status => <Link key={status} href={changeFilters('status', status)} aria-current={statusFilter === status ? 'page' : undefined}>
          <StaffMetric label={labels[status]} icon={statusIcons[status]} value={counts[status] ?? 0} />
        </Link>)}
      </div>
      <div className={showEditor ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]" : "grid gap-4"}>
        <div className={panel}>
          <nav className="mb-3 flex flex-wrap gap-2" aria-label="Escopo dos itens">
            <Link className="nook-choice" href={changeFilters('escopo', '')} aria-current={!mine ? 'page' : undefined}>Toda a equipe</Link>
            <Link className="nook-choice" href={changeFilters('escopo', 'minhas')} aria-current={mine ? 'page' : undefined}>Meus itens</Link>
          </nav>
          <form className="staff-controls mb-4" action="/equipe/central">
            <input type="hidden" name="area" value={department.slug} />
            {mine && <input type="hidden" name="escopo" value="minhas" />}
            {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
            <label className="staff-control">Buscar por título
              <input key={query} type="search" name="q" defaultValue={query} maxLength={160} />
            </label>
            <button type="submit" className="staff-link">Buscar</button>
            {query && <Link className="staff-link" href={changeFilters('q', '')}>Limpar</Link>}
          </form>
          {missingItem && <p role="status" className="mb-3 text-sm text-[var(--ui-muted)]">O item solicitado não está disponível neste departamento.</p>}
          {items.length ? (
            <ul className="divide-y divide-[var(--ui-border)]">
              {items.map(item => (
                <li key={item.id}>
                  <Link href={`${listHref}&item=${item.id}#editor-de-trabalho`} prefetch={false}
                    aria-current={selected?.id === item.id ? 'page' : undefined}
                    className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-ui-accent/10 aria-current:bg-ui-accent/15">
                    <span className="min-w-0 flex-1 break-words">
                      <span className="block font-semibold">{item.title}</span>
                      <span className="mt-1 block text-xs text-[var(--ui-muted)]">
                        {item.author_name ? `${item.author_name} · ` : ''}
                        <time dateTime={item.updated_at}>{new Date(item.updated_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</time>
                      </span>
                    </span>
                    <StaffStatus state={item.status}>{labels[item.status]}</StaffStatus>
                    <ChevronRight size={16} className="shrink-0 text-ui-accent" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-[var(--ui-muted)]">{statusFilter || mine || query ? 'Nenhum item corresponde aos filtros.' : journal ? 'Ainda não há matérias.' : 'Ainda não há tarefas.'}</p>}
          {(page > 1 || hasNext) && (
            <nav aria-label="Páginas de trabalho" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              {page > 1 && <Link className="staff-link" href={`${filteredHref}&page=${page - 1}`}>Anterior</Link>}
              <span>Página {page}</span>
              {hasNext && <Link className="staff-link" href={`${filteredHref}&page=${page + 1}`}>Próxima</Link>}
            </nav>
          )}
        </div>
        {showEditor && <WorkEditor key={selected ? `${selected.id}:${selected.revision}` : article?.title ?? 'new'} item={selected} href={listHref}
          department={department.slug} actor={actor} admin={admin} journal={journal} review={review}
          publish={publish} task={task} article={article} appointmentId={appointmentId} unavailableAppointment={unavailableAppointment} />}
      </div>
    </section>
  );
}

function WorkEditor({ item, href, department, actor, admin, journal, review, publish, task, article, appointmentId, unavailableAppointment }: {
  item?: WorkItem; href: string; department: string; actor: string; admin: boolean; journal: boolean;
  article?: RecruitmentArticle; appointmentId?: string; unavailableAppointment: boolean;
  review: boolean; publish: boolean; task: { name: string; hint: string };
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState(item?.body ?? article?.body ?? '');
  const editingDraft = item?.status === 'draft' && (item.author_id === actor || admin);
  const reviewing = item?.status === 'review' && review;
  const publishing = item?.status === 'approved' && publish;
  const editable = !item || !journal || editingDraft || reviewing || (item.status === 'published' && publish);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const action = submitter?.getAttribute('value') ?? (item ? 'save' : 'create');
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/team/work', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          department, action, id: item?.id, revision: item?.revision, appointmentId,
          title: data.get('title'), summary: data.get('summary'), body, designCredit: data.get('designCredit'),
          status: data.get('status'), note: data.get('note'),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível salvar.');
      const destination = `${href}&item=${encodeURIComponent(result.id)}`;
      if (item?.id === result.id) router.refresh();
      else router.push(`${destination}#editor-de-trabalho`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar.');
      setBusy(false);
    }
  }

  return (
    <form id="editor-de-trabalho" onSubmit={save} className={`${panel} scroll-mt-24 space-y-4`}>
      <div>
        <h2 className="break-words text-xl font-bold">{item?.title ?? (journal ? 'Nova matéria' : task.name)}</h2>
        {item && <div className="mt-2"><StaffStatus state={item.status}>{labels[item.status]}</StaffStatus></div>}
        {!journal && !item && <p className="mt-1 text-sm text-[var(--ui-muted)]">{task.hint}</p>}
        {unavailableAppointment && <p role="status" className="mt-2 text-sm text-[var(--ui-muted)]">O anúncio desta nomeação está indisponível.</p>}
        {item?.status === 'published' && <Link href={`/noticias/materia/${item.id}`} className="text-sm font-semibold text-ui-accent hover:underline">Ver no Jornal</Link>}
      </div>
      {item?.review_note && (
        <div className="rounded-xl bg-ui-accent/10 p-3 text-sm"><strong>Último pedido de ajustes</strong>
          <p className="mt-1 whitespace-pre-wrap">{item.review_note}</p>
        </div>
      )}
      <label className="block text-sm font-semibold">Título
        <input className={field} name="title" defaultValue={item?.title ?? article?.title} readOnly={!editable} maxLength={160} required />
      </label>
      {journal && <label className="block text-sm font-semibold">Resumo
        <textarea className={field} name="summary" defaultValue={item?.summary ?? article?.summary} readOnly={!editable} maxLength={350} rows={2} />
      </label>}
      {journal && <label className="block text-sm font-semibold">Crédito da arte
        <input className={field} name="designCredit" defaultValue={item?.design_credit ?? ''} readOnly={!editable}
          maxLength={120} placeholder="Nome ou @ do designer" />
      </label>}
      <EditorialEditor label={journal ? 'Texto da matéria' : 'Descrição'} value={body}
        onChange={setBody} readOnly={!editable || busy} />
      {!journal && item && <label className="block text-sm font-semibold">Etapa
        <select className={field} name="status" defaultValue={item.status}>
          {(['todo', 'doing', 'done'] as const).map(status => <option key={status} value={status}>{labels[status]}</option>)}
        </select>
      </label>}
      {reviewing && <label className="block text-sm font-semibold">Orientações para ajustes
        <textarea className={field} name="note" maxLength={2000} rows={3} />
      </label>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <fieldset disabled={busy} className="flex flex-wrap gap-2">
        {editable && <button className={button} value={item ? 'save' : 'create'}>{busy ? 'Salvando…' : journal && (!item || editingDraft) ? 'Salvar rascunho' : 'Salvar'}</button>}
        {editingDraft && <button className={button} value="submit">Enviar para revisão</button>}
        {reviewing && <><button className={button} value="return">Pedir ajustes</button><button className={button} value="approve">Aprovar matéria</button></>}
        {publishing && <button className={button} value="publish">Publicar no Jornal</button>}
      </fieldset>
    </form>
  );
}
