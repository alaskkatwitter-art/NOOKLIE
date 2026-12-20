import { redirect } from 'next/navigation';
import AdminConsole from './AdminConsole';
import { ownerId } from '@/lib/database/d1-team-access';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { canSeeAllRecruitment, recruitmentDepartments } from '@/lib/database/d1-recruitment';
import { getStaffContext, hasStaffPermission } from '@/lib/admin/authorization';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const staff = await getStaffContext();
  if (!staff) redirect('/login');

  const db = getD1PreviewDatabase('auth');
  const [canViewAdmin, recruitment, ownerRecruitment] = await Promise.all([
    hasStaffPermission(staff, 'admin.view'),
    db ? recruitmentDepartments(db, staff.sessionTokenHash) : Promise.resolve(null),
    db ? canSeeAllRecruitment(db, staff.sessionTokenHash) : Promise.resolve(false),
  ]);
  if (!canViewAdmin && !recruitment?.length) redirect('/');

  const capabilities = await Promise.all(staff.memberships.map(async (membership) => ({
    departmentId: membership.department_id,
    members: await hasStaffPermission(staff, 'members.manage', membership.department_id),
    opportunities: recruitment === null && await hasStaffPermission(staff, 'opportunities.manage', membership.department_id),
    applications: recruitment === null && await hasStaffPermission(staff, 'applications.review', membership.department_id),
  })));
  const manageableDepartmentIds = capabilities.filter((item) => item.members).map((item) => item.departmentId);
  const manageableOpportunityDepartmentIds = recruitment ?? capabilities.filter((item) => item.opportunities).map((item) => item.departmentId);
  const reviewableDepartmentIds = recruitment ?? capabilities.filter((item) => item.applications).map((item) => item.departmentId);

  return (
    <AdminConsole
      canPreviewAgreement={ownerRecruitment}
      isPlatformAdmin={staff.isPlatformAdmin}
      recruitmentScoped={recruitment !== null}
      recruitmentOnly={!canViewAdmin}
      canManageMembers={staff.isPlatformAdmin || manageableDepartmentIds.length > 0}
      manageableDepartmentIds={manageableDepartmentIds}
      canManageOpportunities={recruitment === null ? staff.isPlatformAdmin || manageableOpportunityDepartmentIds.length > 0 : recruitment.length > 0}
      manageableOpportunityDepartmentIds={manageableOpportunityDepartmentIds}
      canViewUsers={staff.isPlatformAdmin || await hasStaffPermission(staff, 'users.view')}
      canManageVerification={Boolean(db && staff.userId === ownerId && staff.isPlatformAdmin)}
      canManageUsers={staff.isPlatformAdmin || await hasStaffPermission(staff, 'users.manage')}
      canViewModeration={staff.isPlatformAdmin || await hasStaffPermission(staff, 'moderation.view') || await hasStaffPermission(staff, 'moderation.manage')}
      canManageModeration={staff.isPlatformAdmin || await hasStaffPermission(staff, 'moderation.manage')}
      canViewOpportunities={ownerRecruitment || (recruitment === null ? staff.isPlatformAdmin || await hasStaffPermission(staff, 'opportunities.view') : recruitment.length > 0)}
      canViewApplications={ownerRecruitment || (recruitment === null ? staff.isPlatformAdmin || await hasStaffPermission(staff, 'applications.view') : recruitment.length > 0)}
      canReviewApplications={recruitment === null ? staff.isPlatformAdmin || reviewableDepartmentIds.length > 0 : recruitment.length > 0}
      reviewableDepartmentIds={reviewableDepartmentIds}
    />
  );
}
