import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Nookroom } from '@/lib/database/d1-nookroom';
import { getD1PreviewDatabase } from '@/lib/database/preview';

export async function nookroomAccess() {
  const hash = await getSessionTokenHash();
  if (!hash) return null;
  const db = getD1PreviewDatabase('auth');
  if (!db) throw Error('NookRoom database is unavailable');
  return d1Nookroom(db, hash);
}
