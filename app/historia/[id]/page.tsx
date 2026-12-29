"use client";
import { useTranslation } from '@/components/Language';

import ReportContentButton from '@/components/ReportContentButton';
import { StoryQuestionBoxes } from '@/app/entre-nooks/QuestionBoxes';
import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import { NooklieCloud } from "@/components/NooklieCloud";

import BookDownloads from '@/components/BookDownloads';
import OfflineStoryButton from '@/components/OfflineStoryButton';
import { SpotifyCard } from '@/components/SpotifyLink';
import type { SpotifyLink } from '@/lib/spotify/link';
import AccountBadge from '@/components/AccountBadge';
import Link from 'next/link';
import { ChapterKind, SeriesBook, storyFormats, storyKinds } from '@/lib/stories/metadata';
import {contentMediaUrl} from '@/lib/security/content-media';
import ShareStory from '@/components/ShareStory';
import StoryConnections from '@/components/StoryConnections';
import StoryReadingActions from '@/components/StoryReadingActions';
import StorySynopsis from '@/components/StorySynopsis';
import { chapterPlainText, countChapterWords, readingLabels } from '@/lib/stories/reading-labels';
import { BookOpen } from 'lucide-react';
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type Author = {
  id: string;
  username: string;
  display_name: string | null; verified?: boolean; is_official?: boolean;
  avatar_url: string | null;
};

type Tag = {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  category_slug: string | null;
};

type Chapter = {
  entry_kind?: ChapterKind;
  votes_count?: number;
  id: string;
  story_id: string;
  chapter_number: number;
  title: string;
  body?: string;
  published: boolean;
  created_at: string;
};

type Story = {
  badges?: import('@/lib/discovery/christmas-badge').StoryBadges;
  spotify_link?: SpotifyLink | null;
  series_name?: string;
  series_books?: SeriesBook[];
  story_kind?: keyof typeof storyKinds;
  story_format?: keyof typeof storyFormats;
  feedback_preference?: 'welcome' | 'declined' | '';
  has_content_warnings?: boolean; fandom?: string; work_has_ai?: boolean; cover_has_ai?: boolean; content_warnings?: string; accepts_translation?: boolean;
  id: string;
  author_id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  cover_orientation?: string;
  status: string | null;
  rating: string | null;
  created_at: string;
  updated_at: string;
  author: Author | null;
  coauthors?: { id: string; username: string; display_name: string | null }[];
  allows_download?: boolean;
  tags: Tag[];
  chapters: Chapter[];
  chapter_votes_count?: number;
  views_count?: number;
  readers_count?: number;
  likes: number;
  liked: boolean;
};

const formatCount = new Intl.NumberFormat('pt-BR');

export default function HistoriaPage() {
  const t = useTranslation();
  const params = useParams();
  const router = useRouter();

  const id = params.id as string;

  const [story, setStory] = useState<Story | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [likePending, setLikePending] = useState(false);
  const [likeError, setLikeError] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  async function toggleStoryLike(storyId: string) {
    setLikePending(true);
    setLikeError('');
    try {
      const response = await fetch(`/api/stories/${storyId}/like`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível atualizar a curtida.');
      setStory(current => current?.id === storyId ? { ...current, likes: data.likes, liked: data.liked } : current);
    } catch (error) {
      setLikeError(error instanceof Error ? error.message : 'Não foi possível atualizar a curtida.');
    } finally {
      setLikePending(false);
    }
  }

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedReading, setSavedReading] = useState<{ storyId: string; chapterId: string } | null>(null);


  useEffect(() => {
    if (!id) return;

    async function loadStory() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/api/stories/${id}`, {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Não foi possível carregar a história."
          );
        }

        setStory(data.story || data);
      } catch (err) {
        console.error("Erro ao carregar história:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar a história."
        );
      } finally {
        setLoading(false);
      }
    }

    loadStory();
    void fetch('/api/discovery/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ story_id: id }) }).catch(() => undefined);
  }, [id]);

  useEffect(() => {
    async function loadCurrentUser() {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
        });

        if (!response.ok) {
          setCurrentUserId(null);
          return;
        }

        const data = await response.json();

        setCurrentUserId(
          data?.user?.id ||
            data?.user_id ||
            data?.id ||
            null
        );
      } catch (err) {
        console.error("Erro ao carregar usuário:", err);
        setCurrentUserId(null);
      }
    }

    loadCurrentUser();
  }, []);


  const publishedChapters = story?.chapters?.filter((chapter) => chapter.published) ?? [];
  const firstChapterId = publishedChapters[0]?.id;

  useEffect(() => {
    if (!currentUserId || !firstChapterId || story?.id !== id) return;

    const controller = new AbortController();
    async function loadSavedReading() {
      try {
        const response = await fetch(`/api/reading-progress?chapter=${firstChapterId}&resume=1`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const { chapter_id: chapterId } = await response.json();
        if (!controller.signal.aborted && typeof chapterId === 'string') {
          setSavedReading({ storyId: id, chapterId });
        }
      } catch {
        // The first published chapter stays available if progress cannot be loaded.
      }
    }
    void loadSavedReading();
    return () => controller.abort();
  }, [currentUserId, firstChapterId, id, story?.id]);

  if (loading) {
    return (
      <main data-scroll-pending className="min-h-screen bg-[#0b0710] text-white">
        <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6">
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-ui-accent/20 border-t-pink-400" />

            <p className="text-sm text-white/50">
              {t("Carregando história...")}
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (error || !story) {
    return (
      <main className="min-h-screen bg-[#0b0710] text-white">
        <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6">
          <div className="text-center">
            <div className="mb-4 text-5xl">
              <NooklieCloud size={28} />
            </div>

            <h1 className="mb-2 text-2xl font-semibold">
              {t("História não encontrada")}
            </h1>

            <p className="mb-6 text-sm text-white/50">
              {error ||
                "Essa história não existe ou não está disponível."}
            </p>


          </div>
        </div>
      </main>
    );
  }

  const isOwner = currentUserId === story.author_id;
  const savedChapter = currentUserId && savedReading?.storyId === story.id
    ? publishedChapters.find((chapter) => chapter.id === savedReading.chapterId)
    : undefined;
  const readingChapterId = savedChapter?.id ?? firstChapterId;
  const chapterCount = `${publishedChapters.length} ${publishedChapters.length === 1 ? 'capítulo' : 'capítulos'}`;
  const labels = readingLabels(publishedChapters);
  const words = publishedChapters.reduce((total, chapter) => total + countChapterWords(chapter.body ?? ''), 0);
  const preview = chapterPlainText(publishedChapters[0]?.body ?? '').replace(/\s+/g, ' ').trim();
  const workLabels = [
    story.story_kind && storyKinds[story.story_kind],
    story.feedback_preference || story.fandom || story.series_name ||
      story.tags?.find((tag) => tag.category_slug === 'genre')?.name ||
      (story.story_format && storyFormats[story.story_format]),
  ].filter(Boolean).join(' · ');

  return (
    <main className="min-h-screen bg-[#0b0710] text-white">
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div data-story-cover={story.cover_orientation} className="story-summary grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-4 rounded-3xl border border-white/10 p-4 min-[380px]:grid-cols-[6rem_minmax(0,1fr)] sm:p-7 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-9 lg:p-9">
          <div className="contents lg:flex lg:flex-col lg:gap-4">
            <div data-cover-orientation={story.cover_orientation} className="story-summary-cover relative col-start-1 row-span-2 row-start-1 flex aspect-[2/3] w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#29172b] shadow-xl lg:rounded-2xl">
              {story.cover_url ? (
                <img
                  src={contentMediaUrl(story.cover_url)}
                  alt={`Capa de ${story.title}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 p-2 text-center text-xs text-ui-accent/75">
                  <BookOpen size={24} aria-hidden="true" />
                  <span>{t("Sem capa")}</span>
                </div>
              )}
              <ChristmasStoryBadge storyId={story.id} badges={story.badges} />
            </div>

            {story.author && (
              <Link
                href={`/perfil/${encodeURIComponent(story.author.username)}`}
                className="story-summary-author col-start-2 row-start-2 flex min-w-0 items-center gap-2 rounded-xl text-ui-accent hover:text-ui-accent lg:gap-3 lg:border lg:border-white/10 lg:bg-black/20 lg:p-3"
              >
                {story.author.avatar_url ? (
                  <img
                    src={contentMediaUrl(story.author.avatar_url)}
                    alt=""
                    className="size-8 shrink-0 rounded-full object-cover lg:size-10"
                  />
                ) : (
                  <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ui-accent/20 text-sm font-semibold text-ui-accent lg:size-10">
                    {story.author.username?.charAt(0).toUpperCase() || '?'}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-white/65">{t("Escrito por")}</p>
                  <p className="wrap-anywhere text-sm font-semibold">
                    {story.author.display_name || story.author.username}<AccountBadge account={story.author} />
                  </p>
                </div>
              </Link>
            )}
          </div>

          <div className="contents lg:block lg:min-w-0">
            <div className="story-summary-title col-start-2 row-start-1 min-w-0">
              {workLabels && (
                <p className="mb-2 wrap-anywhere text-xs font-semibold text-ui-accent sm:text-sm">{workLabels}</p>
              )}
              <div className="story-summary-heading">
                <h1 className="min-w-0 wrap-anywhere text-2xl leading-tight font-bold tracking-tight text-[var(--ui-text)] sm:text-4xl lg:text-5xl">
                  {story.title}
                </h1>
              </div>
              {!!story.coauthors?.length && <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm text-white/75">
                <span>{t("Em coautoria com")}</span>
                {story.coauthors.map(person => <Link key={person.id} href={`/perfil/${encodeURIComponent(person.username)}`}
                  className="text-ui-accent underline">{person.display_name || '@' + person.username}</Link>)}
              </p>}
              <ul aria-label="Detalhes da obra" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/75 sm:text-sm">
                {story.status && (
                  <li className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-emerald-200">{story.status}</li>
                )}
                {story.rating && (
                  <li className="rounded-full bg-white/10 px-2.5 py-1" aria-label={`Classificação indicativa: ${story.rating}`}>
                    {/^[0-9]+$/.test(story.rating) ? `${story.rating}+` : story.rating}
                  </li>
                )}
                <li className="px-1">{chapterCount}</li>
              </ul>
              {story.views_count != null && story.readers_count != null && (
                <section aria-label="Estatísticas da história" className="mt-4">
                  <dl className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ui-accent/80 sm:text-sm">
                    <div><dt>{t("Visitas registradas")}</dt><dd className="font-bold text-white">{formatCount.format(story.views_count)}</dd></div>
                    <div><dt>{t("Leitores únicos")}</dt><dd className="font-bold text-white">{formatCount.format(story.readers_count)}</dd></div>
                    <div><dt>{t("Palavras publicadas")}</dt><dd className="font-bold text-white">{formatCount.format(words)}</dd></div>
                  </dl>
                  <p className="mt-2 text-xs text-white/55">{t("Uma visita por conta e por dia. Leitores são contas com leitura registrada.")}</p>
                </section>
              )}
            </div>

            <div className="story-summary-body col-span-2 row-start-3 min-w-0 border-t border-white/10 pt-4 lg:mt-6 lg:pt-5">
              <section aria-labelledby="sinopse-obra">
                <h2 id="sinopse-obra" className="mb-2 text-lg font-semibold text-[var(--ui-text)]">{t("Sinopse")}</h2>
                {story.description?.trim() ? (
                  <StorySynopsis key={story.id} text={story.description} />
                ) : (
                  <p className="text-sm text-white/70">{t("Esta obra ainda não tem sinopse.")}</p>
                )}
              </section>

              <SpotifyCard value={story.spotify_link} label="Trilha da história" />

              <Link href={`/nookview?story=${encodeURIComponent(story.id)}`} className="mt-4 inline-flex min-h-11 items-center border border-ui-accent/30 px-4 text-sm font-bold text-ui-accent">{t("Avaliar e resenhar no Nookview")}</Link>
              {story.allows_download && publishedChapters.length > 0 && <BookDownloads id={story.id} />}

              {!!story.tags?.length && (
                <ul aria-label="Tags da obra" className="mt-4 flex flex-wrap gap-2">
                  {story.tags.map((tag) => (
                    <li key={tag.id} className="max-w-full rounded-full border border-ui-accent/15 bg-ui-accent/5 px-3 py-1 wrap-anywhere text-xs text-ui-accent/85">
                      #{tag.name}
                    </li>
                  ))}
                </ul>
              )}

              {(story.has_content_warnings || story.content_warnings) && (
                <section aria-labelledby="avisos-obra" className="story-content-warnings mt-5 rounded-xl border p-3 text-sm">
                  <h2 id="avisos-obra" className="font-semibold">{t("Avisos de conteúdo e gatilhos")}</h2>
                  <p className="mt-2 wrap-anywhere whitespace-pre-wrap">{story.content_warnings || 'O autor sinalizou temas sensíveis sem detalhar os avisos.'}</p>
                </section>
              )}

              {likeError && <p role="alert" className="mt-3 text-sm text-[var(--ui-text)]">{likeError}</p>}
              {showPreview && preview && <section className="story-content-warnings mt-4 rounded-xl border p-4" aria-label="Prévia da história"
                onCopy={event => event.preventDefault()} onCut={event => event.preventDefault()}>
                <h2 className="mb-2 font-semibold">{publishedChapters[0].title || labels.get(firstChapterId!)?.label}</h2>
                <p className="leading-7">{preview.slice(0, 700)}{preview.length > 700 ? '…' : ''}</p>
              </section>}
              {readingChapterId && (
                <div className="mt-5 flex flex-wrap items-start gap-2">
                  <Link
                    href={`/capitulo/${readingChapterId}`}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ui-action px-5 py-3 text-center text-sm font-bold text-ui-on-action transition hover:bg-ui-action-end sm:flex-none"
                  >
                    <BookOpen size={18} aria-hidden="true" />
                    {savedChapter ? t('Continuar leitura') : t('Começar a ler')}
                  </Link>
                  <button type="button" className="discovery-secondary" aria-pressed={story.liked}
                    disabled={likePending} onClick={() => void toggleStoryLike(story.id)}>
                    <NooklieCloud size={18} /> {story.liked ? 'Curtida' : 'Curtir história'} · {formatCount.format(story.likes)}
                  </button>
                  {preview && <button type="button" className="discovery-secondary" aria-expanded={showPreview}
                    onClick={() => setShowPreview(value => !value)}>{showPreview ? t('Fechar prévia') : t('Ler prévia')}</button>}
                  <StoryReadingActions storyId={story.id} />
                  <ShareStory storyId={story.id} />
                  {currentUserId && story.story_kind !== 'original' && <StoryConnections key={story.id} mode="gift" storyId={story.id} />}
                </div>
              )}

              {!isOwner && <ReportContentButton key={story.id} storyId={story.id} />}

              {currentUserId && publishedChapters.length > 0 && (
                story.allows_download ? (
                  <OfflineStoryButton key={story.id} id={story.id} />
                ) : (
                  <p className="mt-3 text-sm text-white/70">
                    {t("A leitura offline fica disponível quando a pessoa autora permite o download da obra.")}
                  </p>
                )
              )}

              {isOwner && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/editar-historia/${story.id}`} className="rounded-xl border border-ui-accent/25 bg-ui-accent/10 px-4 py-2.5 text-sm font-medium text-ui-accent hover:bg-ui-accent/20">
                    {t("Editar obra")}
                  </Link>
                  <Link href={`/historia/${story.id}/novo-capitulo`} className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10">
                    {t("Novo capítulo")}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        <StoryQuestionBoxes storyId={story.id} />
        <section aria-labelledby="sumario-obra" className="mt-9 sm:mt-12">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-[0.2em] text-ui-accent/60">
                {t("Sumário")}
              </p>

              <h2 id="sumario-obra" className="text-2xl font-semibold">
                {t("Capítulos")}
              </h2>
            </div>

            <span className="text-sm text-white/30">
              {chapterCount}{story.chapter_votes_count != null && ' · ' + formatCount.format(story.chapter_votes_count) + ' votos nos capítulos'}
            </span>
          </div>

          {publishedChapters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
              <div className="mb-3 text-4xl">
                📖
              </div>

              <h3 className="mb-2 font-medium text-white/70">
                {t("Ainda não existem capítulos")}
              </h3>

              <p className="text-sm text-white/30">
                {t("Essa história ainda não possui capítulos publicados.")}
              </p>

              {isOwner && (
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/historia/${story.id}/novo-capitulo`
                    )
                  }
                  className="mt-5 rounded-xl bg-ui-action px-5 py-3 text-sm font-medium text-ui-on-action transition hover:bg-ui-action-end"
                >
                  {t("Criar primeiro capítulo")}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {publishedChapters.map((chapter) => (
                <div key={chapter.id} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/capitulo/${chapter.id}`
                    )
                  }
                  className="group flex w-full items-center justify-between gap-5 rounded-2xl border border-white/5 bg-white/[0.025] px-5 py-5 text-left transition hover:border-ui-accent/20 hover:bg-ui-accent/[0.04]"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ui-accent/10 text-sm font-semibold text-ui-accent">
                      {labels.get(chapter.id)?.badge}
                    </div>

                    <div className="min-w-0">
                      <p className="mb-1 text-xs text-white/30">
                        {labels.get(chapter.id)?.label}
                      </p>

                      <h3 className="truncate font-medium text-white/80 transition group-hover:text-ui-accent">
                        {chapter.title}
                      </h3>
                      {chapter.votes_count != null && <p className="mt-1 text-xs text-[var(--ui-muted)]">
                        {formatCount.format(chapter.votes_count)} {chapter.votes_count === 1 ? 'voto' : 'votos'}
                      </p>}
                    </div>
                  </div>

                  <span className="shrink-0 text-xl text-white/20 transition group-hover:translate-x-1 group-hover:text-ui-accent">
                    →
                  </span>
                </button>
                {isOwner && <Link href={`/editar-historia/${story.id}?chapter=${chapter.id}`}
                  className="ml-5 inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent">{t("Editar capítulo")}</Link>}
                </div>
              ))}
            </div>
          )}
        </section>
        {!!story.series_books?.length && (
          <section aria-label="Ordem de leitura da série" className="mt-8 rounded-2xl border border-ui-accent/20 bg-gradient-to-br from-[#321729] to-[#171018] p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">{t("Ordem de leitura")}</p>
            <h2 className="mt-2 text-xl font-bold">{story.series_name}</h2>
            <ol className="mt-4 space-y-2">
              {story.series_books.map(book => <li key={book.id}>{book.id === story.id ? (
                <span aria-current="page" className="block rounded-xl bg-ui-accent/10 p-3 text-ui-accent">Volume {book.series_volume} · {book.title}</span>
              ) : (
                <Link href={`/historia/${book.id}`} className="block rounded-xl border border-white/10 p-3 hover:border-ui-accent/50">Volume {book.series_volume} · {book.title}</Link>
              )}</li>)}
            </ol>
          </section>
        )}
        <section aria-label="Informações da obra" className="mt-8 space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-4 text-sm leading-6 text-white/75">
          {story.story_kind && <p><strong>{t("Tipo de obra")}</strong> · {storyKinds[story.story_kind]}{story.story_format && ` · ${storyFormats[story.story_format]}`}</p>}
          {story.feedback_preference && <p><strong>{t("Críticas e resenhas")}</strong> · {story.feedback_preference === 'welcome' ? 'A autoria aceita críticas e resenhas.' : 'A autoria prefere não receber críticas e resenhas.'}</p>}
          {story.fandom && <p><strong>Fandom</strong> · {story.fandom.split(',').map(name => name.trim()).filter(Boolean).join(', ')}</p>}
          {story.work_has_ai && <p className="text-ui-accent">{t("Esta obra tem IA")}</p>}
          {story.cover_has_ai && <p className="text-ui-accent">{t("Esta capa tem IA")}</p>}
          <p>{story.accepts_translation ? 'O autor aceita propostas de tradução. Solicite autorização antes de publicar.' : 'Traduções não autorizadas. Consulte o autor antes de traduzir.'}</p>
        </section>
      </section>
    </main>
  );
}
