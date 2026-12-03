import { chatCipherVersion, decodeChatBody, decryptChat, encodeChatBody, encryptChat } from '@/lib/chat/crypto';
import type { CardKind, Collection, Experiment, ExperimentState, HiddenStory, LabState, Letter, StudioCard, StudioDocument, Suggestion, SuggestionStatus } from '@/lib/community/nooklie-labs';
import type { D1Value, NooklieD1 } from './d1';
import { readerStoryDatabase } from './d1-reader-story-filter';

const actor = `WITH viewer AS (SELECT * FROM d1_social_actors WHERE token_hash=?1)`;
const user = '(SELECT user_id FROM viewer)';
const privateSuggestion = "s.status IN ('pending','declined')";
const studioFields = 'id,kind,title,body,event_date,image,source_id,target_id,relationship,revision';
const peer = 'CASE WHEN t.actor_id=t.initiator_id THEN t.recipient_id ELSE t.initiator_id END';
const availablePeer = `JOIN profiles p ON p.id=${peer}
  JOIN auth_accounts a ON a.id=p.user_id AND a.account_status='active' AND p.moderation_hidden_at IS NULL`;
const pilotMember = (account: string) => `(EXISTS(SELECT 1 FROM platform_admins WHERE user_id=${account})
  OR EXISTS(SELECT 1 FROM team_memberships tm
    JOIN team_roles tr ON tr.id=tm.role_id AND tr.department_id=tm.department_id
    JOIN departments d ON d.id=tm.department_id
    WHERE tm.user_id=${account} AND tm.status='active' AND tr.status='active' AND d.status='active'))`;
const accepted = "t.kind='direct' AND t.member_status='accepted' AND t.blocked=0";

export async function nooklieLabs(db: NooklieD1, hash: string) {
  const permissions = await db.prepare(`SELECT EXISTS(SELECT 1 FROM d1_mod_actor a WHERE a.token_hash=?1 AND a.is_root=1) AS owner,
    EXISTS(SELECT 1 FROM d1_community_triage_staff a WHERE a.token_hash=?1) AS staff,
    ${pilotMember('v.user_id')} AS pilot
    FROM d1_social_actors v WHERE token_hash=?1`).bind(hash).first<{ owner: number; staff: number; pilot: number }>();
  if (!permissions) return null;
  const owner = Boolean(permissions.owner);
  const staff = owner || Boolean(permissions.staff);
  const pilot = Boolean(permissions.pilot);

  async function rows<T>(query: string, ...values: D1Value[]) {
    const result = await db.prepare(query).bind(hash, ...values).all<T>();
    if (!result.success) throw Error('Unable to read Nooklie Labs');
    return result.results;
  }

  async function write(query: string, ...values: D1Value[]) {
    const result = await db.prepare(query).bind(hash, ...values).run();
    if (!result.success) throw Error('Unable to update Nooklie Labs');
    return result.meta.changes ?? 0;
  }

  async function state(): Promise<LabState> {
    const experiments = await rows<ExperimentState>(`${actor}
      SELECT e.experiment,e.released,(c.user_id IS NOT NULL AND (e.released=1 OR ?2=1)) AS enabled,
        f.rating,f.body AS feedback FROM nooklie_experiment_releases e CROSS JOIN viewer v
        LEFT JOIN nooklie_experiment_choices c ON c.experiment=e.experiment AND c.user_id=v.user_id
        LEFT JOIN nooklie_lab_feedback f ON f.experiment=e.experiment AND f.user_id=v.user_id
        WHERE e.released=1 OR ?2=1 OR c.user_id IS NOT NULL`, Number(pilot));
    return { experiments, staff, owner, pilot };
  }

  async function collection() {
    return (await rows<{ item: string }>(`${actor} SELECT item FROM nooklie_collectibles WHERE user_id=${user}`)).map(row => row.item);
  }

  return {
    state, staff,
    async enabled(experiment: Experiment) {
      return Boolean(await db.prepare(`${actor} SELECT 1 FROM nooklie_experiment_choices c
        JOIN nooklie_experiment_releases e USING(experiment) WHERE c.user_id=${user}
        AND c.experiment=?2 AND (e.released=1 OR ?3=1)`).bind(hash,experiment,Number(pilot)).first());
    },
    async choose(experiment: Experiment, enable: boolean) {
      const changed = enable
        ? await write(`${actor} INSERT INTO nooklie_experiment_choices(user_id,experiment)
          SELECT v.user_id,e.experiment FROM viewer v CROSS JOIN nooklie_experiment_releases e
          WHERE e.experiment=?2 AND (e.released=1 OR ?3=1)
          ON CONFLICT(user_id,experiment) DO UPDATE SET experiment=excluded.experiment`,experiment,Number(pilot))
        : await write(`${actor} DELETE FROM nooklie_experiment_choices WHERE user_id=${user} AND experiment=?2`,experiment);
      return !enable || changed === 1;
    },
    async release(experiment: Experiment, release: boolean) {
      return owner && Boolean(await write(`${actor} UPDATE nooklie_experiment_releases SET released=?3
        WHERE experiment=?2 AND EXISTS(SELECT 1 FROM d1_mod_actor WHERE token_hash=?1 AND is_root=1)`, experiment, Number(release)));
    },
    feedback(experiment: Experiment, rating: number, body: string) {
      return write(`${actor} INSERT INTO nooklie_lab_feedback(user_id,experiment,rating,body)
        SELECT user_id,?2,?3,?4 FROM viewer WHERE 1
        ON CONFLICT(user_id,experiment) DO UPDATE SET rating=excluded.rating,body=excluded.body,
        updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, experiment, rating, body);
    },
    reviews() {
      if (!staff) return [];
      return rows<{ experiment: Experiment; rating: number; body: string; updated_at: string }>(`${actor}
        SELECT experiment,rating,body,updated_at FROM nooklie_lab_feedback
        WHERE EXISTS(SELECT 1 FROM viewer) ORDER BY updated_at DESC LIMIT 100`);
    },
    suggestions(view: 'public' | 'mine' | 'queue', page: number, status: SuggestionStatus | null) {
      const visible = view === 'mine' ? 's.owner_id=v.user_id AND (?4 IS NULL OR s.status=?4)' :
        view === 'queue' ? '?2=1 AND s.status=coalesce(?4,\'pending\')' :
        `NOT (${privateSuggestion}) AND p.moderation_hidden_at IS NULL AND (?4 IS NULL OR s.status=?4)
          AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
            (b.blocker_id=v.profile_id AND b.blocked_id=p.id) OR (b.blocked_id=v.profile_id AND b.blocker_id=p.id))`;
      return rows<Suggestion>(`${actor} SELECT s.id,s.title,s.body,s.status,s.owner_id=v.user_id AS own,
        (SELECT count(*) FROM nooklie_suggestion_votes WHERE suggestion_id=s.id) AS votes,
        EXISTS(SELECT 1 FROM nooklie_suggestion_votes WHERE suggestion_id=s.id AND user_id=v.user_id) AS voted
        FROM nooklie_suggestions s CROSS JOIN viewer v JOIN profiles p ON p.user_id=s.owner_id
        JOIN auth_accounts a ON a.id=p.user_id
        WHERE (?2=1 OR a.account_status='active') AND (${visible})
        ORDER BY ${view === 'public' ? 'votes DESC,' : ''} s.created_at DESC,s.id LIMIT 21 OFFSET ?3`,
        Number(view === 'queue' && staff), page * 20, status);
    },
    suggest(title: string, body: string) {
      return write(`${actor} INSERT INTO nooklie_suggestions(id,owner_id,title,body)
        SELECT ?2, v.user_id,?3,?4 FROM viewer v
        WHERE (SELECT count(*) FROM nooklie_suggestions WHERE owner_id=v.user_id
          AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day'))<3`, crypto.randomUUID(),title,body);
    },
    classify(id: string, status: SuggestionStatus) {
      if (!staff) return 0;
      return write(`${actor} UPDATE nooklie_suggestions SET status=?3 WHERE id=?2 AND EXISTS(SELECT 1 FROM viewer)`, id,status);
    },
    async vote(id: string, vote: boolean) {
      if (!vote) {
        await write(`${actor} DELETE FROM nooklie_suggestion_votes WHERE suggestion_id=?2 AND user_id=${user}`,id);
        return true;
      }
      return Boolean(await write(`${actor} INSERT INTO nooklie_suggestion_votes(suggestion_id,user_id)
        SELECT s.id,v.user_id FROM nooklie_suggestions s CROSS JOIN viewer v
        JOIN profiles p ON p.user_id=s.owner_id JOIN auth_accounts a ON a.id=p.user_id
        WHERE s.id=?2 AND NOT (${privateSuggestion}) AND a.account_status='active' AND p.moderation_hidden_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
          (b.blocker_id=v.profile_id AND b.blocked_id=p.id) OR (b.blocked_id=v.profile_id AND b.blocker_id=p.id))
        ON CONFLICT(suggestion_id,user_id) DO UPDATE SET user_id=excluded.user_id`,id));
    },
    async hiddenStories() {
      const filtered = await readerStoryDatabase(db,hash);
      const result = await filtered.prepare(`${actor}, eligible AS (
        SELECT s.id,s.title,s.cover_url,s.cover_orientation,s.rating,p.username,s.author_id,
          (SELECT count(*) FROM (SELECT DISTINCT e.reader_id FROM story_daily_engagement e
            WHERE e.story_id=s.id AND e.activity_day>=date('now','-3 hours','-29 days') AND e.reader_id<>s.author_id
              AND (e.viewed=1 OR e.read=1) LIMIT 25)) AS reach
        FROM released_stories s JOIN profiles p ON p.id=s.author_id JOIN auth_accounts a ON a.id=p.user_id CROSS JOIN viewer v
        WHERE p.is_private=0 AND p.moderation_hidden_at IS NULL AND a.account_status='active'
          AND s.rating IN ('Livre','10','12','14','16') AND s.author_id<>v.profile_id
          AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
            (b.blocker_id=v.profile_id AND b.blocked_id=p.id) OR (b.blocked_id=v.profile_id AND b.blocker_id=p.id))
          AND NOT EXISTS(SELECT 1 FROM profile_mutes WHERE user_id=v.profile_id AND target_id=p.id)
      ), ranked AS (
        SELECT *,row_number() OVER(PARTITION BY author_id ORDER BY reach,random()) AS slot FROM eligible WHERE reach<25
      ) SELECT id,title,cover_url,cover_orientation,rating,username FROM ranked
        WHERE slot=1 ORDER BY random() LIMIT 24`).bind(hash).all<HiddenStory>();
      if (!result.success) throw Error('Unable to list overlooked stories');
      return result.results;
    },
    collection,
    async collectionDetails(): Promise<Collection> {
      const [owned, appearance, stickers] = await Promise.all([
        collection(),
        rows<{ frame: number; background: number }>(`${actor} SELECT frame,background FROM nooklie_collection_profile WHERE user_id=${user}`),
        rows<{ id: string; image_url: string }>(`${actor} SELECT id,image_url FROM user_stickers
          WHERE user_id=(SELECT profile_id FROM viewer) ORDER BY last_used_at DESC, id LIMIT 100`),
      ]);
      return { owned, frame: Boolean(appearance[0]?.frame), background: Boolean(appearance[0]?.background), stickers };
    },
    setAppearance(kind: 'frame' | 'background', enabled: boolean) {
      const item = kind === 'frame' ? 'ring' : 'sky';
      return write(`${actor} INSERT INTO nooklie_collection_profile (user_id,${kind})
        SELECT v.user_id,?2 FROM viewer v WHERE (?2=0 OR EXISTS(
          SELECT 1 FROM nooklie_collectibles WHERE user_id=v.user_id AND item=?3))
        ON CONFLICT(user_id) DO UPDATE SET ${kind}=excluded.${kind}`, Number(enabled), item);
    },
    letterPreferences(receive: boolean) {
      return receive ? write(`${actor} INSERT OR IGNORE INTO nooklie_letter_preferences SELECT user_id FROM viewer`)
        : write(`${actor} DELETE FROM nooklie_letter_preferences WHERE user_id=${user}`);
    },
    async letters() {
      const [letters, recipients, preference] = await Promise.all([
        rows<Omit<Letter, 'body'> & {body_cipher: string}>(`SELECT m.id,m.thread_id,p.username,m.sender_id=t.actor_id AS outgoing,
          m.created_at,m.body_cipher,l.paper,l.seal,l.envelope FROM d1_chat_access t ${availablePeer}
          JOIN chat_messages m ON m.thread_id=t.id JOIN nooklie_letters l ON l.message_id=m.id
          WHERE t.token_hash=?1 AND ${accepted} AND m.revoked_at IS NULL AND m.cipher_version=?2
          ORDER BY m.created_at DESC,m.id LIMIT 50`, chatCipherVersion()),
        rows<{ id: string; username: string }>(`SELECT t.id,p.username FROM d1_chat_access t ${availablePeer}
          JOIN nooklie_letter_preferences r ON r.user_id=p.user_id
          JOIN nooklie_experiment_choices c ON c.user_id=p.user_id AND c.experiment='letters'
          JOIN nooklie_experiment_releases e ON e.experiment=c.experiment
          WHERE t.token_hash=?1 AND ${accepted}
          AND (e.released=1 OR ?2=1)
          AND (e.released=1 OR ${pilotMember('p.user_id')})
          ORDER BY p.username LIMIT 100`, Number(pilot)),
        rows<{ receive: number }>(`${actor} SELECT EXISTS(SELECT 1 FROM nooklie_letter_preferences WHERE user_id=${user}) AS receive FROM viewer`),
      ]);
      return { letters: letters.map(({body_cipher,...letter}) => ({ ...letter,
        body: decryptChat(decodeChatBody(body_cipher), `${letter.thread_id}:${letter.id}:body`).toString('utf8'),
      })), recipients, receive: Boolean(preference[0]?.receive) };
    },
    async sendLetter(thread: string, body: string, paper: Letter['paper'], seal: Letter['seal'], envelope: Letter['envelope']) {
      const id = crypto.randomUUID();
      const cipher = encodeChatBody(encryptChat(Buffer.from(body), `${thread}:${id}:body`));
      const result = await db.batch([
        db.prepare(`INSERT INTO chat_messages(id,thread_id,sender_id,body_cipher,cipher_version)
          SELECT ?3,t.id,t.actor_id,?4,?5 FROM d1_chat_access t ${availablePeer}
          JOIN nooklie_letter_preferences r ON r.user_id=p.user_id
          JOIN nooklie_experiment_choices c ON c.user_id=p.user_id AND c.experiment='letters'
          JOIN nooklie_experiment_releases e ON e.experiment=c.experiment
          JOIN d1_social_actors v ON v.token_hash=t.token_hash
          WHERE t.token_hash=?1 AND t.id=?2 AND ${accepted}
          AND EXISTS(SELECT 1 FROM nooklie_experiment_choices WHERE user_id=v.user_id AND experiment='letters')
          AND (e.released=1 OR ?9=1)
          AND (e.released=1 OR ${pilotMember('p.user_id')})
          AND (?6='linen' OR EXISTS(SELECT 1 FROM nooklie_collectibles WHERE user_id=v.user_id AND item=?6))
          AND (?7='cloud' OR EXISTS(SELECT 1 FROM nooklie_collectibles WHERE user_id=v.user_id AND item=?7))
          AND (?8='classic' OR EXISTS(SELECT 1 FROM nooklie_collectibles WHERE user_id=v.user_id AND item=?8))
          AND (SELECT count(*) FROM chat_messages m JOIN nooklie_letters l ON l.message_id=m.id
            WHERE m.sender_id=t.actor_id AND m.created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day'))<10`)
          .bind(hash,thread,id,cipher,chatCipherVersion(),paper,seal,envelope,Number(pilot)),
        db.prepare(`INSERT INTO nooklie_letters SELECT id,?2,?3,?4 FROM chat_messages WHERE id=?1`).bind(id,paper,seal,envelope),
      ]);
      if (result.some(item => !item.success)) throw Error('Unable to send letter');
      return Boolean(result[0].meta.changes);
    },
    documents() {
      return rows<StudioDocument>(`${actor} SELECT id,title FROM nookdocs_documents
        WHERE owner_id=${user} AND archived=0 ORDER BY updated_at DESC,id`);
    },
    async cards(document: string) {
      const found = await rows<StudioDocument>(`${actor} SELECT id,title FROM nookdocs_documents
        WHERE id=?2 AND owner_id=${user} AND archived=0`, document);
      if (!found.length) return null;
      return rows<StudioCard>(`${actor} SELECT ${studioFields} FROM nooklie_studio_cards c
        WHERE c.document_id=?2 AND EXISTS(SELECT 1 FROM nookdocs_documents WHERE id=?2 AND owner_id=${user} AND archived=0)
        ORDER BY event_date IS NULL,event_date,title COLLATE NOCASE,id`, document);
    },
    putCard(document: string, id: string, kind: CardKind, revision: number, title: string, body: string,
      date: string | null, image: string | null, source: string | null, target: string | null, relation: string | null) {
      return write(`WITH RECURSIVE viewer AS (SELECT * FROM d1_social_actors WHERE token_hash=?1), descendants(id) AS (
          SELECT ?10 UNION SELECT c.target_id FROM nooklie_studio_cards c JOIN descendants d ON d.id=c.source_id
          WHERE c.document_id=?2 AND c.relationship='parent' AND c.id<>?3 AND ?11='parent'
        )
        INSERT INTO nooklie_studio_cards(id,document_id,kind,title,body,event_date,image,source_id,target_id,relationship)
        SELECT ?3,d.id,?4,?6,?7,?8,?9,?12,?10,?11 FROM nookdocs_documents d WHERE d.id=?2 AND d.owner_id=${user} AND d.archived=0
        AND (?5>0 AND EXISTS(SELECT 1 FROM nooklie_studio_cards WHERE id=?3 AND document_id=?2 AND kind=?4 AND revision=?5)
          OR ?5=0 AND (SELECT count(*) FROM nooklie_studio_cards WHERE document_id=?2)<150)
        AND (?4<>'relationship' OR (
          (SELECT count(*) FROM nooklie_studio_cards WHERE document_id=?2 AND kind='character' AND id IN (?12,?10))=2
          AND (?11<>'parent' OR (NOT EXISTS(SELECT 1 FROM descendants WHERE id=?12)
            AND NOT EXISTS(SELECT 1 FROM nooklie_studio_cards WHERE relationship='parent' AND source_id=?12 AND target_id=?10 AND id<>?3)))
        ))
        ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,event_date=excluded.event_date,image=excluded.image,
          source_id=excluded.source_id,target_id=excluded.target_id,relationship=excluded.relationship,revision=nooklie_studio_cards.revision+1
        WHERE nooklie_studio_cards.document_id=?2 AND nooklie_studio_cards.kind=?4 AND nooklie_studio_cards.revision=?5`,
        document,id,kind,revision,title,body,date,image,target,relation,source);
    },
    removeCard(document: string, id: string, revision: number) {
      return write(`${actor} DELETE FROM nooklie_studio_cards WHERE document_id=?2 AND id=?3 AND revision=?4
        AND EXISTS(SELECT 1 FROM nookdocs_documents WHERE id=?2 AND owner_id=${user} AND archived=0)`, document,id,revision);
    },
  };
}
