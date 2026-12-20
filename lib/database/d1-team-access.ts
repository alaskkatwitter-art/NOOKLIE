import type { NooklieD1 } from './d1';
import { d1StaffContext } from './d1-staff';

// Same stable account identity recorded by the platform-admin seed migration.
export const ownerId = 'be272a49-1f7b-49ca-998f-d265029f4b34';
type Staff = NonNullable<Awaited<ReturnType<typeof d1StaffContext>>>;

export function isWorkspaceOwner(staff: Staff) {
  return staff.isPlatformAdmin && staff.userId === ownerId;
}

export async function workspaceAccess(db: NooklieD1, staff: Staff | null) {
  if (!staff) return false;
  if (staff.isPlatformAdmin) return true;
  if (!staff.memberships.length) return false;
  const grant = await db.prepare('SELECT 1 AS allowed FROM team_workspace_access WHERE user_id=?')
    .bind(staff.userId).first<{ allowed: number }>();
  return grant?.allowed === 1;
}

const activeMemberships = `FROM team_memberships m
  JOIN team_roles r ON r.id=m.role_id AND r.department_id=m.department_id AND r.status='active'
  JOIN departments d ON d.id=m.department_id AND d.status='active'
  JOIN auth_accounts a ON a.id=m.user_id AND a.account_status='active'
  WHERE m.status='active'`;

export type WorkspaceMember = { id: string; username: string; departments: string; granted: number };

export async function workspaceMembers(db: NooklieD1) {
  const rows = await db.prepare(`SELECT a.id,a.username,group_concat(DISTINCT d.name) AS departments,
    EXISTS(SELECT 1 FROM team_workspace_access w WHERE w.user_id=a.id) AS granted
    ${activeMemberships} AND a.id<>?
    GROUP BY a.id,a.username ORDER BY a.username COLLATE NOCASE`).bind(ownerId).all<WorkspaceMember>();
  if (!rows.success) throw new Error('Unable to load team members');
  return rows.results;
}

export async function setWorkspaceAccess(db: NooklieD1, hash: string, userId: string, granted: boolean) {
  if (userId === ownerId) return 'unavailable';
  const actor = `SELECT a.user_id FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id
    WHERE a.token_hash=?1`;
  const change = granted
    ? `INSERT INTO team_workspace_access(user_id) SELECT DISTINCT a.id ${activeMemberships}
       AND a.id=?2 AND EXISTS(${actor}) ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id`
    : `DELETE FROM team_workspace_access WHERE user_id=?2 AND EXISTS(${actor})`;
  const result = await db.batch([
    db.prepare(change).bind(hash,userId),
    db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
      SELECT ?3,actor.user_id,?4,'team_workspace_access',?2,json_object('granted',json(?5))
      FROM (${actor}) actor WHERE changes()>0`)
      .bind(hash,userId,crypto.randomUUID(),granted ? 'workspace_access_granted' : 'workspace_access_revoked',String(granted)),
  ]);
  if (result.some(item => !item.success)) return 'failed';
  return result[0].meta.changes || !granted ? 'saved' : 'unavailable';
}
