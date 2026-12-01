import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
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

  const [intro, ...sections] = article.body.split(/^## ([^\r\n]+)\r?$/m);
  const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' })
    .format(new Date(article.published_at));

  return <NewsArticleLayout article={article.id} title={article.title} description={article.summary}
    dateTime={article.published_at} dateLabel={dateLabel}>
    {intro.trim() && <div className="whitespace-pre-wrap">{intro}</div>}
    {sections.map((heading, index) => index % 2 === 0 && <section key={index}>
      <h2 className="text-2xl font-bold leading-tight sm:text-3xl">{heading.trim()}</h2>
      {sections[index + 1].trim() && <div className="mt-3 whitespace-pre-wrap">{sections[index + 1].trim()}</div>}
    </section>)}
  </NewsArticleLayout>;
}
