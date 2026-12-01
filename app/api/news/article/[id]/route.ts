import { privateHeaders } from '@/lib/chat/server';
import { editorialArticlePreview } from '@/lib/database/d1-news-reference';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { isEditorialArticleId } from '@/lib/news/articles';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getD1PreviewDatabase('news');
  const article = db && isEditorialArticleId(id) ? await editorialArticlePreview(db,id) : null;
  return Response.json({ article }, { status: article ? 200 : 404, headers: privateHeaders });
}
