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
    p.username,p.display_name,p.avatar_url,p.verified,p.is_official
    FROM profile_wall_messages m JOIN profiles p ON p.id=m.author_id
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
      (SELECT verified FROM profiles WHERE id=author_id) AS verified,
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
