import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, uuid } from '@/lib/chat/server';
import { d1Moderation } from '@/lib/database/d1-moderation';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getMediaBucket } from '@/lib/media/r2-binding';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hash = await getSessionTokenHash();
  const db = getD1PreviewDatabase('auth');
  const unavailable = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!hash || !db || !uuid.test(id)) return unavailable();
  if (!await d1Moderation(db).ticketAttachment(hash, id)) return unavailable();
  const image = await getMediaBucket()?.get('private-support/' + id);
  const mime = image?.httpMetadata?.contentType;
  if (!image || !mime || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return unavailable();
  return new Response(image.body, { headers: {
    ...privateHeaders,
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
  } });
}
