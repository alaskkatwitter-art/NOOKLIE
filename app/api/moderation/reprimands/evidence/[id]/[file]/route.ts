import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Reprimands } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { evidenceKey, evidenceType } from '@/lib/moderation/reprimand-evidence';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const missing = () => new Response(null, { status: 404, headers });
  const { id, file } = await params;
  const key = evidenceKey(id, file);
  if (!key) return missing();
  const hash = await getSessionTokenHash();
  const db = getD1PreviewDatabase('auth');
  if (!hash || !db || !await d1Reprimands(db).evidence(hash, id, file)) return missing();
  const object = await getMediaBucket()?.get(key);
  return object ? new Response(object.body, { headers: {
    ...headers,
    'Content-Type': evidenceType(file),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin',
  } }) : missing();
}
