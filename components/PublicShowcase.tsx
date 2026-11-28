'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, Feather, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { contentMediaUrl } from '@/lib/security/content-media';

type Author = {
  username: string;
  display_name: string | null;
};

type Story = Author & {
  id: string;
  title: string;
  cover_url: string | null;
  story_kind: string;
  fandom: string;
  rating: string;
};

type Showcase = {
  stories: Story[];
  authors: (Author & { avatar_url: string | null; chapters: number })[];
};

export default function PublicShowcase() {
  const [shelf, setShelf] = useState<Showcase>();
  const [failed, setFailed] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const showNavigation = Boolean(shelf && shelf.stories.length > 2);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public-showcase', { signal: controller.signal, credentials: 'omit' })
      .then(response => {
        if (!response.ok) throw new Error('Vitrine indisponível');
        return response.json() as Promise<Showcase>;
      })
      .then(data => { if (!controller.signal.aborted) setShelf(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  function move(direction: number) {
    const list = strip.current;
    if (!list) return;
    list.scrollBy({
      left: direction * list.clientWidth * 0.9,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <>
      <section aria-labelledby="public-stories-title" className="pb-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="public-stories-title" className="text-2xl font-bold sm:text-3xl">Histórias da comunidade</h2>
          <div className="flex items-center gap-2">
            <Link href="/explorar" className="mr-2 text-sm font-semibold text-[#ffacd3] hover:underline">Ver todas</Link>
            {showNavigation && (
              <>
                <button type="button" aria-label="Histórias anteriores" aria-controls="public-stories" className="public-shelf-button" onClick={() => move(-1)}><ArrowLeft size={18} aria-hidden="true" /></button>
                <button type="button" aria-label="Próximas histórias" aria-controls="public-stories" className="public-shelf-button" onClick={() => move(1)}><ArrowRight size={18} aria-hidden="true" /></button>
              </>
            )}
          </div>
        </div>
        {shelf?.stories.length ? (
          <ul ref={strip} id="public-stories" className="public-story-strip flex snap-x gap-4 overflow-x-auto px-1 pb-4">
            {shelf.stories.map(story => (
              <li key={story.id} className="w-[8.75rem] shrink-0 snap-start sm:w-40">
                <Link href={`/historia/${story.id}`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-300">
                  <div className="relative grid aspect-[3/4] place-items-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#593550] to-[#241927] text-pink-200">
                    {story.cover_url ? (
                      <img src={contentMediaUrl(story.cover_url, 'cover')} alt="" width={160} height={213} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-opacity motion-reduce:transition-none group-hover:opacity-85" />
                    ) : <BookOpen size={35} aria-hidden="true" />}
                  </div>
                  <p className="mt-2 truncate text-[11px] font-semibold tracking-wide text-[#ffacd3]">{story.story_kind === 'original' ? 'Original' : story.fandom || 'Fanfic'}</p>
                  <h3 className="mt-0.5 line-clamp-2 text-sm font-bold group-hover:text-pink-200">{story.title}</h3>
                  <p className="mt-1 truncate text-xs text-white/65">{story.display_name || `@${story.username}`}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="rounded-xl border border-white/10 px-4 py-5 text-sm text-white/70">
            {failed ? 'A vitrine está indisponível no momento.' : shelf ? 'As histórias públicas vão aparecer aqui.' : 'Carregando histórias…'}
          </p>
        )}
      </section>
      {shelf && shelf.authors.length > 0 && (
        <section aria-labelledby="public-authors-title" className="pb-12">
          <h2 id="public-authors-title" className="flex items-center gap-2 text-2xl font-bold"><Feather size={22} className="text-[#ffacd3]" aria-hidden="true" /> Autores do mês</h2>
          <p className="mb-4 mt-1 text-sm text-white/65">Quem mais publicou capítulos de histórias públicas neste mês.</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shelf.authors.map(author => (
              <li key={author.username}>
                <Link href={`/perfil/${encodeURIComponent(author.username)}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-[#1e151f] px-4 py-3 transition-colors hover:border-pink-300/45 focus-visible:outline-2 focus-visible:outline-pink-300">
                  <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#42283c] text-pink-200">
                    {author.avatar_url ? <img src={contentMediaUrl(author.avatar_url)} loading="lazy" width={44} height={44} alt="" className="size-full object-cover" /> : <UserRound size={20} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{author.display_name || `@${author.username}`}</span>
                    <span className="block truncate text-xs text-white/65">{author.chapters} {author.chapters === 1 ? 'capítulo publicado' : 'capítulos publicados'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
