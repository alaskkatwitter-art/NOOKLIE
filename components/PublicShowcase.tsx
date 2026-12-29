'use client';
import { useTranslation } from '@/components/Language';


import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Feather, UserRound } from 'lucide-react';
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
  cover_orientation?: string;
  story_kind: string;
  fandom: string;
  rating: string;
};

type Showcase = {
  stories: Story[];
  authors: (Author & { avatar_url: string | null; chapters: number })[];
};

export default function PublicShowcase() {
  const t = useTranslation();
  const [shelf, setShelf] = useState<Showcase>();
  const [failed, setFailed] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const storyCount = shelf?.stories.length ?? 0;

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

  function selectStory(index: number) {
    setSelectedIndex(index);
    const list = strip.current;
    const item = list?.children.item(index);
    if (!list || !(item instanceof HTMLElement)) return;

    const left = list.scrollLeft + item.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({
      left: left - (list.clientWidth - item.offsetWidth) / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  const selectedStory = shelf?.stories[selectedIndex];

  return (
    <>
      <section aria-labelledby="public-stories-title" className="editorial-shelf">
        <div className="editorial-shelf-heading">
          <h2 id="public-stories-title">{t("Histórias da comunidade")}</h2>
          <Link href="/explorar" className="editorial-text-link">{t("Ver todas")} <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
        {selectedStory && shelf ? (
          <>
            <ul ref={strip} id="public-stories" className="editorial-shelf-strip" aria-label="Escolher obra em destaque">
              {shelf.stories.map((story, index) => (
                <li key={story.id}>
                  <button type="button" data-cover-orientation={story.cover_orientation} className="editorial-shelf-cover relative" aria-controls="public-story-detail" aria-pressed={selectedIndex === index} aria-label={story.title} onClick={() => selectStory(index)}>
                    {story.cover_url ? (
                      <img src={contentMediaUrl(story.cover_url, 'cover')} alt="" width={128} height={176} loading="lazy" />
                    ) : <BookOpen size={27} aria-hidden="true" />}
                    <span>{story.title}</span>
                    {story.cover_url && <ChristmasStoryBadge storyId={story.id} top />}
                  </button>
                </li>
              ))}
            </ul>
            <div className="editorial-shelf-toolbar">
              {storyCount > 1 && <button type="button" aria-label={t("História anterior")} aria-controls="public-story-detail" className="public-shelf-button" disabled={selectedIndex === 0} onClick={() => selectStory(selectedIndex - 1)}><ArrowLeft size={19} aria-hidden="true" /></button>}
              <div id="public-story-detail" className="editorial-shelf-detail">
                <div aria-live="polite" aria-atomic="true">
                  <p className="editorial-story-kind">{selectedStory.story_kind === 'original' ? 'Original' : selectedStory.fandom || 'Fanfic'}</p>
                  <h3>{selectedStory.title}</h3>
                  <p className="editorial-story-author">{selectedStory.display_name || `@${selectedStory.username}`}</p>
                </div>
                <Link href={`/historia/${selectedStory.id}`} className="editorial-text-link" aria-label={`${t("Ver história")}: ${selectedStory.title}`}>{t("Ver história")} <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </div>
              {storyCount > 1 && <button type="button" aria-label={t("Próxima história")} aria-controls="public-story-detail" className="public-shelf-button" disabled={selectedIndex === storyCount - 1} onClick={() => selectStory(selectedIndex + 1)}><ArrowRight size={19} aria-hidden="true" /></button>}
            </div>
          </>
        ) : (
          <p role="status" className="rounded-xl border border-white/10 px-4 py-5 text-sm text-white/70">
            {failed ? t('A vitrine está indisponível no momento.') : shelf ? t('As histórias públicas vão aparecer aqui.') : t('Carregando histórias…')}
          </p>
        )}
      </section>
      {shelf && shelf.authors.length > 0 && (
        <section aria-labelledby="public-authors-title" className="editorial-discovery-section pb-10">
          <h2 id="public-authors-title" className="flex items-center gap-2 text-2xl font-bold"><Feather size={22} className="text-ui-accent" aria-hidden="true" /> {t("Autores do mês")}</h2>
          <p className="mb-4 mt-1 text-sm text-white/65">{t("Quem mais publicou capítulos de histórias públicas neste mês.")}</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shelf.authors.map(author => (
              <li key={author.username}>
                <Link href={`/perfil/${encodeURIComponent(author.username)}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-[#1e151f] px-4 py-3 transition-colors hover:border-ui-accent/45 focus-visible:outline-2 focus-visible:outline-ui-accent">
                  <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#42283c] text-ui-accent">
                    {author.avatar_url ? <img src={contentMediaUrl(author.avatar_url)} loading="lazy" width={44} height={44} alt="" className="size-full object-cover" /> : <UserRound size={20} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{author.display_name || `@${author.username}`}</span>
                    <span className="block truncate text-xs text-white/65">{author.chapters} {author.chapters === 1 ? t('capítulo publicado') : t('capítulos publicados')}</span>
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
