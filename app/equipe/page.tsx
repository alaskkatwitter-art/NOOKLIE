import { roleGroup, type RoleGroup } from '@/lib/team/roles';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import Link from 'next/link';
import { discoveryDb } from '@/lib/discovery/server';
import { getPublicProfileIds } from '@/lib/moderation/content-visibility';
import TeamDirectory from './TeamDirectory';

export const metadata = { title: 'Equipe do Nooklie' };
export const dynamic = 'force-dynamic';

async function loadLegacyTeam() {
  const [members, departments, roles, admins] = await Promise.all([
    discoveryDb.from('team_memberships').select('user_id,department_id,role_id').eq('status', 'active'),
    discoveryDb.from('departments').select('id,name,slug').eq('status', 'active').order('sort_order'),
    discoveryDb.from('team_roles').select('id,name').eq('status', 'active'),
    discoveryDb.from('platform_admins').select('user_id'),
  ]);
  if (members.error || departments.error || roles.error || admins.error) {
    console.error('public team', members.error || departments.error || roles.error || admins.error);
    return null;
  }

  const ids = [...new Set([...members.data, ...admins.data].map(member => member.user_id))];
  const [profiles, visible] = await Promise.all([
    ids.length ? discoveryDb.from('profiles').select('user_id,username,display_name,avatar_url,verified,is_official').in('user_id', ids) : Promise.resolve({ data: [], error: null }),
    getPublicProfileIds(discoveryDb, ids, null),
  ]);
  if (profiles.error) throw profiles.error;
  const profileById = new Map(profiles.data.filter(profile => visible.has(profile.user_id)).map(profile => [profile.user_id, profile]));
  const roleById = new Map(roles.data.map(role => [role.id, role.name]));
  const groups = [
    { id: 'admins', name: 'Administração', members: admins.data.map(member => ({ userId: member.user_id, role: 'Administração', staff_group: null })) },
    ...departments.data.map(department => ({
      ...department,
      members: members.data.filter(member => member.department_id === department.id && roleById.has(member.role_id))
        .map(member => ({ userId: member.user_id, role: roleById.get(member.role_id)!, staff_group: roleGroup(department.slug, roleById.get(member.role_id)!) })),
    })),
  ].map(group => ({ ...group, members: group.members.filter(member => profileById.has(member.userId)) }))
    .filter(group => group.members.length > 0);

  return { groups, profileById };
}

async function loadTeam() {
  const db = getD1PreviewDatabase('auth');
  if (!db) return loadLegacyTeam();
  type Profile = { user_id: string; username: string; display_name: string | null; avatar_url: string | null;
    verified: number; is_official: number };
  const result = await db.prepare(`WITH memberships AS (
    SELECT 'admins' id, 'Administração' name, 0 kind, 0 ordering, 'Administração' role, NULL slug, pa.user_id FROM platform_admins pa
    UNION ALL
    SELECT d.id,d.name,1,d.sort_order,r.name,d.slug,m.user_id FROM team_memberships m
    JOIN departments d ON d.id=m.department_id AND d.status='active'
    JOIN team_roles r ON r.id=m.role_id AND r.department_id=d.id AND r.status='active'
    WHERE m.status='active'
  ) SELECT m.id,m.name,m.role,m.slug,p.user_id,p.username,p.display_name,p.avatar_url,p.display_verified AS verified,p.is_official
    FROM memberships m JOIN d1_profiles_with_badges p ON p.user_id=m.user_id JOIN auth_accounts a ON a.id=p.user_id
    WHERE p.is_private=0 AND p.moderation_hidden_at IS NULL AND a.account_status='active'
    ORDER BY m.kind,m.ordering,m.id,p.username,m.role`)
    .all<Profile & { id: string; name: string; role: string; slug: string | null }>();
  if (!result.success) return null;
  const profileById = new Map(result.results.map(row => [row.user_id, {
    ...row, verified: Boolean(row.verified), is_official: Boolean(row.is_official),
  }]));
  const groupsById = new Map<string, { id: string; name: string; members: { userId: string; role: string; staff_group: RoleGroup | null }[] }>();
  for (const row of result.results) {
    const group = groupsById.get(row.id) ?? { id: row.id, name: row.name, members: [] };
    group.members.push({ userId: row.user_id, role: row.role, staff_group: row.slug ? roleGroup(row.slug, row.role) : null });
    groupsById.set(row.id, group);
  }
  return { groups: [...groupsById.values()], profileById };
}

export default async function TeamPage() {
  const team = await loadTeam();
  if (!team) return <main className="mx-auto max-w-5xl p-6"><h1 className="text-2xl font-bold">Equipe do Nooklie</h1><Link href="/oportunidades" className="discovery-secondary mt-4 inline-block">Faça parte da equipe · Ver oportunidades</Link><p role="alert">Não foi possível carregar a equipe agora.</p></main>;
  const { groups, profileById } = team;
  return <TeamDirectory groups={groups.map(group => ({
    id: group.id, name: group.name,
    members: group.members.map(member => {
      const { username, display_name, avatar_url, verified, is_official } = profileById.get(member.userId)!;
      return { username, display_name, avatar_url, verified, is_official, role: member.role, staff_group: member.staff_group };
    }),
  }))} />;
}
