import { roleGroups, type RoleGroup } from '@/lib/team/roles';

type BadgeGroup = RoleGroup | 'team';

const colors: Record<BadgeGroup, string> = {
  support: 'bg-sky-300 text-sky-950',
  social: 'bg-fuchsia-300 text-fuchsia-950',
  team: 'bg-ui-accent/20 text-ui-accent',
};

export default function StaffBadge({ group }: { group: BadgeGroup }) {
  const label = group === 'team' ? 'Equipe Nooklie' : 'Equipe Nooklie · ' + roleGroups[group].label;
  return <span role="img" title={label} aria-label={label}
    className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full text-xs font-black ${colors[group]}`}>✦</span>;
}
