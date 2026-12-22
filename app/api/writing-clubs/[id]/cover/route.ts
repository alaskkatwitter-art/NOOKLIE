import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { boundedFormData } from '@/lib/security/bounded-form-data';
import { imageMatchesType } from '@/lib/security/uploads';

type Route = { params: Promise<{ id: string }> };
const limit = 3 * 1024 * 1024;
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (error: string, status: number) => Response.json({ error }, { status, headers });
const formats = ['image/jpeg','image/png','image/webp'];

export async function GET(_: Request, { params }: Route) {
  const { id } = await params;
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash || !uuid.test(id)) return reply('Capa indisponível.',404);
  const club = await db.prepare(`SELECT c.cover_key FROM writing_clubs c JOIN d1_social_actors a ON a.token_hash=?1
    WHERE c.id=?2 AND (EXISTS(SELECT 1 FROM writing_club_members m WHERE m.club_id=c.id AND m.profile_id=a.profile_id)
      OR (c.discoverable=1 AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
        (b.blocker_id=a.profile_id AND b.blocked_id=c.owner_id) OR (b.blocked_id=a.profile_id AND b.blocker_id=c.owner_id))))`)
    .bind(hash,id).first<{ cover_key: string | null }>();
  const cover = club?.cover_key ? await getMediaBucket()?.get('writing-club-covers/' + club.cover_key) : null;
  const format = cover?.httpMetadata?.contentType;
  if (!cover || !format || !formats.includes(format)) return reply('Capa indisponível.',404);
  return new Response(cover.body, { headers: { ...headers, 'Content-Type': format } });
}

export async function PUT(request: Request, { params }: Route) {
  const { id } = await params;
  if (!sameOrigin(request) || !uuid.test(id)) return reply('Clube inválido.',400);
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  const bucket = getMediaBucket();
  if (!db || !hash || !bucket) return reply('Não foi possível acessar o armazenamento.',503);
  const club = await db.prepare(`SELECT c.cover_key FROM writing_clubs c JOIN d1_social_actors a ON a.profile_id=c.owner_id
    WHERE c.id=?2 AND a.token_hash=?1`).bind(hash,id).first<{cover_key: string | null}>();
  if (!club) return reply('Apenas quem criou o clube pode editar a capa.',403);
  const fields = await boundedFormData(request,limit+32768);
  const file = fields?.get('cover');
  if (!(file instanceof File) || !file.size || file.size > limit || !formats.includes(file.type)) {
    return reply('Escolha uma imagem JPG, PNG ou WebP de até 3 MB.',400);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!imageMatchesType(bytes,file.type)) return reply('O formato da imagem é inválido.',415);

  const key = id + '/' + crypto.randomUUID();
  const prefix = 'writing-club-covers/';
  if (!await bucket.put(prefix+key,bytes,{ onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:file.type} })) {
    return reply('Não foi possível guardar a capa.',503);
  }
  let updated;
  try {
    updated = await db.prepare(`UPDATE writing_clubs SET cover_key=?3 WHERE id=?2 AND cover_key IS ?4
      AND owner_id=(SELECT profile_id FROM d1_social_actors WHERE token_hash=?1) RETURNING id`)
      .bind(hash,id,key,club.cover_key).first();
  } catch {
    const saved = await db.prepare('SELECT 1 FROM writing_clubs WHERE id=? AND cover_key=?').bind(id,key).first().catch(() => undefined);
    if (saved === null) await bucket.delete([prefix+key]).catch(() => {});
    return reply('Não foi possível confirmar a nova capa.',503);
  }
  if (!updated) {
    await bucket.delete([prefix+key]).catch(() => {});
    return reply('A capa mudou enquanto você editava. Abra o clube e tente novamente.',409);
  }
  if (club.cover_key) await bucket.delete([prefix+club.cover_key]).catch(() => {});
  return Response.json({ updated:true },{ headers });
}
