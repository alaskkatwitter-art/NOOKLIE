import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getReprimandAccess } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import ReprimandWorkspace from './workspace';
import TriagePanel from './triage';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const hash = await getSessionTokenHash();
  if (!hash) redirect('/login');
  const db = getD1PreviewDatabase('auth');
  const access = db ? await getReprimandAccess(db, hash) : null;
  if (!access?.max_level) redirect('/inicio');

  const triage = await db?.prepare('SELECT 1 FROM d1_community_triage_staff WHERE token_hash=?').bind(hash).first();
  return <main className="nook-page">
    {access.max_level === 5 && <Link href="/moderacao" className="inline-flex items-center gap-2 text-sm text-ui-accent">
      <ArrowLeft size={16} aria-hidden="true" /> Central de moderação
    </Link>}
    <Link href="/moderacao/nookcare" className="discovery-secondary ml-3">NookCare</Link>
    <h1 className="mt-3 flex items-center gap-3"><ShieldCheck size={28} aria-hidden="true" /> Central de Repreensões</h1>
    <p className="nook-muted mt-2 mb-6">{access.max_level === 3
      ? 'Você pode aplicar os níveis 1 a 3 e encaminhar ocorrências graves aos moderadores.'
      : 'Registre medidas, acompanhe ocorrências e consulte o histórico disciplinar.'}</p>
    {Boolean(triage) && <TriagePanel />}
    <ReprimandWorkspace maxLevel={access.max_level} />
  </main>;
}
