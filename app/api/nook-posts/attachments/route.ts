import { checkCare, holdCare, writeCare } from '@/lib/nookcare/server';
import { notifyFeedMentions } from '@/lib/database/d1-mentions';
import { d1Feed, d1ShareableStory } from '@/lib/database/d1-feed';
import { randomUUID } from 'node:crypto';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { normalizeHashtag } from '@/lib/social/feed-links';
import { chatActor, chatDb, privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { boundedFormData } from '@/lib/security/bounded-form-data';
import { maxFeedUploadBytes, maxManagementImageBytes, maxPostAttachments } from '@/lib/social/attachments';
import { isPublishedNewsReference } from '@/lib/database/d1-news-reference';
import { AttachmentError, removeFeedAttachments, uploadFeedAttachments } from '@/lib/social/upload-attachments';

export async function POST(request: Request) {
  const respond = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return respond({ error: 'Origem da requisição inválida.' }, 403);
  let uploaded: string[] = [];
  let isolated = false;
  try {
    const db = getD1PreviewDatabase('auth');
    isolated = Boolean(db);
    const hash = db ? await getSessionTokenHash() : null;
    const session = db && hash ? await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?')
      .bind(hash).first<{profile_id:string}>() : null;
    const actor = db ? session && { profileId: session.profile_id } : await chatActor();
    if (!actor) return respond({ error: 'Entre para publicar no feed.' }, 401);
    const managementImages = new URL(request.url).searchParams.get('images') === '1';
    const maximum = managementImages ? maxManagementImageBytes * maxPostAttachments : maxFeedUploadBytes;
    const form = await boundedFormData(request, maximum + 64 * 1024);
    if (!form) return respond({ error: 'Confira os anexos da publicação.' }, 400);
    const text = String(form.get('body') ?? '').trim();
    const origin = form.get('origin') ?? 'feed';
    if (origin !== 'feed' && origin !== 'mural') {
      return respond({ error: 'Origem da publicação inválida.' }, 400);
    }
    const storyId = String(form.get('story_id') ?? '');
    const newsSlug = String(form.get('news_slug') ?? '');
    const quoteId = String(form.get('quote_post_id') ?? '').toLowerCase();
    const credit = String(form.get('design_credit') ?? '').trim();
    if (credit.length > 120) return respond({error:'Use até 120 caracteres para o crédito da arte.'},400);
    if (credit && (quoteId || !db || !(await d1Feed(db).author(actor.profileId))?.verified)) {
      return respond({error:'O campo de crédito está disponível para publicações de perfis verificados.'},403);
    }
    if (quoteId && (!uuid.test(quoteId) || origin !== 'feed')) {
      return respond({ error: 'Publicação original inválida.' }, 400);
    }
    if (quoteId && !text) return respond({ error: 'Escreva um comentário para nooklar.' }, 400);
    if (quoteId && (!db || !hash)) return respond({ error: 'Nooklada com mídia indisponível.' }, 503);
    if (db && hash && quoteId && !await d1Feed(db).post(hash,quoteId)) {
      return respond({ error: 'A publicação original está indisponível.' }, 404);
    }
    if (text.length > 5000 || (storyId && !uuid.test(storyId)) ||
      (newsSlug && (!await isPublishedNewsReference(db,newsSlug) || storyId))) {
      return respond({ error: 'Confira o texto e o vínculo desta publicação.' }, 400);
    }
    if (storyId && !db) {
      const story = await chatDb.from('released_stories').select('id').eq('id', storyId).eq('author_id', actor.profileId).maybeSingle();
      if (story.error) throw story.error;
      if (!story.data) return respond({ error: 'A história escolhida está indisponível.' }, 404);
    }
    const files = form.getAll('files').filter((file): file is File => file instanceof File);
    const { care, response } = db ? await checkCare(db, request, actor.profileId, quoteId ? 'quotes' : 'feed',
      [text, credit].filter(Boolean).join('\n'), [origin, storyId, newsSlug, quoteId, files.map(file => [file.name,file.size,file.type])]) : {};
    if (response) return response;
    const attachments = await uploadFeedAttachments(files, actor.profileId, false, isolated, managementImages);
    uploaded = attachments.paths;
    if (db && hash) {
      const id = randomUUID();
      const tags = [...new Set((text.match(/#[\p{L}\p{N}_-]+/gu) ?? []).map(normalizeHashtag).filter(Boolean))];
      const post = quoteId ? d1Feed(db).prepareQuote(hash,id,quoteId,text,tags,true,storyId || null,newsSlug || null) : db.prepare(`INSERT INTO nook_posts(id,user_id,body,story_id,news_slug,publication_origin,hashtags,design_credit)
        SELECT ?2,a.profile_id,?3,?4,?5,?6,?7,?8 FROM d1_social_actors a WHERE a.token_hash=?1 AND
        (?4 IS NULL OR EXISTS(${d1ShareableStory.replace('STORY_ID', '?4')}))`)
        .bind(hash,id,text,storyId || null,newsSlug || null,origin,JSON.stringify(tags),credit || null);
      const media = attachments.media.map((item, position) => db.prepare(`INSERT INTO nook_post_media(id,post_id,media_url,media_type,position)
        SELECT ?2,id,?3,?4,?5 FROM nook_posts WHERE id=?1`).bind(id,randomUUID(),item.media_url,item.media_type,position));
      const held = await holdCare(db, care, 'post', id, { kind: 'post', input: {
        body: text, origin, image: null, story: storyId || null, news: newsSlug || null, tags,
        designCredit: credit || null, quote: quoteId || undefined, media: attachments.media, ownedMedia: uploaded,
      } });
      if (held) {
        if (!held.stored) await removeFeedAttachments(uploaded, isolated);
        return held.response;
      }
      const result = await writeCare(db, care, 'post', id, post, media);
      if (!result.meta.changes) {
        await removeFeedAttachments(uploaded,isolated);
        return respond({ error: quoteId ? 'A publicação original está indisponível.' : 'A história escolhida está indisponível.' }, 404);
      }
      uploaded = [];
      await notifyFeedMentions(db, hash, text, id);
      return respond({ post: { id } }, 201);
    }
    const result = await chatDb.rpc('create_feed_media_post', {
      p_profile: actor.profileId, p_text: text, p_story: storyId || null, p_news: newsSlug || null, p_media: attachments.media, p_origin: origin,
    });
    if (result.error) throw result.error;
    uploaded = [];
    return respond({ post: { id: result.data } }, 201);
  } catch (error) {
    if (uploaded.length) await removeFeedAttachments(uploaded,isolated).catch(() => undefined);
    if (error instanceof AttachmentError) return respond({ error: error.message }, 400);
    console.error('feed media post', error);
    return respond({ error: 'Não foi possível publicar os arquivos.' }, 500);
  }
}
