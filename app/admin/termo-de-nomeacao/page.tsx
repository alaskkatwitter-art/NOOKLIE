import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getStaffContext } from '@/lib/admin/authorization';
import { canSeeAllRecruitment } from '@/lib/database/d1-recruitment';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { agreementTitle, agreementVersion, agreementClauses } from '@/lib/team/agreement';
import AgreementPreview from '@/app/oportunidades/AgreementPreview';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Exemplo do acordo de nomeação' };

export default async function AppointmentSample() {
  const staff = await getStaffContext();
  if (!staff) redirect('/login?next=/admin/termo-de-nomeacao');
  const db = getD1PreviewDatabase('auth');
  if (!db || !await canSeeAllRecruitment(db, staff.sessionTokenHash)) notFound();

  return <main className="mx-auto max-w-4xl space-y-4 p-4 pb-28 sm:p-8">
    <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">Voltar às vagas</Link>
    <h1 className="text-2xl font-bold">Exemplo do acordo de nomeação</h1>
    <p className="text-sm text-[var(--ui-muted)]">Cargo e atribuições ilustrativos. O restante do documento reproduz o termo apresentado a quem recebe uma nomeação.</p>
    <AgreementPreview example document={{
      title: agreementTitle,
      version: agreementVersion,
      role: 'Editor Legislativo',
      department: 'Equipe Legislativa',
      duties: 'Redigir propostas de regras e revisar a linguagem das políticas do Nooklie. Registrar as mudanças propostas e encaminhá-las à administração para aprovação.',
      clauses: agreementClauses,
    }} />
  </main>;
}
