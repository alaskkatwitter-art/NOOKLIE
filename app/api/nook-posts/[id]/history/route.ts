import { getSessionTokenHash } from '@/lib/auth/session';
import { chatActor, chatDb, privateHeaders, uuid } from '@/lib/chat/server';
import { d1Feed } from '@/lib/database/d1-feed';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { visiblePost } from '@/lib/social/posts';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
  const { id } = await context.params;
  const cursor = new URL(request.url).searchParams.get('before');
  const before = cursor === null ? null : Number(cursor);
  if (!uuid.test(id) || (before !== null && (!Number.isSafeInteger(before) || before < 1))) {
    return reply({ error: 'Publicação ou página inválida.' }, 400);
  }
  try {
    const db = getD1PreviewDatabase('auth');
    let rows;
    if (db) {
      const hash = await getSessionTokenHash();
      const feed = d1Feed(db);
      rows = await feed.postHistory(hash,id,before);
      if (!rows.length && !await feed.post(hash,id)) return reply({ error: 'Publicação indisponível.' }, 404);
    } else {
      const actor = await chatActor();
      if (!await visiblePost(id,actor?.profileId ?? null)) return reply({ error: 'Publicação indisponível.' }, 404);
      let query = chatDb.from('nook_post_revisions').select('revision,body,image_url,story_id,news_slug,replaced_at')
        .eq('post_id',id).order('revision',{ ascending:false }).limit(21);
      if (before !== null) query = query.lt('revision',before);
      const result = await query;
      if (result.error) throw result.error;
      rows = result.data;
    }
    return reply({ revisions: rows.slice(0,20), next: rows.length > 20 ? rows[19].revision : null });
  } catch {
    return reply({ error: 'Não foi possível carregar as versões.' }, 503);
  }
}
