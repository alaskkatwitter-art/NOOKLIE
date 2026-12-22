import { sameOrigin, uuid } from '@/lib/chat/server';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { imageMatchesType } from '@/lib/security/uploads';

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const maxBytes = 5 * 1024 * 1024;
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
};
type ImageRoute = { params: Promise<{ documentId: string; image?: string[] }> };

async function mayAccess(documentId: string, writing: boolean) {
  const ctx = await nookdocsActor();
  if (!ctx) return false;
  const row = await ctx.db.prepare(`SELECT d.archived,d.owner_id,s.permission FROM nookdocs_documents d
    LEFT JOIN nookdocs_shares s ON s.document_id=d.id AND s.user_id=?1 WHERE d.id=?2`)
    .bind(ctx.actor.user_id, documentId).first<{ archived: number; owner_id: string; permission: string | null }>();
  if (!row || (row.archived && writing)) return false;
  return row.owner_id === ctx.actor.user_id || (!row.archived && (writing ? row.permission === 'edit' : Boolean(row.permission)));
}

export async function GET(_request: Request, { params }: ImageRoute) {
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  try {
    const { documentId, image } = await params;
    if (!uuid.test(documentId) || image?.length !== 1 || !uuid.test(image[0]) || !await mayAccess(documentId, false)) return missing();
    const stored = await getMediaBucket()?.get(`nookdocs/${documentId}/${image[0]}`);
    const type = stored?.httpMetadata?.contentType ?? '';
    if (!stored || !imageTypes.has(type)) return missing();
    return new Response(stored.body, { headers: { ...privateHeaders, 'Content-Type': type } });
  } catch {
    return new Response(null, { status: 503, headers: privateHeaders });
  }
}

export async function POST(request: Request, { params }: ImageRoute) {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const { documentId, image } = await params;
    if (!uuid.test(documentId) || image?.length || !await mayAccess(documentId, true)) {
      return reply({ error: 'Você não pode adicionar imagens a este documento.' }, 403);
    }
    const contentType = request.headers.get('Content-Type') ?? '';
    const multipart = contentType.startsWith('multipart/form-data;');
    const limit = maxBytes + (multipart ? 64 * 1024 : 0);
    if (!multipart && !imageTypes.has(contentType)) return reply({ error: 'Escolha uma imagem JPG, PNG, WebP ou GIF.' }, 415);
    const declaredSize = Number(request.headers.get('Content-Length'));
    if (declaredSize > limit) return reply({ error: 'A imagem pode ter até 5 MB.' }, 413);
    const reader = request.body?.getReader();
    if (!reader) return reply({ error: 'Escolha uma imagem.' }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return reply({ error: 'A imagem pode ter até 5 MB.' }, 413);
      }
      chunks.push(value);
    }
    let bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    let type = contentType;
    if (multipart) {
      const form = await new Response(bytes, {headers:{'Content-Type':contentType}}).formData().catch(() => null);
      const file = form?.get('image');
      if (!file || typeof file === 'string' || !imageTypes.has(file.type)) {
        return reply({ error: 'Escolha uma imagem JPG, PNG, WebP ou GIF.' }, 415);
      }
      if (file.size > maxBytes) return reply({ error: 'A imagem pode ter até 5 MB.' }, 413);
      type = file.type;
      bytes = new Uint8Array(await file.arrayBuffer());
    }
    if (!imageMatchesType(bytes, type)) return reply({ error: 'O arquivo não é uma imagem válida.' }, 415);
    const bucket = getMediaBucket();
    if (!bucket) return reply({ error: 'O envio de imagens está indisponível.' }, 503);
    const id = crypto.randomUUID();
    await bucket.put(`nookdocs/${documentId}/${id}`, bytes, { httpMetadata: { contentType: type } });
    return reply({ url: `/api/nookdocs/images/${documentId}/${id}` }, 201);
  } catch {
    return reply({ error: 'Não foi possível adicionar a imagem.' }, 503);
  }
}
