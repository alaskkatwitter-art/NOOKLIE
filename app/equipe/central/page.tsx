import { ArrowUpRight, BriefcaseBusiness, CalendarDays, ClipboardList, Folder, Newspaper, Settings2, ShieldCheck } from 'lucide-react';
import { StaffHeader } from '@/components/StaffDashboard';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { countWorkByStatus, journalSlug, listWork, readWork, teamWorkspace, workPageSize, workPermissions, workStatuses, type WorkStatus } from '@/lib/database/d1-team-work';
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
  searchParams: Promise<{ area?: string; item?: string; page?: string; modelo?: string; nomeacao?: string; status?: string; escopo?: string; q?: string; novo?: string }>;
}) {
  const workspace = await teamWorkspace();
  if (!workspace) redirect('/equipe');
  const { area, item, page: pageParam, modelo, nomeacao, status, escopo, q, novo } = await searchParams;
  const page = pageParam && /^[1-9][0-9]{0,5}$/.test(pageParam) ? Number(pageParam) : 1;
  const owner = isWorkspaceOwner(workspace.staff);
  const managing = workspace.staff.isPlatformAdmin && area === 'acessos';
  const department = managing ? undefined : (workspace.departments.find(entry => entry.slug === area) ?? workspace.departments[0]);
  const moderation = department?.slug === 'moderacao';
  const statusFilter = workStatuses.find(value => value === status) as WorkStatus | undefined;
  const mine = escopo === 'minhas';
  const query = typeof q === 'string' ? q.trim().slice(0, 160) : '';
  const author = mine ? workspace.staff.userId : null;
  const [rows, selected, permissions, counts] = department && !moderation
    ? await Promise.all([
        listWork(workspace.db, department.id, page, statusFilter ?? null, author, query),
        typeof item === 'string' ? readWork(workspace.db, department.id, item) : null,
        workPermissions(workspace.db, workspace.staff.sessionTokenHash, department),
        countWorkByStatus(workspace.db, department.id, author, query),
      ])
    : [null, null, { review: false, publish: false }, null];
  if ((rows && !rows.success) || (counts && !counts.success)) throw new Error('Unable to load team work');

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
    <main className="staff-dashboard">
      <StaffHeader title="Central da Equipe" description="Acompanhe o trabalho dos seus departamentos." icon={BriefcaseBusiness}>
        <Link href="/equipe" className="staff-link">Diretório da equipe <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </StaffHeader>
      <div className="staff-layout">
        <nav aria-label="Áreas da Central da Equipe" className="staff-nav">
          {workspace.departments.length > 0 && <div className="staff-nav-group">
            <p className="staff-nav-label">Departamentos</p>
            {workspace.departments.map(entry => {
              const Icon = entry.slug === 'moderacao' ? ShieldCheck : entry.slug === journalSlug ? Newspaper : Folder;
              return <Link key={entry.id} prefetch={false} href={`?area=${encodeURIComponent(entry.slug)}`}
                aria-current={entry.id === department?.id ? 'page' : undefined}>
                <Icon size={17} aria-hidden="true" />{entry.name}
              </Link>;
            })}
          </div>}
          <div className="staff-nav-group">
            <p className="staff-nav-label">Ferramentas</p>
            <Link href="/equipe/documentos"><ClipboardList size={17} aria-hidden="true" /> Regras, termos e guias</Link>
            {(owner || workspace.departments.some(entry => entry.slug === 'eventos' || entry.slug === 'comunidade')) &&
              <Link href="/desafios"><CalendarDays size={17} aria-hidden="true" /> Desafios de escrita</Link>}
            {workspace.staff.isPlatformAdmin && <Link href="?area=acessos" aria-current={managing ? 'page' : undefined}>
              <Settings2 size={17} aria-hidden="true" /> Gerenciar acessos
            </Link>}
          </div>
        </nav>
        <div className="min-w-0">
      {managing ? <AccessPanel initialMembers={await workspaceMembers(workspace.db)} /> : moderation ? (
        <section className="staff-surface">
          <h2 className="text-xl font-bold">Moderação</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Denúncias, ocorrências e repreensões da comunidade.</p>
          <Link href="/moderacao" className="staff-link">Abrir Central de Moderação <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </section>
      ) : department ? (
        <WorkBoard key={department.id} department={department} items={rows?.results.slice(0, workPageSize) ?? []}
          selected={selected ?? undefined} page={page} hasNext={(rows?.results.length ?? 0) > workPageSize} actor={workspace.staff.userId} admin={workspace.staff.isPlatformAdmin}
          counts={Object.fromEntries(counts?.results.map(row => [row.status, row.total]) ?? [])}
          query={query} creating={novo === '1'} missingItem={Boolean(typeof item === 'string' && !selected)} statusFilter={statusFilter} mine={mine} review={permissions.review} publish={permissions.publish} journal={journal} article={article} appointmentId={appointment ? nomeacao : undefined} unavailableAppointment={Boolean(owner && journal && nomeacao && !appointment)} />
      ) : <p>Nenhum departamento ativo.</p>}
        </div>
      </div>
    </main>
  );
}
