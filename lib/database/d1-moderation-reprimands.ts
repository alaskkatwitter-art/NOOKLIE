import type { PersonalReprimand, ReprimandLevel, ReprimandRule } from '../moderation/reprimands';
import type { NooklieD1 } from './d1';

export type ReprimandAccess = {
  user_id: string;
  department_id: string;
  max_level: 0 | 3 | 5;
};

export async function getReprimandAccess(db: NooklieD1, sessionHash: string) {
  return db.prepare(
    'SELECT user_id, department_id, max_level FROM d1_moderation_reprimand_access WHERE token_hash = ?',
  ).bind(sessionHash).first<ReprimandAccess>();
}

export type StaffReprimand = Omit<PersonalReprimand, 'level' | 'applied_at'> & {
  level: ReprimandLevel | null;
  applied_at: string | null;
  status: 'pending' | 'forwarded' | 'applied' | 'dismissed';
  username: string;
  created_by: string;
  applied_by: string | null;
  created_at: string;
  evidence_links: string[];
  evidence_files: string[];
  appeal_reason: string | null;
  prior_applied: number;
};

type StoredStaffReprimand = Omit<StaffReprimand, 'evidence_links' | 'evidence_files'> & {
  evidence_links: string;
  evidence_files: string;
};

type StaffState = {
  pending: number;
  forwarded: number;
  active: number;
  appeals: number;
  canReview: number;
};

type CaseCommand = 'apply' | 'dismiss' | 'escalate' | 'uphold' | 'revoke';
type DraftReprimand = {
  target: string;
  rule: ReprimandRule;
  reason: string;
  links: string[];
  files: string[];
};
type ReprimandDecision = { level?: number; days?: number; reason?: string };

const staffAccess = `EXISTS (
  SELECT 1 FROM d1_moderation_reprimand_access a WHERE a.token_hash=?1 AND a.max_level>=3
)`;
const caseDetails = `c.id,c.level,c.rule,c.reason,c.applied_at,c.expires_at,c.revoked_at,c.appeal_until,c.delete_at,
  EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.id=c.id) AS active,
  v.status AS appeal_status,v.decision_reason`;

function command(db: NooklieD1, tokenHash: string, operation: string, caseId: string, data: object) {
  return db.prepare('INSERT INTO d1_reprimand_commands(id,token_hash,operation,case_id,data) VALUES(?,?,?,?,?)')
    .bind(crypto.randomUUID(), tokenHash, operation, caseId, JSON.stringify(data));
}

export function d1Reprimands(db: NooklieD1) {
  return {
    async target(hash: string, username: string) {
      return db.prepare(`SELECT t.id,t.username,p.display_name
        FROM auth_accounts t LEFT JOIN profiles p ON p.user_id=t.id
        WHERE t.username=?2 AND ${staffAccess}
          AND t.id<>(SELECT user_id FROM d1_mod_actor WHERE token_hash=?1)
          AND NOT EXISTS (SELECT 1 FROM platform_admins WHERE user_id=t.id)`)
        .bind(hash, username).first<{ id: string; username: string; display_name: string | null }>();
    },
    async staffHistory(hash: string, username: string | null, filter: string, offset: number) {
      const result = await db.prepare(`SELECT ${caseDetails},c.status,c.created_at,c.evidence_links,c.evidence_files,
        t.username,author.username AS created_by,reviewer.username AS applied_by,v.reason AS appeal_reason,
        (SELECT count(*) FROM moderation_reprimands prior
          WHERE prior.target_user_id=c.target_user_id AND prior.status='applied' AND prior.revoked_at IS NULL
            AND prior.id<>c.id AND prior.applied_at<=c.created_at AND prior.level>=2) AS prior_applied
        FROM moderation_reprimands c JOIN auth_accounts t ON t.id=c.target_user_id
        JOIN auth_accounts author ON author.id=c.created_by
        LEFT JOIN auth_accounts reviewer ON reviewer.id=c.applied_by
        LEFT JOIN moderation_reprimand_appeals v ON v.case_id=c.id
        WHERE ${staffAccess} AND (?2 IS NULL OR t.username=?2)
          AND CASE ?3
            WHEN 'pending' THEN c.status='pending'
            WHEN 'forwarded' THEN c.status='forwarded'
            WHEN 'active' THEN EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.id=c.id)
            WHEN 'appeals' THEN v.status='pending'
            ELSE 1
          END
        ORDER BY c.created_at DESC,c.id DESC LIMIT 31 OFFSET ?4`).bind(hash, username, filter, offset).all<StoredStaffReprimand>();
      if (!result.success) throw Error('Cannot read reprimand history');
      return result.results.map(row => ({
        ...row,
        evidence_links: JSON.parse(row.evidence_links) as string[],
        evidence_files: JSON.parse(row.evidence_files) as string[],
      }));
    },
    async staffState(hash: string) {
      return db.prepare(`SELECT
          (SELECT count(*) FROM moderation_reprimands WHERE status='pending') AS pending,
          (SELECT count(*) FROM moderation_reprimands WHERE status='forwarded') AS forwarded,
          (SELECT count(*) FROM d1_active_reprimand_restrictions) AS active,
          (SELECT count(*) FROM moderation_reprimand_appeals WHERE status='pending') AS appeals,
          a.is_root AS canReview
        FROM d1_mod_actor a WHERE a.token_hash=?1 AND ${staffAccess}`)
        .bind(hash).first<StaffState>();
    },
    async evidence(hash: string, caseId: string, key: string) {
      return db.prepare(`SELECT 1 AS allowed FROM moderation_reprimands c
        JOIN json_each(c.evidence_files) f ON f.value=?3
        WHERE c.id=?2 AND ${staffAccess}`).bind(hash, caseId, key).first<{ allowed: number }>();
    },
    async open(hash: string, id: string, draft: DraftReprimand, mode: 'open' | 'forward' | 'apply', decision: ReprimandDecision) {
      const write = command(db, hash, mode === 'forward' ? 'forward' : 'open', id, draft);
      const results = await db.batch(mode === 'apply' ? [write, command(db, hash, 'apply', id, decision)] : [write]);
      if (results.some(result => !result.success)) throw Error('Cannot open reprimand case');
    },
    async decide(hash: string, id: string, action: CaseCommand, decision: ReprimandDecision) {
      const result = await command(db, hash, action, id, decision).run();
      if (!result.success) throw Error('Cannot update reprimand case');
    },
    async personalHistory(userId: string) {
      const result = await db.prepare(`SELECT ${caseDetails}
        FROM moderation_reprimands c LEFT JOIN moderation_reprimand_appeals v ON v.case_id=c.id
        WHERE c.target_user_id=?1 AND c.status='applied'
        ORDER BY active DESC,c.applied_at DESC,c.id DESC LIMIT 100`).bind(userId).all<PersonalReprimand>();
      if (!result.success) throw Error('Cannot read personal reprimands');
      return result.results;
    },
    async blockingReprimands(userId: string) {
      const result = await db.prepare(`SELECT ${caseDetails}
        FROM d1_active_reprimand_restrictions r JOIN moderation_reprimands c ON c.id=r.id
        LEFT JOIN moderation_reprimand_appeals v ON v.case_id=c.id
        WHERE r.target_user_id=?1 AND r.level>=4
        ORDER BY r.level DESC,r.expires_at DESC,c.applied_at DESC LIMIT 25`).bind(userId).all<PersonalReprimand>();
      if (!result.success) throw Error('Cannot read active account restrictions');
      return result.results;
    },
    async appeal(caseId: string, reason: string, identity: { hash: string } | { userId: string; passwordHash: string }) {
      const session = 'hash' in identity;
      return db.prepare(`INSERT INTO moderation_reprimand_appeals(case_id,reason)
        SELECT c.id,?2 FROM moderation_reprimands c
        WHERE c.id=?1 AND c.status='applied' AND c.level>=2 AND c.revoked_at IS NULL
        AND (c.level<>5 OR c.appeal_until IS NULL)
        AND c.target_user_id=(${session
          ? 'SELECT user_id FROM d1_mod_actor WHERE token_hash=?3'
          : 'SELECT id FROM auth_accounts WHERE id=?3 AND password_hash=?4'})
        ON CONFLICT(case_id) DO NOTHING RETURNING case_id`)
        .bind(caseId, reason, ...(session ? [identity.hash] : [identity.userId, identity.passwordHash]))
        .first<{ case_id: string }>();
    },
  };
}
