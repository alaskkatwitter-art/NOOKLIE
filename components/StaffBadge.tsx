import { roleGroups, type RoleGroup } from '@/lib/team/roles';

const colors: Record<RoleGroup, string> = {
  support: 'bg-sky-300 text-sky-950',
  social: 'bg-fuchsia-300 text-fuchsia-950',
};

export default function StaffBadge({ group }: { group: RoleGroup }) {
  const label = 'Equipe Nooklie · ' + roleGroups[group].label;
  return <span role="img" title={label} aria-label={label}
    className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full text-xs font-black ${colors[group]}`}>✦</span>;
}
