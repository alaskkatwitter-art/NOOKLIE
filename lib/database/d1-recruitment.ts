import type { NooklieD1 } from './d1';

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
