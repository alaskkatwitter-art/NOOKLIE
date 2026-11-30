import { getD1PreviewDatabase } from '@/lib/database/preview';
import { entreNooksEditionSlug } from './articles';

export async function entreNooksNewsRelease() {
  try {
    const db = getD1PreviewDatabase('news');
    return db ? await db.prepare('SELECT published_at FROM entre_nooks_news_release WHERE slug=?')
      .bind(entreNooksEditionSlug).first<{published_at:string}>() : null;
  } catch { return null; }
}
