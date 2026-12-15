import { checkCare, holdCare, writeCare } from '@/lib/nookcare/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { extractHashtags } from '@/lib/social/feed-links';

export async function POST(request: Request) {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const hash = await getSessionTokenHash();
  if (!hash) return reply({ error: 'Entre para publicar.' }, 401);
  const db = getD1PreviewDatabase('auth');
  if (!db) return reply({ error: 'NookReads indisponível.' }, 503);
  const raw = await request.text();
  if (raw.length > 100000) return reply({ error: 'NookReads muito longo.' }, 413);
  let input;
  try { input = JSON.parse(raw); } catch { return reply({ error: 'Publicação inválida.' }, 400); }
  const { id, parts } = input ?? {};
  if (typeof id !== 'string' || !uuid.test(id) || !Array.isArray(parts) || parts.length < 2 || parts.length > 8 ||
      !parts.every(part => typeof part === 'string' && part.length <= 5000 && part.trim())) {
    return reply({ error: 'Escreva de 2 a 8 partes com até 5.000 caracteres cada.' }, 400);
  }
  const root = id.toLowerCase();
  const rows = (parts as string[]).map((part, index) => ({
    id: index ? crypto.randomUUID() : root,
    body: part.trim(), hashtags: extractHashtags(part), position: index + 1,
  }));
  try {
    const actor = await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?').bind(hash).first<{ profile_id: string }>();
    if (!actor) return reply({ error: 'Entre para publicar.' }, 401);
    const { care, response } = await checkCare(db, request, actor.profile_id, 'feed', rows.map(row => row.body), root);
    if (response) return response;
    const held = await holdCare(db, care, 'post', root, { kind: 'post', input: {
      body: rows[0].body, origin: 'feed', image: null, story: null, news: null, tags: rows[0].hashtags, parts: rows,
    } });
    if (held) return held.response;
    const write = db.prepare(`INSERT INTO nook_posts(id,user_id,body,publication_origin,hashtags,nookread_id,nookread_position)
      SELECT json_extract(part.value,'$.id'),a.profile_id,json_extract(part.value,'$.body'),'feed',
        json_extract(part.value,'$.hashtags'),?2,json_extract(part.value,'$.position')
      FROM json_each(?3) part CROSS JOIN d1_social_actors a WHERE a.token_hash=?1
      AND NOT EXISTS(SELECT 1 FROM nook_posts WHERE id=?2)`).bind(hash,root,JSON.stringify(rows));
    const result = await writeCare(db, care, 'post', root, write);
    if (!result.success) throw Error('NookReads publication failed');
    if (result.meta.changes) return reply({ id: root }, 201);
    const existing = await db.prepare(`SELECT p.id FROM nook_posts p JOIN d1_social_actors a ON a.profile_id=p.user_id
      WHERE a.token_hash=?1 AND p.id=?2 AND p.nookread_id=?2`).bind(hash,root).first();
    return existing ? reply({ id: root }, 200) : reply({ error: 'Publicação indisponível.' }, 409);
  } catch {
    return reply({ error: 'Não foi possível publicar o NookReads.' }, 503);
  }
}
