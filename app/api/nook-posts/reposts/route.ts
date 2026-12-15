import { checkCare, holdCare, readCareWrite } from '@/lib/nookcare/server';
import { notifyFeedMentions } from '@/lib/database/d1-mentions';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1FollowActor, d1FollowState } from '@/lib/database/d1-follow-http';
import { d1Auth } from '@/lib/database/d1-auth';
import { isPublishedNewsReference } from '@/lib/database/d1-news-reference';
import { d1Feed } from '@/lib/database/d1-feed';
import { readD1Feed } from '@/lib/database/d1-feed-read';
import { NextResponse } from "next/server";
import {
  chatActor,
  chatDb,
  uuid,
  privateHeaders,
  sameOrigin,
} from "@/lib/chat/server";
import {
  isPublicPostVisible,
  isPublicProfileVisible,
} from "@/lib/moderation/content-visibility";
import { visiblePosts, visibleReposts } from "@/lib/social/posts";
import { extractHashtags } from '@/lib/social/feed-links';
import { rateLimitKey } from "@/lib/security/rate-key";
export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const d1Actor = db ? await d1FollowActor(db) : null;
    const actor = db ? null : await chatActor();
    const params = new URL(request.url).searchParams;
    const post = params.get("post_id") || undefined,
      profile = params.get("profile_id") || undefined;
    if (
      (post && !uuid.test(post)) ||
      (profile && !uuid.test(profile)) ||
      (!post && !profile)
    )
      return new NextResponse(null, { status: 400 });
    const statusOnly = post && !profile && params.get('status') === '1';
    if (db) {
      const hash = d1Actor?.hash ?? null;
      if ((post && !await d1Feed(db).post(hash, post.toLowerCase())) ||
          (profile && !(await d1FollowState(db, hash, profile.toLowerCase()))?.allowed)) {
        return new NextResponse(null, { status: 404 });
      }
      const ownRepost = d1Actor && post
        ? await db.prepare('SELECT id FROM nook_reposts WHERE post_id=? AND user_id=? AND comment IS NULL')
          .bind(post.toLowerCase(), d1Actor.id).first<{ id: string }>()
        : null;
      if (statusOnly) return NextResponse.json({ nookled: Boolean(ownRepost) }, { headers: privateHeaders });
      const { posts } = await readD1Feed(db, hash, false, '', null, 100, {
        post: post?.toLowerCase() ?? null, profile: profile?.toLowerCase() ?? null,
      });
      if (profile) return NextResponse.json({ posts }, { headers: privateHeaders });
      const entries = posts.flatMap(item => item.repost ? [item.repost] : []);
      return NextResponse.json({
        reposts: entries.map(({ id, author, comment }) => ({ id, author, comment })),
        nookled: Boolean(ownRepost),
      }, { headers: privateHeaders });
    }
    if (
      (post && !(await isPublicPostVisible(chatDb, post))) ||
      (profile &&
        !(await isPublicProfileVisible(
          chatDb,
          profile,
          actor?.profileId || null,
        )))
    )
      return new NextResponse(null, { status: 404 });
    if (statusOnly) {
      const own = actor ? await chatDb.from('nook_reposts').select('id')
        .eq('post_id', post).eq('user_id', actor.profileId).is('comment', null).maybeSingle() : null;
      if (own?.error) throw own.error;
      return NextResponse.json({ nookled: Boolean(own?.data) }, { headers: privateHeaders });
    }
    const entries = await visibleReposts(post, profile, actor?.profileId);
    if (profile) {
      const quotes = await chatDb.from('nook_posts').select('id')
        .eq('user_id', profile).not('quote_post_id', 'is', null).is('moderation_hidden_at', null)
        .order('created_at', { ascending: false }).limit(100);
      if (quotes.error) throw quotes.error;
      const originals = await visiblePosts(
        [...entries.map(r => r.post_id), ...quotes.data.map(row => row.id)],
        actor?.profileId || null,
      );
      const posts = entries.flatMap((r) => {
        const original = originals.find((p) => p.id === r.post_id);
        return original ? [{ ...original, repost: r }] : [];
      });
      const quoteIds = new Set(quotes.data.map(row => row.id));
      const timeline = [
        ...posts.map(post => ({ post, time: Date.parse(post.repost.created_at) })),
        ...originals.filter(post => quoteIds.has(post.id)).map(post => ({ post, time: Date.parse(post.created_at) })),
      ];
      return NextResponse.json(
        { posts: timeline.sort((a, b) => b.time - a.time).slice(0, 100).map(entry => entry.post) },
        { headers: privateHeaders },
      );
    }
    return NextResponse.json(
      {
        reposts: entries.map((r) => ({
          id: r.id,
          author: r.author,
          comment: r.comment,
        })),
        nookled: entries.some((r) => r.user_id === actor?.profileId && r.comment === null),
      },
      { headers: privateHeaders },
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar os republicados." },
      { status: 503, headers: privateHeaders },
    );
  }
}
export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
    const db = getD1PreviewDatabase('auth');
    const d1Actor = db ? await d1FollowActor(db) : null;
    const actor = db ? null : await chatActor();
    if (!actor && !d1Actor) return new NextResponse(null, { status: 401 });
    const raw = await request.text();
    if (raw.length > 12000) return new NextResponse(null, { status: 413 });
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object') return new NextResponse(null, { status: 400 });
    const id = body.post_id;
    const comment = typeof body.comment === 'string' ? body.comment.trim() : null;
    if (typeof id !== 'string' || !uuid.test(id)) {
      return new NextResponse(null, { status: 400 });
    }
    if (body.comment != null && (!comment || comment.length > 5000)) {
      return NextResponse.json(
        { error: "Escreva um comentário de até 5.000 caracteres." },
        { status: 400 },
      );
    }
    const storyId = body.story_id ?? null;
    const newsSlug = body.news_slug ?? null;
    if ((storyId !== null && (typeof storyId !== 'string' || !uuid.test(storyId))) ||
        (newsSlug !== null && (typeof newsSlug !== 'string' || !await isPublishedNewsReference(db, newsSlug))) ||
        ((storyId || newsSlug) && (!comment || !db)) || (storyId && newsSlug)) {
      return NextResponse.json({ error: 'Confira a história ou matéria vinculada.' }, { status: 400 });
    }
    if (db && d1Actor) {
      const feed = d1Feed(db);
      const target = id.toLowerCase();
      if (!await feed.post(d1Actor.hash, target)) return new NextResponse(null, { status: 404 });
      try {
        if (!await d1Auth(db).consumeRateLimit(rateLimitKey('repost', d1Actor.id), 60, 3600)) {
          return new NextResponse(null, { status: 429 });
        }
      } catch {
        return new NextResponse(null, { status: 429 });
      }
      const publicationId = crypto.randomUUID();
      if (comment === null) {
        await feed.repost(d1Actor.hash, publicationId, target);
        return NextResponse.json({ saved: true, nookled: true }, { status: 201, headers: privateHeaders });
      }
      const { care, response } = await checkCare(db, request, d1Actor.id, 'quotes', comment, [target, storyId, newsSlug]);
      if (response) return response;
      const tags = extractHashtags(comment);
      const held = await holdCare(db, care, 'post', publicationId, { kind: 'post', input: {
        body: comment, origin: 'feed', image: null, story: storyId, news: newsSlug, tags, quote: target,
      } });
      if (held) return held.response;
      const quote = await readCareWrite<{id: string}>(db, care, 'post', publicationId,
        feed.prepareQuote(d1Actor.hash, publicationId, target, comment, tags, false, storyId, newsSlug));
      if (!quote) return new NextResponse(null, { status: 404 });
      await notifyFeedMentions(db, d1Actor.hash, comment, quote.id);
      return NextResponse.json({ saved: true, quote_id: quote.id }, { status: 201, headers: privateHeaders });
    }
    if (!actor) return new NextResponse(null, { status: 401 });
    if (!(await isPublicPostVisible(chatDb, id)))
      return new NextResponse(null, { status: 404 });
    const rate = await chatDb.rpc("consume_auth_rate_limit", {
      p_key_hash: rateLimitKey("repost", actor.profileId),
      p_limit: 60,
      p_window_seconds: 3600,
    });
    if (rate.error || !rate.data)
      return new NextResponse(null, { status: 429 });
    if (comment === null) {
      const { error } = await chatDb.from('nook_reposts').upsert(
        { user_id: actor.profileId, post_id: id, comment: null },
        { onConflict: 'user_id,post_id', ignoreDuplicates: true },
      );
      if (error) throw error;
      return NextResponse.json({ saved: true, nookled: true }, { status: 201, headers: privateHeaders });
    }
    const result = await chatDb.from('nook_posts')
      .insert({ user_id: actor.profileId, body: comment, quote_post_id: id })
      .select('id').single();
    if (result.error) throw result.error;
    return NextResponse.json({ saved: true, quote_id: result.data.id }, { status: 201, headers: privateHeaders });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível nooklar." },
      { status: 503, headers: privateHeaders },
    );
  }
}
export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
    const db = getD1PreviewDatabase('auth');
    const d1Actor = db ? await d1FollowActor(db) : null;
    const actor = db ? null : await chatActor();
    if (!actor && !d1Actor) return new NextResponse(null, { status: 401 });
    const body = await request.json();
    if (!uuid.test(body.post_id || ""))
      return new NextResponse(null, { status: 400 });
    if (db && d1Actor) {
      await d1Feed(db).unrepost(d1Actor.hash, body.post_id.toLowerCase());
      return NextResponse.json({ removed: true }, { headers: privateHeaders });
    }
    if (!actor) return new NextResponse(null, { status: 401 });
    const { error } = await chatDb
      .from("nook_reposts")
      .delete()
      .eq("user_id", actor.profileId)
      .eq("post_id", body.post_id)
      .is("comment", null);
    if (error) throw error;
    return NextResponse.json({ removed: true }, { headers: privateHeaders });
  } catch {
    return new NextResponse(null, { status: 503, headers: privateHeaders });
  }
}
