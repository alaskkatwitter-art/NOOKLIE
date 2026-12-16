import { getSessionTokenHash } from '@/lib/auth/session';
import { d1Permissions } from './d1-permissions';
import { d1StaffContext } from './d1-staff';
import { workspaceAccess } from './d1-team-access';
import type { NooklieD1 } from './d1';
import { getD1PreviewDatabase } from './preview';

export type TeamDepartment = { id: string; name: string; slug: string };
export type WorkStatus = 'draft' | 'review' | 'approved' | 'published' | 'todo' | 'doing' | 'done';
export type WorkItem = {
  id: string;
  author_id: string;
  title: string;
  summary: string;
  design_credit: string | null;
  body: string;
  status: WorkStatus;
  review_note: string;
  revision: number;
};

export const journalSlug = 'jornal-nooklie';

export async function teamWorkspace() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash) return null;
  const staff = await d1StaffContext(db, hash);
  if (!staff || !(await workspaceAccess(db, staff))) return null;
  const departments = await db.prepare(`SELECT d.id,d.name,d.slug FROM departments d
    WHERE d.status='active' AND (?1=1 OR d.id IN (SELECT value FROM json_each(?2)))
    ORDER BY d.sort_order,d.name`).bind(
    Number(staff.isPlatformAdmin), JSON.stringify(staff.memberships.map(member => member.department_id)),
  ).all<TeamDepartment>();
  if (!departments.success) throw new Error('Unable to load team departments');
  return { db, staff, departments: departments.results };
}

export async function workPermissions(db: NooklieD1, hash: string, department: TeamDepartment) {
  if (department.slug !== journalSlug) return { review: false, publish: false };
  const { hasPermission } = d1Permissions(db);
  const [review, publish] = await Promise.all([
    hasPermission(hash, 'news.review', department.id),
    hasPermission(hash, 'news.publish', department.id),
  ]);
  return { review, publish };
}

export const workPageSize = 25;
export const workStatuses: WorkStatus[] = ['draft', 'review', 'approved', 'published', 'todo', 'doing', 'done'];
export type WorkListItem = Pick<WorkItem, 'id' | 'title' | 'status'> & { updated_at: string; author_name: string | null };

const workScope = `w.department_id=?1 AND (?2 IS NULL OR w.author_id=?2)
  AND (?3 = '' OR instr(lower(w.title), lower(?3)) > 0)`;

export function listWork(db: NooklieD1, department: string, page: number, status: WorkStatus | null = null, author: string | null = null, query = '') {
  return db.prepare(`SELECT w.id,w.title,w.status,w.updated_at,coalesce(p.display_name,p.username) AS author_name
    FROM team_work_items w LEFT JOIN profiles p ON p.user_id=w.author_id AND p.moderation_hidden_at IS NULL
    WHERE ${workScope} AND (?4 IS NULL OR w.status=?4)
    ORDER BY w.updated_at DESC,w.id LIMIT ?5 OFFSET ?6`)
    .bind(department, author, query, status, workPageSize + 1, (page - 1) * workPageSize).all<WorkListItem>();
}

export function countWorkByStatus(db: NooklieD1, department: string, author: string | null, query: string) {
  return db.prepare(`SELECT w.status,count(*) AS total FROM team_work_items w
    WHERE ${workScope} GROUP BY w.status`)
    .bind(department, author, query).all<{ status: WorkStatus; total: number }>();
}

export function readWork(db: NooklieD1, department: string, id: string) {
  return db.prepare(`SELECT id,author_id,title,summary,body,design_credit,status,review_note,revision
    FROM team_work_items WHERE department_id=? AND id=?`).bind(department, id).first<WorkItem>();
}

export type PublishedNews = { id: string; title: string; summary: string; published_at: string };

export async function publishedNews() {
  const db = getD1PreviewDatabase('news');
  if (!db) return [];
  const rows = await db.prepare(`SELECT id,title,summary,published_at FROM team_work_items
    WHERE status='published' ORDER BY published_at DESC,id LIMIT 100`).all<PublishedNews>();
  if (!rows.success) throw new Error('Unable to load published news');
  return rows.results;
}

export async function publishedArticle(id: string) {
  const db = getD1PreviewDatabase('news');
  if (!db || !/^[0-9a-f-]{36}$/.test(id)) return null;
  return db.prepare(`SELECT id,title,summary,body,design_credit,published_at FROM team_work_items
    WHERE id=? AND status='published'`).bind(id).first<PublishedNews & { body: string; design_credit: string | null }>();
}
