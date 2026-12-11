import { monthlyWindow, weeklyQuestion, type ChapterUpdate, type CirclePerson, type Message, type Person, type Room, type Story } from '../community/entre-nooks';
import type { D1Value, NooklieD1 } from './d1';

const canManageWeek = `(EXISTS(SELECT 1 FROM platform_admins p WHERE p.user_id=v.user_id)
  OR EXISTS(SELECT 1 FROM team_memberships m
    JOIN departments d ON d.id=m.department_id AND d.slug='comunidade' AND d.status='active'
    JOIN team_roles r ON r.id=m.role_id AND r.department_id=d.id AND r.status='active'
    WHERE m.user_id=v.user_id AND m.status='active'))`;

const viewer = `viewer AS (SELECT * FROM d1_social_actors WHERE token_hash=?1)`;
const visible = `WITH ${viewer}, people AS NOT MATERIALIZED (
  SELECT p.id,p.username,p.display_name,p.avatar_url,p.is_private FROM profiles p
  JOIN auth_accounts a ON a.id=p.user_id CROSS JOIN viewer v
  WHERE p.moderation_hidden_at IS NULL AND a.account_status='active'
    AND (p.is_private=0 OR p.id=v.profile_id OR EXISTS (
      SELECT 1 FROM follows WHERE follower_id=v.profile_id AND following_id=p.id
    ))
    AND NOT EXISTS (SELECT 1 FROM chat_blocks b WHERE
      (b.blocker_id=v.profile_id AND b.blocked_id=p.id) OR (b.blocked_id=v.profile_id AND b.blocker_id=p.id))
    AND NOT EXISTS (SELECT 1 FROM profile_mutes WHERE user_id=v.profile_id AND target_id=p.id)
), books AS NOT MATERIALIZED (
  SELECT s.* FROM released_stories s JOIN people p ON p.id=s.author_id CROSS JOIN viewer v
  WHERE ((s.work_has_ai=0 AND s.cover_has_ai=0)
    OR NOT EXISTS (SELECT 1 FROM reader_ai_filters WHERE user_id=v.user_id))
), rooms AS NOT MATERIALIZED (
  SELECT r.*, p.username, s.title AS story_title,s.cover_url AS story_cover,s.cover_orientation AS story_orientation
  FROM entre_nooks_rooms r JOIN people p ON p.id=r.owner_id
  LEFT JOIN books s ON s.id=r.story_id WHERE r.story_id IS NULL OR s.id IS NOT NULL
)`;
const roomColumns = `r.id,r.kind,r.title,r.body,r.story_id,r.story_title,r.story_cover,r.story_orientation,r.ends_at,r.username,
  EXISTS(SELECT 1 FROM entre_nooks_members WHERE room_id=r.id AND profile_id=v.profile_id) AS joined,
  (r.owner_id=v.profile_id) AS owner,
  (r.ends_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) AS active,
  (SELECT count(*) FROM entre_nooks_members m JOIN people p ON p.id=m.profile_id WHERE m.room_id=r.id) AS members`;

export function entreNooks(db: NooklieD1, hash: string) {
  async function rows<T>(sql: string, ...parameters: D1Value[]) {
    const result = await db.prepare(sql).bind(hash, ...parameters).all<T>();
    if (!result.success) throw Error('Entre Nooks query failed');
    return result.results;
  }

  async function messages(roomId: string | null, week: string | null, chapterId: string | null = null) {
    return rows<Message>(`${visible}
      SELECT m.id,m.body,p.username,p.display_name,c.title AS chapter_title,rp.username AS reply_username
      FROM entre_nooks_messages m JOIN people p ON p.id=m.profile_id
      LEFT JOIN chapters c ON c.id=m.chapter_id AND c.published=1
      LEFT JOIN entre_nooks_messages parent ON parent.id=m.reply_id
      LEFT JOIN people rp ON rp.id=parent.profile_id
      WHERE m.room_id IS ?2 AND m.week IS ?3 AND m.chapter_id IS ?4
        AND (?2 IS NULL OR EXISTS (SELECT 1 FROM rooms WHERE id=?2))
        AND (?4 IS NULL OR c.id IS NOT NULL)
      ORDER BY m.created_at DESC,m.id DESC LIMIT 60`, roomId, week, chapterId);
  }

  return {
    async writingGoal(period: NonNullable<ReturnType<typeof monthlyWindow>>) {
      const [goal] = await rows<{ words_goal: number; words_written: number; stories_goal: number; stories_published: number }>(`WITH ${viewer}
        SELECT coalesce(g.words_goal,0) AS words_goal,coalesce(g.words_written,0) AS words_written,
          coalesce(g.stories_goal,0) AS stories_goal,
          (SELECT count(*) FROM released_stories s WHERE s.author_id=v.profile_id AND
            (SELECT min(julianday(coalesce(c.original_published_at,c.created_at))) FROM chapters c
             WHERE c.story_id=s.id AND c.published=1) >= julianday(?3) AND
            (SELECT min(julianday(coalesce(c.original_published_at,c.created_at))) FROM chapters c
             WHERE c.story_id=s.id AND c.published=1) < julianday(?4)) AS stories_published
        FROM viewer v LEFT JOIN monthly_writing_goals g ON g.user_id=v.user_id AND g.month=?2`,
        period.key, period.start, period.end);
      return goal;
    },
    async saveWritingGoal(month: string, wordsGoal: number, wordsWritten: number, storiesGoal: number) {
      const result = await db.prepare(`WITH ${viewer}
        INSERT INTO monthly_writing_goals(user_id,month,words_goal,words_written,stories_goal)
        SELECT user_id,?2,?3,?4,?5 FROM viewer WHERE 1
        ON CONFLICT(user_id,month) DO UPDATE SET words_goal=excluded.words_goal,
          words_written=excluded.words_written,stories_goal=excluded.stories_goal`)
        .bind(hash,month,wordsGoal,wordsWritten,storiesGoal).run();
      return result.success && result.meta.changes === 1;
    },
    async monthly(period: NonNullable<ReturnType<typeof monthlyWindow>>) {
      const [stats, updates, circle, thanks] = await Promise.all([
        rows<{stories:number;days:number;favorites:number;chapters:number}>(`${visible}
          SELECT count(DISTINCT e.story_id) AS stories,count(DISTINCT e.activity_day) AS days,
          (SELECT count(*) FROM chapter_favorites f WHERE f.user_id=v.profile_id
             AND julianday(f.created_at)>=julianday(?4) AND julianday(f.created_at)<julianday(?5)) AS favorites,
          (SELECT count(*) FROM released_stories s JOIN chapters c ON c.story_id=s.id
             WHERE s.author_id=v.profile_id AND c.published=1
             AND julianday(coalesce(c.republished_at,c.original_published_at,c.created_at))>=julianday(?4)
             AND julianday(coalesce(c.republished_at,c.original_published_at,c.created_at))<julianday(?5)) AS chapters
          FROM viewer v LEFT JOIN story_daily_engagement e ON e.reader_id=v.profile_id
             AND e.read=1 AND e.activity_day>=?2 AND e.activity_day<?3`, period.startDay, period.nextDay, period.start, period.end),
        rows<ChapterUpdate>(`${visible} SELECT c.id,c.title,s.title AS story_title,
          coalesce(c.republished_at,c.original_published_at,c.created_at) AS published_at
          FROM viewer v JOIN released_stories s ON s.author_id=v.profile_id JOIN chapters c ON c.story_id=s.id
          WHERE c.published=1 AND julianday(published_at)>=julianday(?2) AND julianday(published_at)<julianday(?3)
          ORDER BY julianday(published_at) DESC,c.id`, period.start,period.end),
        rows<CirclePerson>(`${visible}, events AS (
          SELECT c.author_id AS profile_id,c.created_at,'Respondeu a uma publicação sua' AS reason
          FROM viewer v JOIN nook_posts n ON n.user_id=v.profile_id JOIN nook_comments c ON c.post_id=n.id
          WHERE n.moderation_hidden_at IS NULL
          UNION ALL
          SELECT r.user_id,r.created_at,'Reagiu a uma publicação sua'
          FROM viewer v JOIN nook_posts n ON n.user_id=v.profile_id JOIN nook_post_reactions r ON r.post_id=n.id
          WHERE n.moderation_hidden_at IS NULL
          UNION ALL
          SELECT c.user_id,c.created_at,'Comentou em um capítulo seu'
          FROM viewer v JOIN released_stories s ON s.author_id=v.profile_id JOIN chapters ch ON ch.story_id=s.id
          JOIN comments c ON c.chapter_id=ch.id WHERE ch.published=1
        ), ranked AS (
          SELECT e.*,row_number() OVER(PARTITION BY e.profile_id ORDER BY julianday(e.created_at) DESC,e.reason) AS position
          FROM events e JOIN people p ON p.id=e.profile_id CROSS JOIN viewer v
          WHERE p.is_private=0 AND e.profile_id<>v.profile_id AND julianday(e.created_at)>=julianday(?2) AND julianday(e.created_at)<julianday(?3)
        )
        SELECT p.id,p.username,p.display_name,p.avatar_url, r.reason FROM ranked r JOIN people p ON p.id=r.profile_id
        WHERE r.position=1 ORDER BY julianday(r.created_at) DESC,p.id LIMIT 8`, period.start,period.end),
        rows<{id:string;title:string;body:string;person_json:string}>(`${visible}
          SELECT c.id,s.title,substr(c.body,1,280) AS body,
            json_object('id',p.id,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url) AS person_json
          FROM viewer v JOIN released_stories s ON s.author_id=v.profile_id JOIN chapters ch ON ch.story_id=s.id
          JOIN comments c ON c.chapter_id=ch.id JOIN people p ON p.id=c.user_id
          WHERE ch.published=1 AND p.id<>v.profile_id
            AND julianday(c.created_at)>=julianday(?2) AND julianday(c.created_at)<julianday(?3)
          ORDER BY julianday(c.created_at) DESC,c.id LIMIT 15`, period.start,period.end),
      ]);
      return {
        stats: stats[0], updates, circle,
        thanks: thanks.map(({person_json, ...item}) => ({...item, person: JSON.parse(person_json) as Person})),
      };
    },
    common() {
      return rows<Person & {story_id:string; story_title:string}>(`${visible}
        SELECT DISTINCT p.id,p.username,p.display_name,p.avatar_url,s.id AS story_id,s.title AS story_title
        FROM viewer v JOIN nookview_entries own ON own.profile_id=v.profile_id AND own.favorite=1
        JOIN books s ON s.id=own.story_id
        JOIN nookview_entries f ON f.story_id=s.id AND f.favorite=1 AND f.is_public=1
        JOIN people p ON p.id=f.profile_id AND p.is_private=0
        WHERE p.id<>v.profile_id ORDER BY f.updated_at DESC,p.id LIMIT 24`);
    },
    stories(query: string, own: boolean) {
      return rows<Story>(`${visible}
        SELECT s.id,s.title,s.cover_url,s.cover_orientation FROM books s CROSS JOIN viewer v
        WHERE instr(lower(s.title), lower(?2))>0 AND (?3=0 OR s.author_id=v.profile_id)
        ORDER BY s.updated_at DESC,s.id LIMIT 16`, query, Number(own));
    },
    async week() {
      const topic = weeklyQuestion();
      const [thread, settings] = await Promise.all([
        messages(null, topic.monday),
        db.prepare(`WITH ${viewer}
          SELECT q.question,${canManageWeek} AS can_manage FROM viewer v
          LEFT JOIN entre_nooks_weekly_questions q ON q.week_start=?2`)
          .bind(hash,topic.monday).first<{question:string|null;can_manage:number}>(),
      ]);
      return {...topic, question:settings?.question ?? topic.question,
        canManage:Boolean(settings?.can_manage), messages:thread};
    },
    async saveWeek(week: string, question: string) {
      const result = await db.prepare(`WITH ${viewer}
        INSERT INTO entre_nooks_weekly_questions(week_start,question,updated_by)
        SELECT ?2,?3,v.user_id FROM viewer v WHERE ${canManageWeek}
        ON CONFLICT(week_start) DO UPDATE SET question=excluded.question,updated_by=excluded.updated_by,
          updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
        RETURNING week_start`).bind(hash,week,question).first();
      return Boolean(result);
    },
    rooms(kind: Room['kind']) {
      return rows<Room>(`${visible} SELECT ${roomColumns} FROM rooms r CROSS JOIN viewer v
        WHERE r.kind=?2 AND (r.ends_at>?3 OR r.owner_id=v.profile_id OR EXISTS (
          SELECT 1 FROM entre_nooks_members WHERE room_id=r.id AND profile_id=v.profile_id
        )) ORDER BY (r.ends_at>?3) DESC,r.created_at DESC,r.id LIMIT 30`, kind,new Date().toISOString());
    },
    async room(id: string, chapterId: string | null) {
      const [room] = await rows<Room>(`${visible} SELECT ${roomColumns}
        FROM rooms r CROSS JOIN viewer v WHERE r.id=?2`, id);
      if (!room) return null;
      const [thread, chapters] = await Promise.all([
        messages(id, null, chapterId),
        room.kind === 'club' ? rows<{id:string;title:string}>(`WITH ${viewer}
          SELECT c.id,c.title FROM chapters c CROSS JOIN viewer
          WHERE c.story_id=?2 AND c.published=1 ORDER BY c.chapter_number,c.id`, room.story_id) : [],
      ]);
      return {room, messages: thread, chapters};
    },
    async create(kind: Room['kind'], title: string, body: string, storyId: string | null, duration: number) {
      const now = new Date();
      const id = crypto.randomUUID();
      const endsAt = new Date(now.getTime() + duration * 60_000).toISOString();
      const result = await db.batch([
        db.prepare(`${visible} INSERT INTO entre_nooks_rooms(id,kind,owner_id,story_id,title,body,ends_at,created_at)
          SELECT ?2,?3,v.profile_id,?4,?5,?6,?7,?8 FROM viewer v
          WHERE (?4 IS NULL OR EXISTS (SELECT 1 FROM books s WHERE s.id=?4 AND (?3<>'review' OR s.author_id=v.profile_id)))
            AND (SELECT count(*) FROM entre_nooks_rooms WHERE owner_id=v.profile_id AND created_at>=?9)<8`)
          .bind(hash,id,kind,storyId,title,body,endsAt,now.toISOString(),new Date(now.getTime()-86_400_000).toISOString()),
        db.prepare(`INSERT INTO entre_nooks_members(room_id,profile_id)
          SELECT id,owner_id FROM entre_nooks_rooms WHERE id=?`).bind(id),
      ]);
      return result[0].meta.changes ? id : null;
    },
    async join(roomId: string, join: boolean) {
      const statement = join
        ? db.prepare(`${visible} INSERT OR IGNORE INTO entre_nooks_members(room_id,profile_id)
          SELECT r.id,v.profile_id FROM rooms r CROSS JOIN viewer v WHERE r.id=?2 AND r.ends_at>?3`)
          .bind(hash,roomId,new Date().toISOString())
        : db.prepare(`WITH ${viewer} DELETE FROM entre_nooks_members
          WHERE room_id=?2 AND profile_id=(SELECT profile_id FROM viewer)
            AND NOT EXISTS (SELECT 1 FROM entre_nooks_rooms WHERE id=?2 AND owner_id=(SELECT profile_id FROM viewer))`)
          .bind(hash,roomId);
      return (await statement.run()).success;
    },
    async say(roomId: string | null, body: string, chapterId: string | null, replyId: string | null) {
      const now = new Date().toISOString();
      const week = roomId ? null : weeklyQuestion().monday;
      const result = await db.prepare(`${visible}
        INSERT INTO entre_nooks_messages(id,room_id,week,profile_id,body,chapter_id,reply_id,created_at)
        SELECT ?2,?3,?4,v.profile_id,?5,?6,?7,?8 FROM viewer v
        WHERE (?3 IS NULL OR EXISTS (
          SELECT 1 FROM rooms r JOIN entre_nooks_members m ON m.room_id=r.id AND m.profile_id=v.profile_id
          WHERE r.id=?3 AND (r.ends_at>?8 OR r.kind='sprint')
            AND (?6 IS NULL OR (r.kind='club' AND EXISTS (
              SELECT 1 FROM chapters c WHERE c.id=?6 AND c.story_id=r.story_id AND c.published=1
            )))
        )) AND (?7 IS NULL OR EXISTS (
          SELECT 1 FROM entre_nooks_messages parent JOIN people p ON p.id=parent.profile_id
          WHERE parent.id=?7 AND parent.room_id IS ?3 AND parent.week IS ?4 AND parent.chapter_id IS ?6
        )) AND (SELECT count(*) FROM entre_nooks_messages WHERE profile_id=v.profile_id AND created_at>=?9)<12`)
        .bind(hash, crypto.randomUUID(), roomId, week, body, chapterId, replyId, now, new Date(Date.now()-60_000).toISOString()).run();
      return Boolean(result.meta.changes);
    },
  };
}
