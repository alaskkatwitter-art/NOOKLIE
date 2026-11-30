import Link from 'next/link';
import { Newspaper } from 'lucide-react';
import { isNewsArticle, newsArticles } from '@/lib/news/articles';
export default function LinkedNewsCard({ slug }: { slug?: string | null }) {
  if (!isNewsArticle(slug)) return null;
  const article = newsArticles[slug];
  return (
    <Link prefetch={false}
      href={'/noticias/' + slug}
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
