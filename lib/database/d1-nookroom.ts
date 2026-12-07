import { monthlyWindow } from '../community/entre-nooks.ts';
import { missions, restoreDecoration, type Decor, type MissionId, type RoomCover, type RoomState } from '../community/nookroom.ts';
import type { NooklieD1 } from './d1.ts';

const viewer = 'viewer AS (SELECT user_id,profile_id FROM d1_social_actors WHERE token_hash=?1)';
const totals = `WITH ${viewer}, totals AS (
  SELECT v.user_id,
    (SELECT count(DISTINCT e.story_id) FROM story_daily_engagement e JOIN released_stories s ON s.id=e.story_id
     WHERE e.reader_id=v.profile_id AND s.author_id<>v.profile_id AND e.read=1
       AND e.activity_day>=?3 AND e.activity_day<?4) AS read,
    (SELECT count(DISTINCT i.story_id) FROM reading_lists l JOIN reading_list_items i ON i.list_id=l.id
     JOIN released_stories s ON s.id=i.story_id WHERE l.user_id=v.profile_id AND s.author_id<>v.profile_id
       AND julianday(i.added_at)>=julianday(?5) AND julianday(i.added_at)<julianday(?6)) AS save,
    (SELECT count(*) FROM released_stories s JOIN chapters c ON c.story_id=s.id
     WHERE s.author_id=v.profile_id AND c.published=1
       AND julianday(coalesce(c.original_published_at,c.created_at))>=julianday(?5)
       AND julianday(coalesce(c.original_published_at,c.created_at))<julianday(?6)) AS write,
    (SELECT count(DISTINCT e.activity_day) FROM story_daily_engagement e JOIN released_stories s ON s.id=e.story_id
     WHERE e.reader_id=v.profile_id AND s.author_id<>v.profile_id AND e.read=1
       AND e.activity_day>=?3 AND e.activity_day<?4) AS reading_days,
    (SELECT count(*) FROM chapter_likes l JOIN chapters c ON c.id=l.chapter_id AND c.published=1
     JOIN released_stories s ON s.id=c.story_id JOIN profiles p ON p.user_id=v.user_id
     WHERE l.user_id IN (v.user_id,p.id) AND s.author_id<>v.profile_id
       AND julianday(l.created_at)>=julianday(?5) AND julianday(l.created_at)<julianday(?6)) AS votes,
    (SELECT count(*) FROM nookroom_invitation_visits i WHERE i.owner_id=v.user_id AND i.month=?2) AS invite
  FROM viewer v
)`;

export async function d1Nookroom(db: NooklieD1, hash: string) {
  const actor = await db.prepare(`WITH ${viewer} SELECT user_id FROM viewer`).bind(hash).first<{ user_id: string }>();
  if (!actor) return null;
  const month = monthlyWindow(null);
  if (!month) throw Error('Invalid mission month');
  const dates = [hash, month.key, month.startDay, month.nextDay, month.start, month.end] as const;

  async function claims() {
    const result = await db.prepare(`WITH ${viewer}
      SELECT month,mission FROM nookroom_claims WHERE owner_id=(SELECT user_id FROM viewer)
      ORDER BY month DESC,mission`).bind(hash).all<{ month: string; mission: MissionId }>();
    if (!result.success) throw Error('Cannot read NookRoom claims');
    return result.results;
  }

  return {
    async state(): Promise<RoomState> {
      const roomQuery = `SELECT invitation,decor,revision FROM nookrooms
        WHERE owner_id=(SELECT user_id FROM d1_social_actors WHERE token_hash=?1)`;
      let room = await db.prepare(roomQuery).bind(hash).first<{ invitation: string; decor: string; revision: number }>();
      if (!room) {
        await db.prepare(`WITH ${viewer}
          INSERT OR IGNORE INTO nookrooms(owner_id,invitation) SELECT user_id,?2 FROM viewer`)
          .bind(hash, crypto.randomUUID()).run();
        room = await db.prepare(roomQuery).bind(hash).first();
      }
      if (!room) throw Error('Cannot open NookRoom');
      const saved: Decor = JSON.parse(room.decor);
      const [progress, records, covers] = await Promise.all([
        db.prepare(`${totals} SELECT read,save,write,invite,reading_days,votes FROM totals`).bind(...dates).first<RoomState['progress']>(),
        claims(),
        db.prepare(`WITH ${viewer} SELECT s.id,s.title,s.cover_url FROM released_stories s
          JOIN viewer v ON v.profile_id=s.author_id WHERE length(s.cover_url)>0
          ORDER BY s.id=?2 DESC,s.updated_at DESC LIMIT 60`).bind(hash, saved.bookArt ?? '').all<RoomCover>(),
      ]);
      if (!progress || !covers.success) throw Error('Cannot read NookRoom progress');
      const unlocked = [...new Set(records.map(record => record.mission))];
      const unlocks = { unlocked, rescueCount: records.length };
      const decor = restoreDecoration(saved, unlocks);
      if (covers.results.some(cover => cover.id === saved.bookArt)) decor.bookArt = saved.bookArt;
      const counts = new Map<string, number>();
      for (const claim of records) counts.set(claim.month, (counts.get(claim.month) ?? 0) + 1);
      return {
        revision: room.revision, invitation: room.invitation, month: month.key, progress,
        decor, covers: covers.results,
        claimed: records.filter(record => record.month === month.key).map(record => record.mission),
        ...unlocks, keepsakes: [...counts].filter(([, count]) => count >= 2).map(([key]) => key),
      };
    },
    async save(decor: Decor, revision: number) {
      const result = await db.prepare(`WITH ${viewer} UPDATE nookrooms SET decor=?2,revision=revision+1
        WHERE owner_id=(SELECT user_id FROM viewer) AND revision=?3 AND (?4 IS NULL OR EXISTS(
          SELECT 1 FROM released_stories s JOIN viewer v ON v.profile_id=s.author_id
          WHERE s.id=?4 AND length(s.cover_url)>0))`)
        .bind(hash, JSON.stringify(decor), revision, decor.bookArt ?? null).run();
      return result.success && result.meta.changes === 1;
    },
    async unlocks() {
      const records = await claims();
      return { unlocked: [...new Set(records.map(record => record.mission))], rescueCount: records.length };
    },
    async claim(id: MissionId, expectedMonth: string) {
      const mission = missions.find(option => option.id === id);
      if (!mission || expectedMonth !== month.key) return false;
      const result = await db.prepare(`${totals}
        INSERT OR IGNORE INTO nookroom_claims(owner_id,month,mission)
        SELECT user_id,?2,?7 FROM totals WHERE "${mission.id}">=?8`)
        .bind(...dates, mission.id, mission.goal).run();
      if (!result.success) throw Error('Cannot claim NookRoom reward');
      if (result.meta.changes === 1) return true;
      return Boolean(await db.prepare(`WITH ${viewer} SELECT 1 FROM nookroom_claims
        WHERE owner_id=(SELECT user_id FROM viewer) AND month=?2 AND mission=?3`).bind(hash, month.key, id).first());
    },
    async visit(token: string) {
      const result = await db.prepare(`WITH ${viewer}
        INSERT OR IGNORE INTO nookroom_invitation_visits(owner_id,month,visitor_id)
        SELECT r.owner_id,?3,v.user_id FROM nookrooms r CROSS JOIN viewer v
        JOIN auth_accounts a ON a.id=r.owner_id AND a.account_status='active'
        JOIN profiles p ON p.user_id=r.owner_id AND p.moderation_hidden_at IS NULL
        WHERE r.invitation=?2 AND r.owner_id<>v.user_id AND NOT EXISTS (
          SELECT 1 FROM chat_blocks b WHERE (b.blocker_id=p.id AND b.blocked_id=v.profile_id)
            OR (b.blocked_id=p.id AND b.blocker_id=v.profile_id))`).bind(hash, token, month.key).run();
      if (!result.success) throw Error('Cannot register NookRoom invitation');
    },
  };
}
