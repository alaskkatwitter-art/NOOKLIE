import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import EditorialDocument from '@/components/EditorialDocument';
import NewsArticleLayout from '@/components/NewsArticleLayout';
import { publishedArticle } from '@/lib/database/d1-team-work';
import { articleHref } from '@/lib/news/articles';

export const dynamic = 'force-dynamic';
const getArticle = cache(publishedArticle);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const article = await getArticle(id);
  return article ? {
    title: article.title + ' | Jornal Nooklie',
    description: article.summary,
    alternates: { canonical: 'https://nooklie.app' + articleHref(id) },
  } : {};
}

export default async function PublishedArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const article = await getArticle(id);
  if (!article) notFound();

  const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' })
    .format(new Date(article.published_at));

  return <NewsArticleLayout article={article.id} title={article.title} description={article.summary}
    dateTime={article.published_at} dateLabel={dateLabel}>
    {article.design_credit && <p className="mb-4 break-words text-sm text-[var(--ui-muted)]">Arte por {article.design_credit}</p>}
    <EditorialDocument text={article.body} />
  </NewsArticleLayout>;
}
