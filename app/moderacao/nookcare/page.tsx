import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { staffAccess } from '@/lib/nookcare/moderation';
import NookCareWorkspace from './workspace';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const hash = await getSessionTokenHash();
  if (!hash) redirect('/login?next=/moderacao/nookcare');
  const db = getD1PreviewDatabase('auth');
  if (!db || !await staffAccess(db,hash)) redirect('/moderacao');
  return <main className="nook-page">
    <Link href="/moderacao" className="discovery-secondary">Central de moderação</Link>
    <h1 className="my-4">NookCare</h1>
    <NookCareWorkspace />
  </main>;
}
