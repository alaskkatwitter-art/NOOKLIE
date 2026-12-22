import { canTestPlans } from '@/lib/plans/pilot-access';
import { recruitmentDepartments } from '@/lib/database/d1-recruitment';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getReprimandAccess } from '@/lib/database/d1-moderation-reprimands';
import { workspaceAccess } from '@/lib/database/d1-team-access';
import { d1StaffContext } from '@/lib/database/d1-staff';
import { d1Permissions } from '@/lib/database/d1-permissions';
import { NextResponse } from 'next/server';
import {
  getStaffContext,
  hasStaffPermission,
} from '@/lib/admin/authorization';

export const dynamic = 'force-dynamic';

export async function GET(request?: Request) {
  try {
    const native = request ? new URL(request.url).searchParams.get('native') === '1' : false;
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const hash = await getSessionTokenHash();
      const headers = { 'Cache-Control': 'no-store' };
      if (!hash) return NextResponse.json({ allowed: false }, { headers });
      const { hasPermission } = d1Permissions(db);
      const [allowed, view, manage, reprimands, staff, recruitment, triage, manageUsers, viewApplications] = await Promise.all([
        hasPermission(hash, 'admin.view'),
        hasPermission(hash, 'moderation.view'),
        hasPermission(hash, 'moderation.manage'),
        getReprimandAccess(db, hash),
        d1StaffContext(db, hash),
        recruitmentDepartments(db, hash),
        native ? db.prepare('SELECT 1 FROM d1_community_triage_staff WHERE token_hash=?').bind(hash).first() : null,
        native && hasPermission(hash, 'users.manage'),
        native && hasPermission(hash, 'applications.view'),
      ]);
      return NextResponse.json({
        allowed: allowed || recruitment.length > 0,
        moderation_allowed: view || manage || Boolean(reprimands?.max_level) || Boolean(triage),
        ...(native && {
          moderation_reports: view || manage,
          moderation_manage: manage,
          users_manage: manageUsers,
          applications_view: viewApplications || recruitment.length > 0,
          reprimand_level: reprimands?.max_level ?? 0,
          triage_allowed: Boolean(triage),
        }),
        workspace_allowed: await workspaceAccess(db, staff),
        plans_pilot_allowed: canTestPlans(staff?.userId),
      }, { headers });
    }
    const staff = await getStaffContext();
    if (!staff) return NextResponse.json({ allowed: false }, { headers: { 'Cache-Control': 'no-store' } });
    const allowed = await hasStaffPermission(staff, 'admin.view');
    const manage = await hasStaffPermission(staff, 'moderation.manage');
    const moderation_allowed = manage || await hasStaffPermission(staff, 'moderation.view');
    return NextResponse.json({ allowed, moderation_allowed, ...(native && {
      moderation_reports: moderation_allowed,
      moderation_manage: manage,
      users_manage: await hasStaffPermission(staff, 'users.manage'),
      applications_view: await hasStaffPermission(staff, 'applications.view'),
    }) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/admin/access:', error);
    return NextResponse.json({ allowed: false }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
