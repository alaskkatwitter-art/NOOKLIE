'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { contentMediaUrl } from '@/lib/security/content-media';
import type { ExploreStory } from './ExplorarContent';

const genres = [
  ['Romance', 'romance'],
  ['Terror', 'horror'],
  ['Fantasia', 'fantasy'],
  ['Mistério', 'mystery'],
  ['Suspense', 'thriller'],
] as const;

export default function StoryShelves() {
  const [shelves, setShelves] = useState<{ genre: string; stories: ExploreStory[] }[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    for (const [genre, tag] of genres) {
      void fetch('/api/explore?includeTag=' + tag, { signal: controller.signal })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          if (!controller.signal.aborted && data?.stories?.length) {
            setShelves(current => [...current, { genre, stories: data.stories.slice(0, 10) }]);
          }
        }).catch(() => {});
    }
    return () => controller.abort();
  }, []);

  return <div className="space-y-6 pb-7">{genres.map(([genre, tag]) => {
    const shelf = shelves.find(item => item.genre === genre);
    if (!shelf) return null;
    return <section key={genre} aria-label={'Histórias de ' + genre.toLowerCase()} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Histórias de {genre.toLowerCase()}</h2>
        <Link className="py-2 text-sm font-semibold text-ui-accent hover:underline" href={'/explorar?includeTag=' + tag}>Ver todas</Link>
      </div>
      <ul className="flex snap-x gap-3 overflow-x-auto pb-3">
        {shelf.stories.map(story => <li className="w-28 shrink-0 snap-start sm:w-36" key={story.id}>
          <Link prefetch={false} href={'/historia/' + story.id} className="group block">
            <div className="mb-2 grid aspect-[2/3] place-items-center overflow-hidden rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)]">
              {story.cover_url ? <img src={contentMediaUrl(story.cover_url,'cover')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                : <BookOpen size={24} className="text-ui-accent" aria-hidden="true" />}
            </div>
            <span className="line-clamp-2 text-sm font-semibold group-hover:text-ui-accent">{story.title}</span>
          </Link>
        </li>)}
      </ul>
    </section>;
  })}</div>;
}
