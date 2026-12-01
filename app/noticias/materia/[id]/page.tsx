import Link from 'next/link';
import { notFound } from 'next/navigation';
import { publishedArticle } from '@/lib/database/d1-team-work';

export const dynamic = 'force-dynamic';

export default async function PublishedArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const article = await publishedArticle(id);
  if (!article) notFound();

  return (
    <main className="min-h-screen px-5 py-10 text-[var(--ui-text)]">
      <article className="mx-auto max-w-3xl">
        <Link href="/noticias" className="font-semibold text-ui-accent hover:underline">Jornal Nooklie</Link>
        <h1 className="mt-5 break-words text-4xl font-black sm:text-5xl">{article.title}</h1>
        <time dateTime={article.published_at} className="mt-4 block text-sm text-[var(--ui-muted)]">
          {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date(article.published_at))}
        </time>
        <p className="mt-5 break-words text-lg text-[var(--ui-muted)]">{article.summary}</p>
        <div className="mt-8 whitespace-pre-wrap break-words text-base leading-8">{article.body}</div>
      </article>
    </main>
  );
}
