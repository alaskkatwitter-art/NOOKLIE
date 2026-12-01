import type { NooklieD1 } from './d1';
import { d1StaffContext } from './d1-staff';

// Same stable account identity recorded by the platform-admin seed migration.
const ownerId = 'be272a49-1f7b-49ca-998f-d265029f4b34';
type Staff = NonNullable<Awaited<ReturnType<typeof d1StaffContext>>>;

export function isWorkspaceOwner(staff: Staff) {
  return staff.isPlatformAdmin && staff.userId === ownerId;
}

export async function workspaceAccess(db: NooklieD1, staff: Staff | null) {
  if (!staff) return false;
  if (isWorkspaceOwner(staff)) return true;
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

export async function setWorkspaceAccess(db: NooklieD1, userId: string, granted: boolean) {
  if (userId === ownerId) return 'unavailable';
  if (!granted) {
    const result = await db.prepare('DELETE FROM team_workspace_access WHERE user_id=?').bind(userId).run();
    return result.success ? 'saved' : 'failed';
  }
  const row = await db.prepare(`INSERT INTO team_workspace_access(user_id)
    SELECT DISTINCT a.id ${activeMemberships} AND a.id=?
    ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id
    RETURNING user_id`).bind(userId).first<{ user_id: string }>();
  return row ? 'saved' : 'unavailable';
}
