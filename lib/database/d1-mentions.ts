import { mentionPattern } from '../social/mentions';
import type { NooklieD1 } from './d1';

export async function notifyFeedMentions(
  db: NooklieD1, hash: string, text: string, postId: string, replyId?: string,
) {
  return notifyMentions(db, { hash }, text, postId, replyId);
}

export async function notifyApprovedFeedMentions(db: NooklieD1, profile: string, text: string, postId: string, replyId?: string) {
  return notifyMentions(db, { profile }, text, postId, replyId);
}

async function notifyMentions(db: NooklieD1, sender: { hash: string } | { profile: string }, text: string, postId: string, replyId?: string) {
  const bySession = "hash" in sender;
  const usernames = [...new Set([...text.matchAll(new RegExp(mentionPattern.source, 'gu'))]
    .filter(match => !/https?:\/\/[^\s<>]*$/i.test(text.slice(0, match.index)))
    .map(match => match[0].slice(1).toLowerCase()))].slice(0, 20);
  if (!usernames.length) return;
  const query = new URLSearchParams({ post: postId });
  if (replyId) query.set('reply', replyId);
  // The destination applies the same visibility checks when the recipient opens it.
  try {
    const result = await db.prepare(`INSERT INTO user_notifications(id,user_id,notification_type,title,href,source_key,actor_id)
      SELECT lower(hex(randomblob(16))),recipient.user_id,'nook_post_mention','Você foi mencionada no Nooklie',?4,
        'mention:' || ?5, sender.profile_id
      FROM ${bySession ? 'd1_social_actors' : '(SELECT id AS profile_id,user_id FROM profiles WHERE moderation_hidden_at IS NULL)'} sender
      JOIN profiles recipient ON recipient.username IN (SELECT value FROM json_each(?2))
      JOIN auth_accounts account ON account.id=recipient.user_id AND account.account_status='active'
      JOIN nook_posts post ON post.id=?3
      JOIN profiles author ON author.id=post.user_id
      WHERE sender.${bySession ? 'token_hash' : 'profile_id'}=?1 AND sender.user_id<>recipient.user_id
        AND (post.user_id=sender.profile_id OR EXISTS (
          SELECT 1 FROM nook_comments reply WHERE reply.id=?5 AND reply.post_id=post.id AND reply.author_id=sender.profile_id
        ))
        AND recipient.moderation_hidden_at IS NULL AND post.moderation_hidden_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id IN (sender.profile_id,author.id)
          AND p.is_private=1 AND NOT EXISTS(SELECT 1 FROM follows f WHERE f.following_id=p.id AND f.follower_id=recipient.id))
        AND NOT EXISTS (SELECT 1 FROM chat_blocks b WHERE
          (b.blocker_id IN (sender.profile_id,author.id) AND b.blocked_id=recipient.id)
          OR (b.blocked_id IN (sender.profile_id,author.id) AND b.blocker_id=recipient.id))
        AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'
      ON CONFLICT DO NOTHING`)
      .bind(bySession ? sender.hash : sender.profile, JSON.stringify(usernames), postId, '/feed?' + query, replyId ?? postId).run();
    if (!result.success) throw Error('Mention notification failed');
  } catch (error) {
    console.error('Unable to notify feed mentions', error);
  }
}
