import { d1ShareableStory, feedVisibility } from '../database/d1-feed.ts';
import type { D1Value, NooklieD1 } from '../database/d1';
import type { Draft } from './server';

export type Access = { user_id: string; can_decide: number; can_escalated: number; can_configure: number };
export const staffAccess = (db: NooklieD1, hash: string) =>
  db.prepare('SELECT user_id,can_decide,can_escalated,can_configure FROM d1_nookcare_staff WHERE token_hash=?')
    .bind(hash).first<Access>();

type StoredCase = { id: string; content_id: string; author_id: string; status: string; level: number; payload: string | null };
export function ownedMedia(draft: Draft) {
  if (draft.kind === 'post') return draft.input.ownedMedia ?? [];
  return draft.kind === 'comment' ? draft.ownedMedia ?? [] : [];
}

const viewerContext = `WITH viewer AS (
  SELECT p.id AS profile_id FROM nookcare_cases c JOIN profiles p ON p.id=c.author_id
  JOIN auth_accounts u ON u.id=p.user_id
  WHERE c.decision_id=?1 AND p.moderation_hidden_at IS NULL AND u.account_status='active'
    AND NOT EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.target_user_id=u.id)
), ${feedVisibility}`;

function releaseStatement(db: NooklieD1, key: string, id: string, draft: Draft) {
  const prefix = viewerContext + ' ';
  if (draft.kind === 'comment') {
    return db.prepare(prefix + `INSERT INTO nook_comments(id,post_id,author_id,content,parent_id,image_url)
      SELECT ?2,p.id,v.profile_id,?4,?5,?6 FROM visible p CROSS JOIN viewer v WHERE p.id=?3
      AND (?5 IS NULL OR EXISTS(SELECT 1 FROM replies c WHERE c.id=?5 AND c.post_id=p.id))`)
      .bind(key,id,draft.post,draft.text,draft.parent,draft.image);
  }
  if (draft.kind === 'editComment') {
    return db.prepare(prefix + `UPDATE nook_comments SET content=?3,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=?2 AND author_id=(SELECT profile_id FROM viewer) AND coalesce(updated_at,'')=?4
      AND EXISTS(SELECT 1 FROM visible WHERE id=nook_comments.post_id)`).bind(key,id,draft.text,draft.version);
  }
  if (draft.kind === 'editPost') {
    const fields = ['body','image_url','story_id','news_slug','pinned'] as const;
    const assignments: string[] = [];
    const values: D1Value[] = [key,id,draft.version,draft.updates.story_id ?? null];
    for (const field of fields) {
      const value = draft.updates[field];
      if (value === undefined) continue;
      values.push(typeof value === 'boolean' ? Number(value) : value);
      assignments.push(field + '=?' + values.length);
    }
    if (draft.tags) {
      values.push(JSON.stringify(draft.tags));
      assignments.push('hashtags=?' + values.length);
    }
    return db.prepare(prefix + `UPDATE nook_posts SET ${assignments.join(',')},updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=?2 AND user_id=(SELECT profile_id FROM viewer) AND moderation_hidden_at IS NULL
      AND coalesce(updated_at,'')=?3 AND (?4 IS NULL OR EXISTS(SELECT 1 FROM stories WHERE id=?4 AND author_id=nook_posts.user_id))`)
      .bind(...values);
  }
  const input = draft.input;
  if (input.parts) {
    return db.prepare(prefix + `INSERT INTO nook_posts(id,user_id,body,publication_origin,hashtags,nookread_id,nookread_position)
      SELECT json_extract(part.value,'$.id'),v.profile_id,json_extract(part.value,'$.body'),'feed',
        json_extract(part.value,'$.hashtags'),?2,json_extract(part.value,'$.position')
      FROM json_each(?3) part CROSS JOIN viewer v WHERE NOT EXISTS(SELECT 1 FROM nook_posts WHERE id=?2)`)
      .bind(key,id,JSON.stringify(input.parts));
  }
  return db.prepare(prefix + `INSERT INTO nook_posts
    (id,user_id,body,publication_origin,image_url,story_id,news_slug,hashtags,design_credit,quote_post_id)
    SELECT ?2,a.profile_id,?3,?4,?5,?6,?7,?8,?9,?10 FROM viewer a
    WHERE (?6 IS NULL OR EXISTS(${d1ShareableStory.replace('STORY_ID','?6')}))
    AND (?10 IS NULL OR EXISTS(SELECT 1 FROM visible WHERE id=?10))
    AND (?9 IS NULL OR EXISTS(SELECT 1 FROM d1_profiles_with_badges p WHERE p.id=a.profile_id AND p.display_verified=1))`)
    .bind(key,id,input.body,input.origin,input.image,input.story,input.news,JSON.stringify(input.tags),input.designCredit ?? null,input.quote ?? null);
}

export const decisions = ['approve','confirm','false_positive','dismiss','escalate'] as const;
export type Decision = typeof decisions[number];

export async function decideCase(db: NooklieD1, hash: string, id: string, decision: Decision, reason: string) {
  const item = await db.prepare(`SELECT id,content_id,author_id,status,level,payload FROM nookcare_cases
    WHERE id=? AND EXISTS(SELECT 1 FROM d1_nookcare_staff WHERE token_hash=? AND can_decide=1
      AND (nookcare_cases.status<>'forwarded' OR can_escalated=1))`).bind(id,hash).first<StoredCase>();
  if (!item || !['pending','flagged','forwarded'].includes(item.status) || (item.status === 'forwarded' && decision === 'escalate')) return null;
  const draft = item.level === 3 && item.payload ? JSON.parse(item.payload) as Draft : null;
  if ((decision === 'approve' && !draft) || (decision === 'confirm' && item.level !== 2)) return null;
  const release = draft && (decision === 'approve' || decision === 'false_positive');
  const state = { approve: 'approved', confirm: 'confirmed', false_positive: 'false_positive', dismiss: 'dismissed', escalate: 'forwarded' }[decision];
  const key = crypto.randomUUID();
  const claim = db.prepare(`UPDATE nookcare_cases SET decision_id=?1 WHERE id=?2 AND status=?3
    AND EXISTS(SELECT 1 FROM d1_nookcare_staff WHERE token_hash=?4 AND can_decide=1
      AND (status<>'forwarded' OR can_escalated=1))`).bind(key,id,item.status,hash);
  const complete = db.prepare(`UPDATE nookcare_cases SET status=?2,
    payload=CASE WHEN ?2='forwarded' THEN payload ELSE NULL END WHERE decision_id=?1
    ${release ? 'AND changes()>0' : ''}`).bind(key,state);
  const audit = db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
    SELECT ?1,s.user_id,?3,'nookcare_case',c.id,json_object('reason',?4,'level',c.level)
    FROM nookcare_cases c CROSS JOIN d1_nookcare_staff s
    WHERE c.decision_id=?1 AND c.status=?5 AND s.token_hash=?2`)
    .bind(key,hash,'nookcare.' + decision,reason,state);
  const media = release && draft.kind === 'post' ? draft.input.media ?? [] : [];
  const attach = media.map((file, position) => db.prepare(`INSERT INTO nook_post_media(id,post_id,media_url,media_type,position)
    SELECT ?,content_id,?,?,? FROM nookcare_cases WHERE decision_id=? AND status=?`)
    .bind(crypto.randomUUID(),file.media_url,file.media_type,position,key,state));
  const clear = db.prepare('UPDATE nookcare_cases SET decision_id=NULL WHERE decision_id=?').bind(key);
  const steps = release ? [claim, releaseStatement(db,key,item.content_id,draft),complete] : [claim,complete];
  const result = await db.batch([...steps,...attach,audit,clear]);
  if (result.some(step => !step.success)) throw Error('NookCare decision failed');
  if (!result[steps.length - 1].meta.changes) return null;
  return { item, released: release ? draft : null, removed: draft && decision === 'dismiss' ? ownedMedia(draft) : [] };
}
