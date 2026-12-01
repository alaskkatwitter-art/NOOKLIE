import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Briefcase, ShieldCheck, Users } from 'lucide-react';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { departmentGuides, roleGroup, roleGroups, type RoleGroup } from '@/lib/team/roles';

export const metadata: Metadata = {
  title: 'Guia de cargos | Vagas do Nooklie',
  description: 'Conheça as responsabilidades dos cargos de suporte e sociais do Nooklie.',
};
export const dynamic = 'force-dynamic';

type Role = { id: string; department: string; slug: string; name: string; description: string };

async function loadRoles(): Promise<Role[]> {
  const db = getD1PreviewDatabase('auth');
  if (!db) return [];
  const rows = await db.prepare(`SELECT r.id,d.name AS department,d.slug,r.name,r.description
    FROM team_roles r JOIN departments d ON d.id=r.department_id
    WHERE r.status='active' AND d.status='active'
    ORDER BY d.sort_order,d.name,r.name`).all<Role>();
  if (!rows.success) throw new Error('Não foi possível carregar o guia de cargos.');
  return rows.results;
}

export default async function RoleGuidePage() {
  const roles = await loadRoles();
  return <main className="mx-auto max-w-5xl px-4 py-7 text-[var(--ui-text)] sm:px-7 sm:py-12">
    <header className="rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
      <Link href="/oportunidades" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-ui-accent"><ArrowLeft size={17} aria-hidden /> Vagas</Link>
      <Briefcase className="mb-3 mt-3 text-ui-accent" size={30} aria-hidden />
      <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Guia de cargos</h1>
      <p className="mt-4 max-w-2xl leading-7 text-[var(--ui-muted)]">Conheça o trabalho de cada cargo da equipe e identifique os símbolos no feed. Confira as inscrições disponíveis em Vagas.</p>
    </header>
    {(Object.keys(roleGroups) as RoleGroup[]).map(group => {
      const { label, color } = roleGroups[group];
      const Icon = group === 'support' ? ShieldCheck : Users;
      const entries = roles.filter(role => roleGroup(role.slug, role.name) === group);
      return <section key={group} aria-labelledby={group} className="mt-7 overflow-hidden rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)]">
        <h2 id={group} className="flex items-center gap-3 px-4 py-5 text-xl font-bold sm:px-6">
          <Icon className={color} size={22} aria-hidden /> {label}
        </h2>
        {entries.length ? <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead><tr className="border-y border-[var(--ui-border)]">
            <th scope="col" className="w-[40%] px-4 py-3 sm:px-6">Cargo</th>
            <th scope="col" className="px-4 py-3 sm:px-6">O que a pessoa faz</th>
          </tr></thead>
          <tbody>{entries.map(role => <tr key={role.id} className="border-b border-[var(--ui-border)] last:border-b-0">
            <th scope="row" className="break-words px-4 py-4 align-top sm:px-6">
              {role.name}<span className="mt-1 block font-normal text-[var(--ui-muted)]">{role.department}</span>
            </th>
            <td className="whitespace-pre-line break-words px-4 py-4 leading-6 text-[var(--ui-muted)] sm:px-6">
              {role.description.trim() || departmentGuides[role.slug] || 'Apoia as atividades do departamento indicadas na descrição da vaga.'}
            </td>
          </tr>)}</tbody>
        </table> : <p className="border-t border-[var(--ui-border)] px-4 py-4 text-sm text-[var(--ui-muted)] sm:px-6">Ainda não há cargos cadastrados nesta área.</p>}
      </section>;
    })}
  </main>;
}
