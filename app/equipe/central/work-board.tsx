'use client';

import Link from 'next/link';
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
const panel = 'rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-5';

const tasks: Record<string, { name: string; hint: string }> = {
  comunidade: { name: 'Atividade de comunidade', hint: 'Descreva a ação de acolhimento ou participação.' },
  'equipe-editorial': { name: 'Demanda editorial', hint: 'Registre o apoio solicitado e os próximos passos.' },
  eventos: { name: 'Tarefa de evento', hint: 'Registre o evento e o que precisa ser preparado.' },
  design: { name: 'Briefing de design', hint: 'Informe a peça, as dimensões e o prazo.' },
  'clube-de-leitura': { name: 'Atividade do clube', hint: 'Informe a leitura, a data e a atividade proposta.' },
  'coordenador-de-redes-sociais': { name: 'Pauta para redes sociais', hint: 'Informe o canal, a data e o conteúdo proposto.' },
};

export default function WorkBoard({
  department, items, selected, page, hasNext, actor, admin, journal, review, publish, article, appointmentId, unavailableAppointment, statusFilter, mine,
}: {
  department: TeamDepartment; items: WorkListItem[]; selected?: WorkItem; page: number; hasNext: boolean; actor: string;
  admin: boolean; journal: boolean; review: boolean; publish: boolean;
  article?: RecruitmentArticle; appointmentId?: string; unavailableAppointment: boolean;
  statusFilter?: WorkStatus; mine: boolean;
}) {
  const href = `?area=${encodeURIComponent(department.slug)}`;
  const filteredHref = href + (statusFilter ? `&status=${statusFilter}` : '') + (mine ? '&escopo=minhas' : '');
  const listHref = page > 1 ? `${filteredHref}&page=${page}` : filteredHref;
  const states: WorkStatus[] = journal ? ['draft', 'review', 'approved', 'published'] : ['todo', 'doing', 'done'];
  function changeFilters(key: 'status' | 'escopo', value: string) {
    const query = new URLSearchParams(filteredHref.slice(1));
    if (value) query.set(key, value);
    else query.delete(key);
    return '?' + query.toString();
  }
  const task = tasks[department.slug] ?? { name: 'Tarefa', hint: 'Descreva a atividade e os próximos passos.' };
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <aside className={panel}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{journal ? 'Matérias' : department.name}</h2>
          <Link href={filteredHref} className={button}>{journal ? 'Nova matéria' : 'Criar tarefa'}</Link>
        </div>
        <nav aria-label="Filtrar por estado" className="mb-4 flex flex-wrap gap-1.5">
          <Link className="nook-choice" href={changeFilters('status', '')} aria-current={!statusFilter ? 'page' : undefined}>Tudo</Link>
          {states.map(status => <Link key={status} className="nook-choice" href={changeFilters('status', status)}
            aria-current={statusFilter === status ? 'page' : undefined}>{labels[status]}</Link>)}
        </nav>
        <Link href={changeFilters('escopo', mine ? '' : 'minhas')} aria-current={mine ? 'page' : undefined}
          className="mb-4 inline-flex min-h-10 items-center text-sm font-semibold text-ui-accent underline">
          {mine ? 'Ver itens de toda a equipe' : 'Ver somente os meus'}
        </Link>
        {items.length ? (
          <ul className="space-y-2">
            {items.map(item => (
              <li key={item.id}>
                <Link href={`${listHref}&item=${item.id}#editor-de-trabalho`} prefetch={false}
                  aria-current={selected?.id === item.id ? 'page' : undefined}
                  className={`block break-words rounded-xl px-3 py-2 hover:bg-ui-accent/10 ${selected?.id === item.id ? 'bg-ui-accent/15' : ''}`}>
                  <span className="block font-semibold">{item.title}</span>
                  <span className="mt-1 inline-flex rounded-full bg-ui-accent/10 px-2 py-0.5 text-xs font-semibold text-ui-accent">{labels[item.status]}</span>
                  <span className="mt-1 block text-xs text-[var(--ui-muted)]">
                    {item.author_name ? `${item.author_name} · ` : ''}
                    <time dateTime={item.updated_at}>{new Date(item.updated_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-[var(--ui-muted)]">{statusFilter || mine ? 'Nenhum item corresponde aos filtros.' : journal ? 'Ainda não há matérias.' : 'Ainda não há tarefas.'}</p>}
        {(page > 1 || hasNext) && (
          <nav aria-label="Páginas de trabalho" className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-ui-accent">
            {page > 1 && <Link href={`${filteredHref}&page=${page - 1}`}>Anterior</Link>}
            {hasNext && <Link href={`${filteredHref}&page=${page + 1}`}>Próxima</Link>}
          </nav>
        )}
      </aside>
      <WorkEditor key={selected ? `${selected.id}:${selected.revision}` : article?.title ?? 'new'} item={selected} href={href}
        department={department.slug} actor={actor} admin={admin} journal={journal} review={review}
        publish={publish} task={task} article={article} appointmentId={appointmentId} unavailableAppointment={unavailableAppointment} />
    </div>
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
      if (window.location.search === destination) router.refresh();
      else router.push(`${destination}#editor-de-trabalho`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar.');
      setBusy(false);
    }
  }

  return (
    <form id="editor-de-trabalho" onSubmit={save} className={`${panel} space-y-4`}>
      <div>
        <h2 className="text-xl font-bold">{item ? labels[item.status] : journal ? 'Nova matéria' : task.name}</h2>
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
