import type { NooklieD1 } from './d1';

const ownerId = 'be272a49-1f7b-49ca-998f-d265029f4b34';

export function recruitmentVisibilitySql(department?: string) {
  return `(a.is_root=1 AND a.user_id='${ownerId}' OR ${recruitmentScopeSql(department)})`;
}

export async function canSeeAllRecruitment(db: NooklieD1, hash: string) {
  return Boolean(await db.prepare('SELECT 1 FROM d1_mod_actor WHERE token_hash=? AND is_root=1 AND user_id=?')
    .bind(hash, ownerId).first());
}

export function recruitmentScopeSql(department?: string) {
  return `EXISTS(SELECT 1 FROM recruitment_access grant_row
    JOIN departments recruitment_department ON recruitment_department.id=grant_row.department_id
    WHERE grant_row.user_id=a.user_id AND recruitment_department.status='active'
    ${department ? 'AND grant_row.department_id='+department : ''})`;
}

export async function recruitmentDepartments(db: NooklieD1, hash: string) {
  const result = await db.prepare(`SELECT grant_row.department_id FROM d1_mod_actor a
    JOIN recruitment_access grant_row ON grant_row.user_id=a.user_id
    JOIN departments d ON d.id=grant_row.department_id AND d.status='active'
    WHERE a.token_hash=?`).bind(hash).all<{department_id:string}>();
  if (!result.success) throw new Error('Unable to load recruitment access');
  return result.results.map(row => row.department_id);
}
