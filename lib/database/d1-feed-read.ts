import { staffGroupSql } from '../team/roles';
import { quotedPostExcerpt } from '../social/feed-links';
import type { NooklieD1 } from './d1';

function authorJson(alias: 'a' | 'reposter' | 'quoted_author') {
  return `json_object('id', ${alias}.id, 'username', ${alias}.username, 'display_name', ${alias}.display_name,
    'pronouns', ${alias}.pronouns, 'avatar_url', ${alias}.avatar_url, 'avatar_animation', json(${alias}.avatar_animation),
    'staff_group', ${staffGroupSql(alias)},
    'verified', json(CASE WHEN ${alias}.display_verified THEN 'true' ELSE 'false' END),
    'is_official', json(CASE WHEN ${alias}.is_official THEN 'true' ELSE 'false' END))`;
}

type FeedRow = {
  id: string; user_id: string; body: string; image_url: string | null; story_id: string | null;
  news_slug: string | null; design_credit: string | null; pinned: number; created_at: string; updated_at: string;
  author_json: string; media_json: string; reactions_json: string; selected_json: string;
  repost_json: string | null; quote_json: string | null; quote_post_id: string | null; comments_count: number; reposts_count: number; quotes_count: number; viewer_reposted: number; saved: number;
  nookread_json: string | null;
  event_time: number; event_key: string; has_revisions: number; staff_observed: number;
};

export async function readD1Feed(db: NooklieD1, hash: string | null, following: boolean, tag: string,
  cursor: { time: number; key: string } | null, pageSize: number,
  reposts?: { post: string | null; profile: string | null }, postId?: string, ownProfileId?: string, clubId?: string, literary?: {section:'all'|'books'|'general'; adult:boolean}) {
  const cursorType = cursor?.key.startsWith('repost:') ? 'repost' : 'post';
  const cursorId = cursor?.key.split(':')[1];
  const postTime = "CAST(round(unixepoch(p.created_at, 'subsec') * 1000) AS INTEGER)";
  const repostTime = "CAST(round(unixepoch(r.created_at, 'subsec') * 1000) AS INTEGER)";
  const bindings: Array<string | number | null> = [
    hash, cursor?.time ?? Number.MAX_SAFE_INTEGER,
    cursorType === 'post' ? cursorId ?? '~' : '~',
    cursorType === 'repost' ? cursorId ?? '~' : '',
    pageSize + 1,
  ];
  function bind(value: string) {
    bindings.push(value);
    return '?' + bindings.length;
  }
  const categoryFilter = literary ? `AND EXISTS (SELECT 1 FROM literary_visibility lm WHERE lm.id=p.id
    ${literary.adult ? '' : 'AND lm.sensitive=0'}
    ${literary.section==='general'?'AND lm.category=7':literary.section==='books'?'AND lm.category<>7':''}
    AND NOT EXISTS (SELECT 1 FROM literary_actions la JOIN literary_posts lp ON lp.post=la.post
      WHERE la.profile=v.profile_id AND ((la.post=p.id AND la.action='no') OR (la.action='mute' AND lp.category=lm.category))))` : '';
  const tagFilter = tag ? 'AND EXISTS (SELECT 1 FROM json_each(p.hashtags) WHERE value = ' + bind(tag) + ')' : '';
  const postFilter = postId ? 'AND p.id = ' + bind(postId) : '';
  const ownerFilter = ownProfileId ? 'AND p.quote_post_id IS NULL AND p.user_id = ' + bind(ownProfileId) : '';
  const repostTarget = reposts?.post ? 'AND r.post_id = ' + bind(reposts.post) : '';
  const profile = reposts?.profile ? bind(reposts.profile) : null;
  const club = clubId ? bind(clubId) : null;
  const clubFilter = club ? `AND EXISTS (SELECT 1 FROM writing_club_members own
    JOIN writing_club_members member ON member.club_id=own.club_id AND member.status='active'
    WHERE own.club_id=${club} AND own.profile_id=v.profile_id AND own.status='active'
      AND member.profile_id=p.user_id)` : '';
  function follows() {
    return following ? `AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = v.profile_id AND f.following_id = p.user_id)` : '';
  }
  const hideMarkedStories = `AND (v.hide_ai=0 OR NOT EXISTS (
    SELECT 1 FROM stories s WHERE s.id IN (p.story_id,
      (SELECT q.story_id FROM nook_posts q WHERE q.id=p.quote_post_id))
      AND (s.work_has_ai=1 OR s.cover_has_ai=1)
  ))`;
  const result = await db.prepare(`
    WITH viewer AS (SELECT
      (SELECT profile_id FROM d1_social_actors WHERE token_hash=?1) AS profile_id,
      EXISTS(SELECT 1 FROM d1_social_actors a JOIN reader_ai_filters f ON f.user_id=a.user_id
        WHERE a.token_hash=?1) AS hide_ai),
    authors AS NOT MATERIALIZED (
      SELECT p.id, p.reposts_private FROM profiles p JOIN auth_accounts u ON u.id = p.user_id CROSS JOIN viewer v
      WHERE p.moderation_hidden_at IS NULL AND u.account_status = 'active'
        AND (p.is_private = 0 OR p.id = v.profile_id OR EXISTS (
          SELECT 1 FROM follows WHERE follower_id = v.profile_id AND following_id = p.id
        ))
        AND NOT EXISTS (SELECT 1 FROM profile_mutes WHERE user_id = v.profile_id AND target_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM chat_blocks b WHERE (b.blocker_id = v.profile_id AND b.blocked_id = p.id)
          OR (b.blocked_id = v.profile_id AND b.blocker_id = p.id))
    ), recent_posts AS (
      SELECT p.id AS post_id, 'post:' || p.id AS event_key, ${postTime} AS event_time, NULL AS repost_id
      FROM nook_posts p CROSS JOIN viewer v JOIN authors a ON a.id = p.user_id
      WHERE p.moderation_hidden_at IS NULL
        AND (p.quote_post_id IS NULL OR a.reposts_private = 0 OR a.id = v.profile_id)
        AND (${postTime}, p.id) < (?2, ?3)
        ${reposts?.post ? 'AND 0' : ''} ${profile ? 'AND p.quote_post_id IS NOT NULL AND p.user_id = ' + profile : ''}
        ${ownProfileId ? '' : hideMarkedStories} ${postId || tag || profile ? '' : 'AND coalesce(p.nookread_position,1)=1'} ${tagFilter} ${postFilter} ${ownerFilter} ${categoryFilter} ${follows()} ${clubFilter}
      ORDER BY event_time DESC, p.id DESC LIMIT ?5
    ), recent_reposts AS (
      SELECT r.post_id, 'repost:' || r.id AS event_key, ${repostTime} AS event_time, r.id AS repost_id
      FROM nook_reposts r CROSS JOIN viewer v JOIN nook_posts p ON p.id = r.post_id
      JOIN authors a ON a.id = p.user_id JOIN authors rep ON rep.id = r.user_id
      WHERE ${reposts ? 'r.comment IS NULL' : '0'} AND p.moderation_hidden_at IS NULL
        AND (p.quote_post_id IS NULL OR a.reposts_private = 0 OR a.id = v.profile_id)
        AND (rep.reposts_private = 0 OR rep.id = v.profile_id)
        AND (${repostTime}, r.id) < (?2, ?4)
        ${profile ? 'AND r.user_id = ' + profile : ''}
        ${hideMarkedStories} ${tagFilter} ${repostTarget}
      ORDER BY event_time DESC, r.id DESC LIMIT ?5
    ), page AS (
      SELECT * FROM recent_posts UNION ALL SELECT * FROM recent_reposts
      ORDER BY event_time DESC, event_key DESC LIMIT ?5
    ), quote_counts AS (
      SELECT q.quote_post_id AS post_id,count(*) AS total
      FROM nook_posts q JOIN authors qa ON qa.id=q.user_id CROSS JOIN viewer v
      WHERE q.quote_post_id IN (SELECT post_id FROM page)
        AND q.moderation_hidden_at IS NULL AND (qa.reposts_private=0 OR qa.id=v.profile_id)
      GROUP BY q.quote_post_id
    )
    SELECT p.id,p.user_id,p.body,p.image_url,p.story_id,p.news_slug,p.design_credit,p.pinned,p.created_at,p.updated_at,
      CASE WHEN p.nookread_id IS NOT NULL THEN (
        SELECT json_group_array(json_object('id',part.id,'position',part.nookread_position))
        FROM (SELECT id,nookread_position FROM nook_posts WHERE nookread_id=p.nookread_id AND user_id=p.user_id
          AND moderation_hidden_at IS NULL ORDER BY nookread_position) part
      ) END AS nookread_json,
      (EXISTS(SELECT 1 FROM d1_community_triage_staff WHERE token_hash=?1)
        AND EXISTS(SELECT 1 FROM moderation_watchlist WHERE profile_id=p.user_id)) AS staff_observed,
      EXISTS(SELECT 1 FROM nook_post_revisions history WHERE history.post_id=p.id) AS has_revisions,
      t.event_time,t.event_key,p.quote_post_id,${authorJson('a')} AS author_json,
      CASE WHEN r.id IS NOT NULL THEN json_object('id', r.id, 'user_id', r.user_id, 'post_id', r.post_id,
        'comment', r.comment, 'created_at', r.created_at, 'author', ${authorJson('reposter')})
      END AS repost_json,
      CASE WHEN quoted_author.id IS NOT NULL THEN json_object(
        'id', q.id, 'body', q.body, 'image_url', q.image_url,
        'created_at', q.created_at, 'author', ${authorJson('quoted_author')},
        'media', json((SELECT json_group_array(json_object('id', m.id, 'media_url', m.media_url, 'media_type', m.media_type))
          FROM (SELECT id, media_url, media_type FROM nook_post_media
                WHERE post_id = q.id ORDER BY position, created_at, id LIMIT 4) m))
      ) END AS quote_json,
      (SELECT json_group_array(json_object('id',m.id,'post_id',m.post_id,'media_url',m.media_url,
        'media_type',m.media_type,'created_at',m.created_at))
        FROM (SELECT * FROM nook_post_media WHERE post_id = p.id ORDER BY position,created_at,id) m) AS media_json,
      (SELECT json_group_object(emoji,n)
       FROM (SELECT emoji,count(*) AS n FROM nook_post_reactions WHERE post_id = p.id GROUP BY emoji)) AS reactions_json,
      (SELECT json_group_array(emoji) FROM nook_post_reactions WHERE post_id = p.id AND user_id = v.profile_id) AS selected_json,
      (SELECT count(*) FROM nook_comments WHERE post_id = p.id) AS comments_count,
      (SELECT count(*) FROM nook_reposts share JOIN authors sharing ON sharing.id=share.user_id
        WHERE share.post_id=p.id AND share.comment IS NULL AND (sharing.reposts_private=0 OR sharing.id=v.profile_id)) AS reposts_count,
      coalesce(quote_totals.total,0) AS quotes_count,
      EXISTS(SELECT 1 FROM nook_reposts WHERE post_id=p.id AND user_id=v.profile_id AND comment IS NULL) AS viewer_reposted,
      EXISTS(SELECT 1 FROM nook_saved_posts WHERE post_id = p.id AND user_id = v.profile_id) AS saved
    FROM page t JOIN nook_posts p ON p.id = t.post_id
    JOIN d1_profiles_with_badges a ON a.id = p.user_id
    LEFT JOIN quote_counts quote_totals ON quote_totals.post_id=p.id
    LEFT JOIN nook_reposts r ON r.id = t.repost_id
    LEFT JOIN d1_profiles_with_badges reposter ON reposter.id = r.user_id
    CROSS JOIN viewer v
    LEFT JOIN nook_posts q ON q.id = p.quote_post_id AND q.moderation_hidden_at IS NULL
    LEFT JOIN d1_profiles_with_badges quoted_author ON quoted_author.id = q.user_id
      AND EXISTS (SELECT 1 FROM authors qa WHERE qa.id = q.user_id
        AND (q.quote_post_id IS NULL OR qa.reposts_private = 0 OR qa.id = v.profile_id))
    ORDER BY t.event_time DESC,t.event_key DESC`)
    .bind(...bindings).all<FeedRow>();
  if (!result.success) throw Error('Unable to load feed');
  const page = result.results.slice(0, pageSize);
  const last = page.at(-1);
  return {
    posts: page.map(({ author_json, media_json, reactions_json, selected_json, repost_json, quote_json, quote_post_id,
      event_time, event_key, pinned, saved, staff_observed, nookread_json, viewer_reposted, ...post }) => ({
      ...post, pinned: Boolean(pinned), saved: Boolean(saved), viewer_reposted:Boolean(viewer_reposted), author: JSON.parse(author_json),
      media: JSON.parse(media_json), reaction_counts: JSON.parse(reactions_json), user_reactions: JSON.parse(selected_json),
      ...(quote_post_id ? { quote: quote_json ? quotedPostExcerpt(JSON.parse(quote_json)) : null } : {}),
      ...(repost_json ? { repost: JSON.parse(repost_json) } : {}),
      ...(nookread_json ? { nookread: JSON.parse(nookread_json) } : {}),
      ...(staff_observed ? { staff_observed: true } : {}),
    })),
    next_cursor: result.results.length > pageSize && last ? last.event_time + ':' + last.event_key : null,
  };
}
