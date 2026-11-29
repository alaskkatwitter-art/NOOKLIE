import type { NooklieD1 } from './d1';
import type { WallMessage } from '@/lib/social/wall-messages';

type WallRow = Pick<WallMessage, 'id' | 'body' | 'created_at'> & {
  pinned: number;
  author_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  verified: number;
  is_official: number;
};

function blocked(left: string, right: string) {
  return `NOT EXISTS (SELECT 1 FROM chat_blocks b
    WHERE (b.blocker_id=${left} AND b.blocked_id=${right})
       OR (b.blocker_id=${right} AND b.blocked_id=${left}))`;
}

function toMessage(row: WallRow, wall: string, viewer: string | null): WallMessage {
  const { id, body, pinned, created_at, author_id, username, display_name, avatar_url, verified, is_official } = row;
  return {
    id, body, pinned: Boolean(pinned), created_at,
    can_remove: viewer === wall || viewer === author_id,
    author: { id: author_id, username, display_name, avatar_url,
      verified: Boolean(verified), is_official: Boolean(is_official) },
  };
}

export async function readWallMessages(db: NooklieD1, wall: string, viewer: string | null) {
  const result = await db.prepare(`SELECT m.id,m.body,m.pinned,m.created_at,m.author_id,
    p.username,p.display_name,p.avatar_url,p.display_verified AS verified,p.is_official
    FROM profile_wall_messages m JOIN d1_profiles_with_badges p ON p.id=m.author_id
    JOIN auth_accounts a ON a.id=p.user_id
    WHERE m.profile_id=?1 AND p.moderation_hidden_at IS NULL AND a.account_status='active'
    AND (coalesce(p.is_private,0)=0 OR ?2 IN (m.profile_id,m.author_id) OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=?2 AND following_id=m.author_id))
    AND ${blocked('m.author_id', 'm.profile_id')}
    AND ${blocked('m.author_id', '?2')}
    ORDER BY m.pinned DESC,m.created_at DESC,m.id`)
    .bind(wall, viewer).all<WallRow>();
  if (!result.success) throw Error('Unable to load wall messages');
  return result.results.map(row => toMessage(row, wall, viewer));
}

export async function createWallMessage(db: NooklieD1, hash: string, id: string, wall: string, body: string) {
  const row = await db.prepare(`INSERT INTO profile_wall_messages(id,profile_id,author_id,body)
    SELECT ?2,p.id,v.profile_id,?4 FROM d1_social_actors v
    JOIN profiles p ON p.id=?3 JOIN auth_accounts a ON a.id=p.user_id
    WHERE v.token_hash=?1 AND p.id<>v.profile_id
    AND p.moderation_hidden_at IS NULL AND a.account_status='active'
    AND (coalesce(p.is_private,0)=0 OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=v.profile_id AND following_id=p.id))
    AND ${blocked('v.profile_id', 'p.id')}
    AND NOT EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.target_user_id=v.user_id)
    RETURNING id,body,pinned,created_at,author_id,
      (SELECT username FROM profiles WHERE id=author_id) AS username,
      (SELECT display_name FROM profiles WHERE id=author_id) AS display_name,
      (SELECT avatar_url FROM profiles WHERE id=author_id) AS avatar_url,
      (SELECT display_verified FROM d1_profiles_with_badges WHERE id=author_id) AS verified,
      (SELECT is_official FROM profiles WHERE id=author_id) AS is_official`)
    .bind(hash, id, wall, body).first<WallRow>();
  return row ? toMessage(row, wall, row.author_id) : null;
}

export async function pinWallMessage(db: NooklieD1, hash: string, id: string, pinned: boolean) {
  return db.prepare(`UPDATE profile_wall_messages SET pinned=?3 WHERE id=?2
    AND profile_id=(SELECT profile_id FROM d1_social_actors WHERE token_hash=?1)
    RETURNING id`).bind(hash, id, Number(pinned)).first<{ id: string }>();
}

export async function removeWallMessage(db: NooklieD1, hash: string, id: string) {
  return db.prepare(`DELETE FROM profile_wall_messages WHERE id=?2
    AND (SELECT profile_id FROM d1_social_actors WHERE token_hash=?1) IN (profile_id,author_id)
    RETURNING id`).bind(hash, id).first<{ id: string }>();
}

const threadContext = `WITH viewer AS (
  SELECT (SELECT profile_id FROM d1_social_actors WHERE token_hash=?1) AS id
), message AS (
  SELECT m.* FROM profile_wall_messages m CROSS JOIN viewer v
  JOIN profiles wall ON wall.id=m.profile_id JOIN auth_accounts w ON w.id=wall.user_id
  JOIN profiles author ON author.id=m.author_id JOIN auth_accounts a ON a.id=author.user_id
  WHERE m.id=?2 AND wall.moderation_hidden_at IS NULL AND w.account_status='active'
    AND author.moderation_hidden_at IS NULL AND a.account_status='active'
    AND (wall.is_private=0 OR wall.id=v.id OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=v.id AND following_id=wall.id))
    AND (author.is_private=0 OR v.id IN (m.profile_id,m.author_id) OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=v.id AND following_id=author.id))
    AND ${blocked('wall.id', 'v.id')}
    AND ${blocked('author.id', 'v.id')}
    AND ${blocked('author.id', 'wall.id')}
), visible_replies AS (
  SELECT r.id,r.parent_id,r.body AS content,r.created_at,p.username,p.display_name,p.display_verified AS verified,p.is_official
  FROM profile_wall_replies r JOIN message m ON m.id=r.message_id
  JOIN d1_profiles_with_badges p ON p.id=r.author_id JOIN auth_accounts a ON a.id=p.user_id CROSS JOIN viewer v
  WHERE p.moderation_hidden_at IS NULL AND a.account_status='active'
    AND (p.is_private=0 OR v.id IN (r.author_id,m.profile_id) OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=v.id AND following_id=r.author_id))
    AND ${blocked('p.id', 'v.id')}
    AND ${blocked('p.id', 'm.profile_id')}
    AND ${blocked('p.id', 'm.author_id')}
)`;

export async function readWallReplies(db: NooklieD1, hash: string | null, messageId: string) {
  const row = await db.prepare(`${threadContext}
    SELECT (SELECT json_group_array(json_object('id',r.id,'parent_id',r.parent_id,'content',r.content,
      'author',json_object('username',r.username,'display_name',r.display_name,
        'verified',json(CASE WHEN r.verified THEN 'true' ELSE 'false' END),
        'is_official',json(CASE WHEN r.is_official THEN 'true' ELSE 'false' END))))
      FROM (SELECT * FROM visible_replies ORDER BY created_at,id LIMIT 300) r) AS comments
    FROM message`).bind(hash,messageId).first<{comments:string}>();
  return row ? JSON.parse(row.comments) : null;
}

export async function createWallReply(db: NooklieD1, hash: string, messageId: string,
  id: string, content: string, parentId: string | null) {
  return db.prepare(`${threadContext}
    INSERT INTO profile_wall_replies(id,message_id,author_id,body,parent_id)
    SELECT ?3,m.id,v.profile_id,?4,?5 FROM message m JOIN d1_social_actors v ON v.token_hash=?1
    WHERE NOT EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.target_user_id=v.user_id)
      AND (?5 IS NULL OR EXISTS (SELECT 1 FROM visible_replies WHERE id=?5))
    RETURNING id`).bind(hash,messageId,id,content,parentId).first<{id:string}>();
}
