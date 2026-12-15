import { checkCare, holdCare, readCareWrite } from '@/lib/nookcare/server';
import { notifyFeedMentions } from '@/lib/database/d1-mentions';
import { randomUUID } from 'node:crypto';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1Feed } from '@/lib/database/d1-feed';
import { chatActor, chatDb, privateHeaders, uuid } from '@/lib/chat/server';
import { getPublicProfileIds, isPublicPostVisible } from '@/lib/moderation/content-visibility';
import { boundedFormData } from '@/lib/security/bounded-form-data';
import { maxFeedUploadBytes } from '@/lib/social/attachments';
import { AttachmentError, removeFeedAttachments, uploadFeedAttachments } from '@/lib/social/upload-attachments';

const fields = 'id,post_id,author_id,content,parent_id,image_url,created_at,updated_at';
const authorFields = 'id,username,display_name,avatar_url,avatar_animation,verified,is_official';
const respond = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const postId = params.get('post_id') ?? '';
    const replyId = params.get('reply_id');
    const saved = params.get('saved') === '1';
    const offset = Number(params.get('offset') ?? 0);
    if (saved && (!Number.isSafeInteger(offset) || offset < 0)) return respond({ error: 'Página inválida.' }, 400);
    if (replyId && !uuid.test(replyId)) return respond({ error: 'Resposta indisponível.' }, 404);
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const hash = await getSessionTokenHash();
      const feed = d1Feed(db);
      if (saved) {
        const actor = hash && await db.prepare('SELECT 1 FROM d1_social_actors WHERE token_hash=?').bind(hash).first();
        if (!actor) return respond({ error: 'Entre para ver suas respostas salvas.' }, 401);
        const rows = await feed.savedReplies(hash!, offset);
        return respond({ comments: rows.slice(0, 30), hasMore: rows.length > 30 });
      }
      if (!uuid.test(postId) || !await feed.post(hash,postId)) return respond({ error: 'Publicação indisponível.' }, 404);
      return respond({ comments: await feed.replyCards(hash,postId,replyId) });
    }
    const actor = await chatActor();
    if (saved) {
      if (!actor) return respond({ error: 'Entre para ver suas respostas salvas.' }, 401);
      const result = await chatDb.from('nook_saved_replies').select('nook_comments(id,post_id,author_id,content,image_url)').eq('user_id', actor.profileId)
        .order('created_at', { ascending: false }).order('comment_id', { ascending: false }).range(offset, offset + 30);
      if (result.error) throw result.error;
      const rows = result.data.slice(0, 30).flatMap(row => row.nook_comments);
      const authors = await getPublicProfileIds(chatDb, rows.map(row => row.author_id), actor.profileId);
      const posts = new Map(await Promise.all([...new Set(rows.map(row => row.post_id))].map(async id =>
        [id, await isPublicPostVisible(chatDb, id)] as const)));
      return respond({
        comments: rows.filter(row => authors.has(row.author_id) && posts.get(row.post_id))
          .map(({ id, post_id, content, image_url }) => ({ id, post_id, content: content.slice(0, 300), image_url })),
        hasMore: result.data.length > 30,
      });
    }
    if (!uuid.test(postId) || !(await isPublicPostVisible(chatDb, postId))) return respond({ error: 'Publicação indisponível.' }, 404);
    let query = chatDb.from('nook_comments').select(fields).eq('post_id', postId).order('created_at').limit(300);
    if (replyId) query = query.eq('id', replyId);
    const result = await query;
    if (result.error) throw result.error;
    if (!result.data.length) return respond({ comments: [] });
    const ids = result.data.map(row => row.id);
    const authorIds = [...new Set(result.data.map(row => row.author_id))];
    const [visible, profiles, reactions, saves] = await Promise.all([
      getPublicProfileIds(chatDb, authorIds, actor?.profileId ?? null),
      chatDb.from('profiles').select(authorFields).in('id', authorIds),
      chatDb.from('nook_comment_reactions').select('comment_id,user_id').in('comment_id', ids).eq('emoji', '❤️'),
      actor ? chatDb.from('nook_saved_replies').select('comment_id').eq('user_id', actor.profileId).in('comment_id', ids)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (profiles.error || reactions.error || saves.error) throw profiles.error || reactions.error || saves.error;
    const authors = new Map(profiles.data.map(profile => [profile.id, profile]));
    const savedIds = new Set(saves.data.map(save => save.comment_id));
    const likes = new Map<string, number>();
    const liked = new Set<string>();
    for (const row of reactions.data) {
      likes.set(row.comment_id, (likes.get(row.comment_id) ?? 0) + 1);
      if (row.user_id === actor?.profileId) liked.add(row.comment_id);
    }
    const rows = result.data.filter(row => visible.has(row.author_id));
    const visibleIds = new Set(rows.map(row => row.id));
    return respond({ comments: rows.map(row => ({
      ...row,
      parent_id: row.parent_id && visibleIds.has(row.parent_id) ? row.parent_id : null,
      author: authors.get(row.author_id) ?? null,
      likes: likes.get(row.id) ?? 0,
      liked: liked.has(row.id),
      saved: savedIds.has(row.id),
    })) });
  } catch (error) {
    console.error('feed replies GET', error);
    return respond({ error: 'Não foi possível carregar as respostas.' }, 500);
  }
}

export async function POST(request: Request) {
  let uploaded: string[] = [];
  let isolated = false;
  try {
    const db = getD1PreviewDatabase('auth');
    isolated = Boolean(db);
    const hash = db ? await getSessionTokenHash() : null;
    const row = db && hash ? await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?')
      .bind(hash).first<{profile_id:string}>() : null;
    const actor = db ? row && { profileId: row.profile_id } : await chatActor();
    if (!actor) return respond({ error: 'Entre para responder à publicação.' }, 401);
    const multipart = request.headers.get('content-type')?.includes('multipart/form-data');
    const form = multipart ? await boundedFormData(request, maxFeedUploadBytes + 64 * 1024) : null;
    if (multipart && !form) return respond({ error: 'Confira o anexo da resposta.' }, 400);
    const body = form ? Object.fromEntries(form.entries()) : await request.json().catch(() => null);
    if (!body || typeof body.post_id !== 'string' || !uuid.test(body.post_id)) return respond({ error: 'Publicação inválida.' }, 400);
    const postId: string = body.post_id;
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const image = form?.get('image');
    const parentId = body.parent_id || null;
    if ((!content && !(image instanceof File)) || content.length > 2000 || (parentId && (typeof parentId !== 'string' || !uuid.test(parentId)))) {
      return respond({ error: 'Escreva uma resposta de até 2.000 caracteres ou anexe uma imagem.' }, 400);
    }
    if (db && hash) {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) return respond({ error: 'Origem não permitida.' }, 403);
      const feed = d1Feed(db);
      if (!await feed.post(hash,postId)) return respond({ error: 'Publicação indisponível.' }, 404);
      if (parentId && !(await feed.replyCards(hash,postId,parentId)).length) {
        return respond({ error: 'Resposta indisponível.' }, 404);
      }
      const { care, response } = await checkCare(db, request, actor.profileId, parentId ? 'replies' : 'comments',
        content, [postId, parentId, image instanceof File ? [image.name, image.size, image.type] : null]);
      if (response) return response;
      let imageUrl: string | null = null;
      if (image instanceof File) {
        const upload = await uploadFeedAttachments([image], actor.profileId, true, true);
        uploaded = upload.paths;
        imageUrl = upload.media[0].media_url;
      }
      const id = randomUUID();
      const held = await holdCare(db, care, 'comment', id, { kind: 'comment', post: postId, parent: parentId, text: content, image: imageUrl, ownedMedia: uploaded });
      if (held) {
        if (!held.stored) await removeFeedAttachments(uploaded, isolated);
        return held.response;
      }
      const comment = await readCareWrite<{id: string}>(db, care, 'comment', id, feed.prepareComment(hash,id,postId,content,parentId,imageUrl));
      if (!comment) {
        if (uploaded.length) await removeFeedAttachments(uploaded,isolated).catch(() => undefined);
        return respond({ error: 'Resposta indisponível.' }, 404);
      }
      uploaded = [];
      await notifyFeedMentions(db, hash, content, postId, comment.id);
      const [created] = await feed.replyCards(hash,postId,comment.id);
      return respond({ comment: { ...created, parent_id: parentId } }, 201);
    }
    if (!(await isPublicPostVisible(chatDb, postId))) return respond({ error: 'Publicação indisponível.' }, 404);
    if (parentId) {
      const parent = await chatDb.from('nook_comments').select('id,author_id').eq('id', parentId).eq('post_id', postId).maybeSingle();
      if (parent.error) throw parent.error;
      if (!parent.data || !(await getPublicProfileIds(chatDb, [parent.data.author_id], actor.profileId)).has(parent.data.author_id)) {
        return respond({ error: 'Resposta indisponível.' }, 404);
      }
    }
    let imageUrl: string | null = null;
    if (image instanceof File) {
      const upload = await uploadFeedAttachments([image], actor.profileId, true);
      uploaded = upload.paths;
      imageUrl = upload.media[0].media_url;
    }
    const result = await chatDb.from('nook_comments').insert({
      post_id: postId, author_id: actor.profileId, parent_id: parentId, content, image_url: imageUrl,
    }).select(fields).single();
    if (result.error) throw result.error;
    uploaded = [];
    const author = await chatDb.from('profiles').select(authorFields).eq('id', actor.profileId).maybeSingle();
    return respond({ comment: { ...result.data, author: author.data ?? null, likes: 0, liked: false, saved: false } }, 201);
  } catch (error) {
    if (uploaded.length) await removeFeedAttachments(uploaded,isolated).catch(() => undefined);
    if (error instanceof AttachmentError) return respond({ error: error.message }, 400);
    console.error('feed replies POST', error);
    return respond({ error: 'Não foi possível enviar a resposta.' }, 500);
  }
}
