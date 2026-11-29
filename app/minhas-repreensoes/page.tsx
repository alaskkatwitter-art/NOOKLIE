import { redirect } from 'next/navigation';
import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { d1Reprimands } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import ReprimandHistory from './reprimand-history';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await getAuthenticatedUserContext();
  if (!user) redirect('/login?repreensoes=1');
  const db = getD1PreviewDatabase('auth');
  const cases = db ? await d1Reprimands(db).personalHistory(user.userId) : [];
  return <main className="nook-page">
    <h1>Minhas repreensões</h1>
    <p className="nook-muted mt-2 mb-6">Consulte as medidas comunicadas à sua conta e acompanhe seus recursos.</p>
    {!cases.length ? <p className="nook-card nook-muted">Sua conta não tem repreensões registradas.</p> : <ReprimandHistory cases={cases} />}
  </main>;
}
