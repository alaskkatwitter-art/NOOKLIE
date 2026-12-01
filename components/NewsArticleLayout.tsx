import type { ReactNode } from 'react';
import Link from 'next/link';
import NewsComments from './NewsComments';
import ShareNews from './ShareNews';

export default function NewsArticleLayout({ article, title, description, dateTime, dateLabel, children }: {
  article: string;
  title: string;
  description: string;
  dateTime: string;
  dateLabel: string;
  children: ReactNode;
}) {
  return <main className="min-h-screen px-5 py-10 text-[var(--ui-text)] sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">
        Voltar ao Jornal Nooklie
      </Link>
      <article className="mt-6 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
        <header>
          <p className="text-sm font-bold text-ui-accent">Jornal Nooklie</p>
          <p className="mt-2 text-sm text-[var(--ui-muted)]"><time dateTime={dateTime}>{dateLabel}</time> · Equipe Nooklie</p>
          <h1 className="mt-5 break-words text-3xl font-black leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-5 break-words text-lg leading-8">{description}</p>
        </header>
        <div className="mt-8 space-y-8 break-words leading-7">{children}</div>
      </article>
      <ShareNews slug={article} title={title} />
      <NewsComments article={article} />
    </div>
  </main>;
}
