'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Newspaper } from 'lucide-react';
import { articleHref, isEditorialArticleId, isNewsArticle, newsArticles } from '@/lib/news/articles';
export default function LinkedNewsCard({ slug }: { slug?: string | null }) {
  const [editorial, setEditorial] = useState<{ id: string; title: string; description: string } | null>(null);
  useEffect(() => {
    if (!isEditorialArticleId(slug)) return;
    const controller = new AbortController();
    void fetch('/api/news/article/' + slug, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const { article } = await response.json();
        if (!controller.signal.aborted && article) setEditorial({ ...article, id: slug });
      }).catch(() => undefined);
    return () => controller.abort();
  }, [slug]);
  const article = isNewsArticle(slug) ? newsArticles[slug] : editorial?.id === slug ? editorial : null;
  if (!slug || !article) return null;
  return (
    <Link prefetch={false}
      href={articleHref(slug)}
      className="my-4 flex gap-4 rounded-2xl border border-ui-accent/20 bg-gradient-to-br from-ui-accent/10 to-transparent p-4 hover:border-ui-accent/50"
    >
      <Newspaper className="mt-1 shrink-0 text-ui-accent" size={28} />
      <span>
        <span className="text-xs font-bold uppercase tracking-wider text-ui-accent">
          Jornal Nooklie
        </span>
        <strong className="mt-1 block text-base text-white">
          {article.title}
        </strong>
        <span className="mt-2 block text-sm leading-6 text-white/60">
          {article.description}
        </span>
      </span>
    </Link>
  );
}
