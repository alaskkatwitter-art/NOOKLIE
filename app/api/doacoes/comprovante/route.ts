import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, sameOrigin } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { rateLimitKey } from '@/lib/security/rate-key';
import { boundedFormData } from '@/lib/security/bounded-form-data';
import { imageMatchesType } from '@/lib/security/uploads';

const maxSize = 5 * 1024 * 1024;

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

async function session() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  const actor = db && hash && await db.prepare('SELECT user_id FROM d1_social_actors WHERE token_hash=?')
    .bind(hash).first<{ user_id: string }>();
  return db && actor ? { db, userId: actor.user_id } : null;
}

export async function GET() {
  try {
    const auth = await session();
    if (!auth) return reply({ error: 'Entre na sua conta para enviar o comprovante.' }, 401);
    const receipt = await auth.db.prepare('SELECT status,created_at FROM donation_receipts WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 1')
      .bind(auth.userId).first();
    const supporter = await auth.db.prepare('SELECT 1 FROM donation_supporters WHERE user_id=?').bind(auth.userId).first();
    return reply({ receipt, supporter: Boolean(supporter) });
  } catch {
    return reply({ error: 'Não foi possível consultar o comprovante.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const auth = await session();
    if (!auth) return reply({ error: 'Entre na sua conta para enviar o comprovante.' }, 401);
    const bucket = getMediaBucket();
    if (!bucket) return reply({ error: 'Envio de comprovantes indisponível.' }, 503);
    if (Number(request.headers.get('content-length')) > maxSize + 16384) {
      return reply({ error: 'O arquivo deve ter no máximo 5 MB.' }, 413);
    }
    if (!await d1Auth(auth.db).consumeRateLimit(rateLimitKey('donation-receipt', auth.userId), 6, 3600)) {
      return reply({ error: 'Muitas tentativas. Tente novamente mais tarde.' }, 429);
    }
    const file = (await boundedFormData(request,maxSize + 16384))?.get('receipt');
    if (!(file instanceof File) || !file.size || file.size > maxSize) {
      return reply({ error: 'Anexe um comprovante de até 5 MB.' }, 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const image = ['image/jpeg','image/png','image/webp'].includes(file.type) && imageMatchesType(bytes,file.type);
    const pdf = file.type === 'application/pdf' && new TextDecoder().decode(bytes.subarray(0,5)) === '%PDF-';
    if (!image && !pdf) return reply({ error: 'Anexe um PDF, JPG, PNG ou WebP válido.' }, 415);

    const id = crypto.randomUUID();
    const storageKey = 'private-donation-receipts/' + id;
    if (!await bucket.put(storageKey,bytes,{ onlyIf:{etagDoesNotMatch:'*'}, httpMetadata:{contentType:file.type} })) {
      throw Error('Receipt storage failed');
    }
    const receipt = await auth.db.prepare(`INSERT INTO donation_receipts(id,user_id,mime_type)
      SELECT ?1,?2,?3 WHERE NOT EXISTS (SELECT 1 FROM donation_supporters WHERE user_id=?2)
      ON CONFLICT DO NOTHING RETURNING status,created_at`).bind(id,auth.userId,file.type).first();
    if (!receipt) {
      await bucket.delete([storageKey]);
      return reply({ error: 'Já existe um comprovante em análise ou um selo nesta conta.' }, 409);
    }
    return reply({ receipt }, 201);
  } catch (error) {
    console.error('Envio de comprovante:', error);
    return reply({ error: 'Não foi possível enviar o comprovante. Tente novamente.' }, 503);
  }
}
