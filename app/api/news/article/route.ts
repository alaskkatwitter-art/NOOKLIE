import { privateHeaders } from '@/lib/chat/server';
import { publishedArticle, publishedNews } from '@/lib/database/d1-team-work';
import { isEditorialArticleId, isNewsArticle, newsArticles, newsArticleSlugs } from '@/lib/news/articles';

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (id) {
      const item = isNewsArticle(id) ? {id,...newsArticles[id]} : isEditorialArticleId(id) ? await publishedArticle(id) : null;
      return Response.json({ articles:item ? [item] : [] },{ status:item ? 200 : 404,headers:privateHeaders });
    }
    const posts = await publishedNews();
    return Response.json({ articles:[...posts,...newsArticleSlugs.map(id=>({id,...newsArticles[id]}))] },{headers:privateHeaders});
  } catch {
    return Response.json({error:'Não foi possível carregar o Jornal.'},{status:503,headers:privateHeaders});
  }
}
