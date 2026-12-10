import { BriefcaseBusiness, ClipboardList, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { journalSlug, listWork, readWork, teamWorkspace, workPageSize, workPermissions, workStatuses, type WorkStatus } from '@/lib/database/d1-team-work';
import { isWorkspaceOwner, workspaceMembers } from '@/lib/database/d1-team-access';
import { uuid } from '@/lib/discovery/server';
import { publicAppointmentForArticle } from '@/lib/database/d1-application-agreements';
import { appointmentArticle, roleGuideArticle } from '@/lib/team/recruitment-news';
import AccessPanel from './access-panel';
import WorkBoard from './work-board';

export const dynamic = 'force-dynamic';

export default async function TeamWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string; item?: string; page?: string; modelo?: string; nomeacao?: string; status?: string; escopo?: string }>;
}) {
  const workspace = await teamWorkspace();
  if (!workspace) redirect('/equipe');
  const { area, item, page: pageParam, modelo, nomeacao, status, escopo } = await searchParams;
  const page = pageParam && /^[1-9][0-9]{0,5}$/.test(pageParam) ? Number(pageParam) : 1;
  const owner = isWorkspaceOwner(workspace.staff);
  const managing = owner && area === 'acessos';
  const department = managing ? undefined : (workspace.departments.find(entry => entry.slug === area) ?? workspace.departments[0]);
  const moderation = department?.slug === 'moderacao';
  const statusFilter = workStatuses.find(value => value === status) as WorkStatus | undefined;
  const mine = escopo === 'minhas';
  const [rows, selected, permissions] = department && !moderation
    ? await Promise.all([
        listWork(workspace.db, department.id, page, statusFilter ?? null, mine ? workspace.staff.userId : null),
        typeof item === 'string' ? readWork(workspace.db, department.id, item) : null,
        workPermissions(workspace.db, workspace.staff.sessionTokenHash, department),
      ])
    : [null, null, { review: false, publish: false }];
  if (rows && !rows.success) throw new Error('Unable to load team work');

  const journal = department?.slug === journalSlug;
  const appointment = owner && journal && !item && typeof nomeacao === 'string' && uuid.test(nomeacao)
    ? await publicAppointmentForArticle(workspace.db, nomeacao.toLowerCase()) : null;
  if (appointment && typeof nomeacao === 'string') {
    const draft = await workspace.db.prepare('SELECT id FROM team_work_items WHERE announcement_application_id=?')
      .bind(nomeacao.toLowerCase()).first<{ id: string }>();
    if (draft) redirect(`/equipe/central?area=${journalSlug}&item=${draft.id}#editor-de-trabalho`);
  }
  const article = appointment ? appointmentArticle(appointment.username, appointment.role, appointment.department)
    : journal && !item && modelo === 'cargos' ? roleGuideArticle : undefined;

  return (
    <main data-renaissance-screen="team" className="mx-auto min-h-screen max-w-6xl px-4 py-8 text-[var(--ui-text)] sm:px-8">
      <header className="mb-7 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-5 sm:p-7">
        <Link href="/equipe" className="text-sm font-semibold text-ui-accent hover:underline">Equipe do Nooklie</Link>
        <h1 className="mt-2 flex items-center gap-3 text-3xl font-black sm:text-4xl"><BriefcaseBusiness className="text-ui-accent" aria-hidden="true" /> Central da Equipe</h1>
        {department && <p className="mt-2 text-sm text-[var(--ui-muted)]">{department.name}</p>}
      </header>
      <nav aria-label="Departamentos" className="renaissance-team-areas mb-6 flex flex-wrap gap-2">
        {owner && (
          <Link href="?area=acessos" aria-current={managing ? 'page' : undefined}
            className="rounded-full border border-ui-accent/40 bg-ui-accent/10 px-4 py-2 text-sm font-bold text-ui-accent hover:bg-ui-accent/20">
            <Settings2 size={16} className="mr-1 inline" aria-hidden="true"/> Gerenciar acessos
          </Link>
        )}
        {workspace.departments.map(entry => (
          <Link key={entry.id} prefetch={false} href={`?area=${encodeURIComponent(entry.slug)}`}
            aria-current={entry.id === department?.id ? 'page' : undefined}
            className={`rounded-full border border-[var(--ui-border)] px-4 py-2 text-sm font-semibold hover:border-ui-accent ${entry.id === department?.id ? 'bg-ui-accent/15 text-ui-accent' : 'bg-[var(--ui-surface)]'}`}>
            {entry.name}
          </Link>
        ))}
        {(owner || workspace.departments.some(entry => entry.slug === 'eventos' || entry.slug === 'comunidade')) &&
          <Link href="/desafios" className="rounded-full border border-[var(--ui-border)] px-4 py-2 text-sm font-semibold">Desafios de escrita</Link>}
        <Link href="/equipe/documentos" className="rounded-full border border-[var(--ui-border)] px-4 py-2 text-sm font-semibold"><ClipboardList size={16} className="mr-1 inline" aria-hidden="true"/> Regras, termos e guias</Link>
      </nav>
      {managing ? <AccessPanel initialMembers={await workspaceMembers(workspace.db)} /> : moderation ? (
        <section className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6">
          <h2 className="text-xl font-bold">Moderação</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Denúncias, ocorrências e repreensões da comunidade.</p>
          <Link href="/moderacao" className="font-bold text-ui-accent hover:underline">Abrir Central de Moderação</Link>
        </section>
      ) : department ? (
        <WorkBoard key={department.id} department={department} items={rows?.results.slice(0, workPageSize) ?? []}
          selected={selected ?? undefined} page={page} hasNext={(rows?.results.length ?? 0) > workPageSize} actor={workspace.staff.userId} admin={workspace.staff.isPlatformAdmin}
          statusFilter={statusFilter} mine={mine} review={permissions.review} publish={permissions.publish} journal={journal} article={article} appointmentId={appointment ? nomeacao : undefined} unavailableAppointment={Boolean(owner && journal && nomeacao && !appointment)} />
      ) : <p>Nenhum departamento ativo.</p>}
    </main>
  );
}
