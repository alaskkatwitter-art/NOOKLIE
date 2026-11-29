import type { NooklieD1 } from './d1';

export type ReprimandAccess = {
  user_id: string;
  department_id: string;
  max_level: 0 | 3 | 5;
};

export async function getReprimandAccess(db: NooklieD1, sessionHash: string) {
  return db.prepare(
    'SELECT user_id, department_id, max_level FROM d1_moderation_reprimand_access WHERE token_hash = ?',
  ).bind(sessionHash).first<ReprimandAccess>();
}
