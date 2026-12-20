import StaffBadge from './StaffBadge';
import type { RoleGroup } from '@/lib/team/roles';
import OfficialBadge from '@/app/components/OfficialBadge';
import VerifiedBadge from '@/app/components/VerifiedBadge';

export type AccountBadgeFlags = {
  verified?: boolean | null;
  is_official?: boolean | null;
  staff_group?: RoleGroup | null;
};

export default function AccountBadge({ account, size = 'small' }: {
  account?: AccountBadgeFlags | null;
  size?: 'small' | 'normal' | 'large';
}) {
  if (!account?.is_official && !account?.verified && !account?.staff_group) return null;
  const staffGroup = account.staff_group ?? (account.is_official ? 'team' : null);
  return (
    <span className="ml-1 inline-flex shrink-0 items-center gap-1 align-middle">
      {account.is_official ? <OfficialBadge size={size} /> : account.verified ? <VerifiedBadge size={size} /> : null}
      {staffGroup && <StaffBadge group={staffGroup} />}
    </span>
  );
}
