import { rateLimitKey } from '@/lib/security/rate-key';
import { sameOrigin } from '@/lib/chat/server';
import { d1FollowActor } from '@/lib/database/d1-follow-http';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { careHeaders } from '@/lib/nookcare/server';

export async function POST(request: Request) {
  const reply = (status: number) => new Response(null, { status, headers: careHeaders });
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') return reply(403);
  if (process.env.NOOKLIE_NOOKCARE !== '1') return reply(204);
  try {
    const db = getD1PreviewDatabase('auth');
    const actor = db && await d1FollowActor(db);
    if (!db || !actor) return reply(401);
    if (!await d1Auth(db).consumeRateLimit(rateLimitKey('nookcare-review',actor.id),40,3600)) return reply(429);
    await db.prepare(`INSERT INTO nookcare_metrics(day,event,total)
      SELECT date('now'),'revised',1 FROM nookcare_settings WHERE id=1 AND enabled=1
      ON CONFLICT(day,event) DO UPDATE SET total=total+1`).run();
    return reply(204);
  } catch {
    return reply(503);
  }
}
