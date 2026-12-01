import type { AgreementDocument } from '../team/agreement';
import type { NooklieD1 } from './d1';

export async function getApplicationAgreement(db: NooklieD1, hash: string, id: string) {
  const row = await db.prepare(`SELECT g.document,g.accepted_at,g.declined_at,g.signed_username
    FROM application_agreements g JOIN applications x ON x.id=g.application_id
    JOIN d1_social_actors a ON a.user_id=x.user_id WHERE a.token_hash=? AND x.id=?`)
    .bind(hash,id).first<{ document: string; accepted_at: string | null; declined_at: string | null; signed_username: string | null }>();
  return row ? { ...row, document: JSON.parse(row.document) as AgreementDocument } : null;
}

export async function respondToApplicationAgreement(db: NooklieD1, hash: string, id: string,
  version: string, action: 'accept' | 'decline', allowAnnouncement: boolean) {
  const signing = action === 'accept';
  const event = crypto.randomUUID();
  const audit = db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
    SELECT ?4,a.user_id,?5,'application',x.id,json_object('version',?3,'role_id',g.role_id)
    FROM application_agreements g JOIN applications x ON x.id=g.application_id
    JOIN d1_social_actors a ON a.user_id=x.user_id
    JOIN team_roles r ON r.id=g.role_id JOIN departments d ON d.id=r.department_id
    WHERE a.token_hash=?1 AND x.id=?2 AND x.status='approved'
      AND g.accepted_at IS NULL AND g.declined_at IS NULL AND json_extract(g.document,'$.version')=?3
      AND (?6=0 OR (r.status='active' AND d.status='active'))`)
    .bind(hash,id,version,event,signing ? 'application.agreement_signed' : 'application.agreement_declined',Number(signing));
  const update = signing ? db.prepare(`UPDATE application_agreements
    SET accepted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
      signed_username=(SELECT p.username FROM d1_social_actors a JOIN profiles p ON p.id=a.profile_id WHERE a.token_hash=?2),
      allow_announcement=?3
    WHERE application_id=(SELECT subject_id FROM admin_audit_log WHERE id=?1)`).bind(event,hash,Number(allowAnnouncement))
    : db.prepare(`UPDATE application_agreements SET declined_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE application_id=(SELECT subject_id FROM admin_audit_log WHERE id=?)`).bind(event);
  const complete = signing ? db.prepare(`INSERT INTO team_memberships(id,user_id,department_id,role_id,assigned_by)
    SELECT ?2,x.user_id,r.department_id,g.role_id,g.offered_by FROM application_agreements g
    JOIN applications x ON x.id=g.application_id JOIN team_roles r ON r.id=g.role_id
    WHERE g.application_id=(SELECT subject_id FROM admin_audit_log WHERE id=?1)
      AND NOT EXISTS(SELECT 1 FROM team_memberships m WHERE m.user_id=x.user_id AND m.role_id=g.role_id AND m.status='active')`)
    .bind(event,crypto.randomUUID()) : db.prepare(`UPDATE applications
    SET status='cancelled',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=(SELECT subject_id FROM admin_audit_log WHERE id=?)`).bind(event);
  const result = await db.batch([audit,update,complete]);
  if (result.some(row => !row.success)) throw Error('Agreement response could not be saved');
  return Boolean(result[1].meta.changes);
}

export async function publicAppointmentForArticle(db: NooklieD1, id: string) {
  return db.prepare(`SELECT username,role,department FROM d1_public_appointment_announcements WHERE application_id=?`)
    .bind(id).first<{ username: string; role: string; department: string }>();
}
