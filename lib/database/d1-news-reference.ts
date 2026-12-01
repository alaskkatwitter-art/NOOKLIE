import { isEditorialArticleId, isNewsArticle } from '@/lib/news/articles';
import type { NooklieD1 } from './d1';

export function editorialArticlePreview(db: NooklieD1, id: string) {
  return db.prepare(`SELECT title,summary AS description FROM team_work_items
    WHERE id=? AND status='published'`).bind(id).first<{ title: string; description: string }>();
}

export async function isPublishedNewsReference(db: NooklieD1 | undefined, reference: unknown): Promise<boolean> {
  if (isNewsArticle(reference)) return true;
  return Boolean(db && isEditorialArticleId(reference) && await editorialArticlePreview(db,reference));
}
