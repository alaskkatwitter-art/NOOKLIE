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

export async function GET() {
  try {
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const hash = await getSessionTokenHash();
      const headers = { 'Cache-Control': 'no-store' };
      if (!hash) return NextResponse.json({ allowed: false }, { headers });
      const { hasPermission } = d1Permissions(db);
      const [allowed, view, manage, reprimands, staff, recruitment] = await Promise.all([
        hasPermission(hash, 'admin.view'),
        hasPermission(hash, 'moderation.view'),
        hasPermission(hash, 'moderation.manage'),
        getReprimandAccess(db, hash),
        d1StaffContext(db, hash),
        recruitmentDepartments(db, hash),
      ]);
      return NextResponse.json({
        allowed: allowed || recruitment.length > 0,
        moderation_allowed: view || manage || Boolean(reprimands?.max_level),
        workspace_allowed: await workspaceAccess(db, staff),
        plans_pilot_allowed: canTestPlans(staff?.userId),
      }, { headers });
    }
    const staff = await getStaffContext();
    if (!staff) return NextResponse.json({ allowed: false }, { headers: { 'Cache-Control': 'no-store' } });
    const allowed = await hasStaffPermission(staff, 'admin.view');
    const moderation_allowed=await hasStaffPermission(staff,'moderation.view')||await hasStaffPermission(staff,'moderation.manage');
    return NextResponse.json({ allowed, moderation_allowed }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/admin/access:', error);
    return NextResponse.json({ allowed: false }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
