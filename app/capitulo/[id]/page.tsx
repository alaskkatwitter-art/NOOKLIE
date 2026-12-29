'use client';
import { useTranslation } from '@/components/Language';

import { SpotifyCard } from '@/components/SpotifyLink';
import type { SpotifyLink } from '@/lib/spotify/link';
import ChapterPolls, { type ChapterPoll } from '@/components/ChapterPolls';
import ChapterHighlights, { type ChapterHighlight } from '@/components/ChapterHighlights';
import ChapterBanner from '@/components/ChapterBanner';
import '@/components/chapter-glossary.css';
import { chapterDefinitionAttribute, chapterDefinitionSelector } from '@/lib/stories/chapter-glossary';

import AccountBadge from '@/components/AccountBadge';
import Link from 'next/link';
import { BookOpen, ChevronLeft, ChevronRight, List, Maximize2, Minimize2, X } from 'lucide-react';
import { countChapterWords, readingLabels } from '@/lib/stories/reading-labels';
import { chapterKinds, type ChapterKind, type SeriesBook } from '@/lib/stories/metadata';
import { AuReader } from '@/components/NookAU';
import {contentMediaUrl} from '@/lib/security/content-media';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react';
import { useParams, useRouter } from 'next/navigation';
import ChapterEngagement from '@/components/ChapterEngagement';
import InlineCommentMarkers from '@/components/InlineCommentMarkers';
import ReadingProgressTracker from '@/components/ReadingProgressTracker';
import ReaderSettings from '@/app/components/ReaderSettings';
import { useReaderPreferences } from '@/lib/reader/use-reader-preferences';
import { readerFontFamily } from '@/lib/reader/preferences';

type Chapter = {
  spotify_link?: SpotifyLink | null;
  id: string;
  story_id?: string;
  entry_kind?: ChapterKind;
  chapter_number: number;
  title: string;
  body?: string;
  banner_url?:string|null;
  published?: boolean;
  created_at?: string;
  author_notes?: string | null;
  original_published_at?: string | null;
  republished_at?: string | null;
  updated_at?: string | null;
  publication_status?: string;
};

type ChapterMedia = {
  id: string;
  url?: string;
  image_url?: string;
  media_url?: string;
  type?: string;
  mime_type?: string;
  position?: number;
};

type Sticker = {
  id: string;
  image_url: string;
  created_at: string;
  last_used_at: string | null;
};

type Comment = {
  id: string;
  chapter_id: string;
  user_id: string;
  body: string;
  selected_text: string | null;
  start_offset: number | null;
  parent_comment_id: string | null;
  chapter_media_id?: string | null;
  sticker_id: string | null;
  created_at: string;
  profiles?: {
    username: string;
    display_name: string | null; verified?: boolean; is_official?: boolean;
    avatar_url: string | null;
  } | null;
  user_stickers?: {
    id: string;
    image_url: string;
  } | null;
};

type CommentGroup = {
  comments: Comment[];
  start: number;
  end: number;
};

export default function CapituloPage() {
  const t = useTranslation();
  const params = useParams();
  const router = useRouter();

  const id = String(params.id);
  const reader = useReaderPreferences();
  const [wideReading, setWideReading] = useState(false);
  useEffect(() => {
    try { setWideReading(localStorage.getItem('nooklie:reader:wide') === '1'); } catch { /* Optional browser preference. */ }
  }, []);
  const chapterBodyRef = useRef<HTMLElement | null>(null);
  const definitionDialog = useRef<HTMLDialogElement>(null);
  const [activeDefinition, setActiveDefinition] = useState<{ term: string; meaning: string } | null>(null);
  const [readerTools, setReaderTools] = useState<{ chapterId: string; polls: ChapterPoll[]; highlights: ChapterHighlight[] } | null>(null);
  const readerData = readerTools?.chapterId === id ? readerTools : null;

  const fileInputRef =
    useRef<HTMLInputElement | null>(null);

  const [chapter, setChapter] =
    useState<Chapter | null>(null);

  const [media, setMedia] =
    useState<ChapterMedia[]>([]);

  const [previousChapter, setPreviousChapter] =
    useState<Chapter | null>(null);

  const [nextBook, setNextBook] = useState<SeriesBook | null>(null);
  const [storyInfo, setStoryInfo] = useState<{ id: string; title: string } | null>(null);
  const [nextChapter, setNextChapter] =
    useState<Chapter | null>(null);

  const [chapters, setChapters] =
    useState<Chapter[]>([]);

  const [comments, setComments] =
    useState<Comment[]>([]);

  const [stickers, setStickers] =
    useState<Sticker[]>([]);

  const contentsDialog = useRef<HTMLDialogElement>(null);

  const [commentFilter, setCommentFilter] = useState<'all' | 'general' | 'selection' | 'image'>('all');
  const [commentOrder, setCommentOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedText, setSelectedText] =
    useState('');

  const [selectionOffset, setSelectionOffset] =
    useState<number | null>(null);

  const [showCommentBox, setShowCommentBox] =
    useState(false);

  const [replyingToComment, setReplyingToComment] = useState<Comment | null>(null);
  const [commentText, setCommentText] =
    useState('');

  const [sendingComment, setSendingComment] =
    useState(false);

  const [showStickers, setShowStickers] =
    useState(false);

  const [selectedSticker, setSelectedSticker] =
    useState<Sticker | null>(null);

  const [uploadingSticker, setUploadingSticker] =
    useState(false);

  const [activeCommentGroup, setActiveCommentGroup] =
    useState<Comment[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [likes, setLikes] =
    useState(0);

  const [liked, setLiked] =
    useState(false);

  const [liking, setLiking] =
    useState(false);

  const [commentMode, setCommentMode] =
    useState<'general' | 'selection'>(
      'general'
    );

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void fetch(`/api/chapters/${id}/reader-tools`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) setReaderTools({ ...data, chapterId: id });
      }).catch(() => undefined);
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!id) {
      return;
    }

    let cancelled = false;

    async function loadChapter() {
      try {
        setLoading(true);
        setError('');

        const response = await fetch(
          `/api/chapters/${id}`,
          {
            cache: 'no-store',
          }
        );

        const text =
          await response.text();

        let data: any = null;

        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(
            'A API do capítulo retornou uma resposta inválida.'
          );
        }

        if (!response.ok) {
          throw new Error(
            data?.error ||
              'Não foi possível carregar o capítulo.'
          );
        }

        if (!data?.chapter) {
          throw new Error(
            'Capítulo não encontrado.'
          );
        }

        if (cancelled) {
          return;
        }

        setChapter(data.chapter);
        setNextBook(null);

        setMedia(
          Array.isArray(data.media)
            ? data.media
            : []
        );

        setPreviousChapter(
          data.previousChapter || null
        );

        setNextChapter(
          data.nextChapter || null
        );

        setLoading(false);

        void loadStory(
          data.chapter.story_id
        );

        void loadComments();
        void loadStickers();
        void loadLikes();
      } catch (caughtError) {
        if (cancelled) {
          return;
        }

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Não foi possível carregar o capítulo.'
        );

        setLoading(false);
      }
    }

    async function loadStory(
      storyId?: string
    ) {
      if (!storyId) {
        return;
      }

      try {
        const response = await fetch(
          `/api/stories/${storyId}`,
          {
            cache: 'no-store',
          }
        );

        if (!response.ok) {
          return;
        }

        const data =
          await response.json();

        if (!cancelled) {
          if (typeof data.story?.title === 'string') {
            setStoryInfo({ id: storyId, title: data.story.title });
          }
          const books: SeriesBook[] = data.story?.series_books ?? [];
          const current = books.findIndex(book => book.id === storyId);
          setNextBook(current >= 0 && data.story?.status === 'Concluída' ? books[current + 1] ?? null : null);
          setChapters(
            Array.isArray(data.chapters)
              ? data.chapters.filter((entry: Chapter) => entry.published || entry.id === id)
              : []
          );
        }
      } catch {
        // O sumário é opcional.
      }
    }

    async function loadComments() {
      try {
        const response =
          await fetch(
            `/api/comments?chapter_id=${id}`,
            {
              cache: 'no-store',
            }
          );

        if (!response.ok) {
          return;
        }

        const data =
          await response.json();

        if (!cancelled) {
          setComments(
            Array.isArray(data.comments)
              ? data.comments
              : []
          );
        }
      } catch {
        // Comentários são opcionais.
      }
    }

    async function loadStickers() {
      try {
        const response =
          await fetch('/api/stickers', {
            cache: 'no-store',
          });

        if (!response.ok) {
          return;
        }

        const data =
          await response.json();

        if (!cancelled) {
          setStickers(
            Array.isArray(data.stickers)
              ? data.stickers
              : []
          );
        }
      } catch {
        // Figurinhas são opcionais.
      }
    }

    async function loadLikes() {
      try {
        const response =
          await fetch(
            `/api/chapters/${id}/like`,
            {
              cache: 'no-store',
            }
          );

        const data =
          await response.json();

        if (!response.ok) {
          return;
        }

        if (!cancelled) {
          setLikes(
            Number(data.likes) || 0
          );

          setLiked(
            Boolean(data.liked)
          );
        }
      } catch {
        // Curtidas são opcionais.
      }
    }

    void loadChapter();

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleLike() {
    if (liking) {
      return;
    }

    setLiking(true);
    setError('');

    try {
      const response =
        await fetch(
          `/api/chapters/${id}/like`,
          {
            method: 'POST',
          }
        );

      const data =
        await response.json();

      if (response.status === 401) {
        setError(
          data.error ||
            'Você precisa estar logado para curtir capítulos.'
        );
        return;
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível alterar a curtida.'
        );
      }

      setLikes(
        Number(data.likes) || 0
      );

      setLiked(
        Boolean(data.liked)
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Não foi possível alterar a curtida.'
      );
    } finally {
      setLiking(false);
    }
  }

  const [commentImageId, setCommentImageId] = useState<string | null>(null);

  function commentOnImage(image: ChapterMedia) {
    openGeneralComment();
    setCommentImageId(image.id);
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('[data-comment-composer]')?.focus(), 0);
  }

  function openGeneralComment() {
    setReplyingToComment(null);
    setCommentImageId(null);
    setCommentMode('general');
    setSelectedText('');
    setSelectionOffset(null);
    setCommentText('');
    setSelectedSticker(null);
    setShowStickers(false);
    setShowCommentBox(true);
  }

  function openSelectionComment({ start, quote }: { start: number; quote: string }) {
    setReplyingToComment(null);
    setCommentImageId(null);
    setCommentMode('selection');
    setSelectedText(quote);
    setSelectionOffset(start);
    setCommentText('');
    setSelectedSticker(null);
    setShowStickers(false);
    setShowCommentBox(true);
  }

  function cancelComment() {
    setReplyingToComment(null);
    setShowCommentBox(false);
    setCommentText('');
    setSelectedText('');
    setSelectionOffset(null);
    setShowStickers(false);
    setSelectedSticker(null);
    setCommentImageId(null);
    setCommentMode('general');

    window
      .getSelection()
      ?.removeAllRanges();
  }

  async function handleStickerUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file =
      event.target.files?.[0];

    event.target.value = '';

    if (!file) {
      return;
    }

    try {
      setUploadingSticker(true);

      const formData =
        new FormData();

      formData.append(
        'file',
        file
      );

      const response =
        await fetch(
          '/api/stickers',
          {
            method: 'POST',
            body: formData,
          }
        );

      const data =
        await response.json();

      if (response.status === 401) {
        alert(
          'Você precisa estar logado para criar uma figurinha.'
        );
        return;
      }

      if (!response.ok) {
        alert(
          data.error ||
            'Não foi possível criar a figurinha.'
        );
        return;
      }

      const newSticker =
        data.sticker as Sticker;

      setStickers(
        (current) => [
          newSticker,
          ...current.filter(
            (sticker) =>
              sticker.id !==
              newSticker.id
          ),
        ]
      );

      setSelectedSticker(
        newSticker
      );

      setShowStickers(false);
    } catch {
      alert(
        'Não foi possível enviar a figurinha.'
      );
    } finally {
      setUploadingSticker(false);
    }
  }

  function selectSticker(
    sticker: Sticker
  ) {
    setSelectedSticker(
      sticker
    );

    setShowStickers(false);
  }

  async function submitComment() {
    if (sendingComment) return;
    if (
      !commentText.trim() &&
      !selectedSticker
    ) {
      alert(
        'Escreva um comentário ou escolha uma figurinha.'
      );
      return;
    }

    try {
      setSendingComment(true);

      const payload = {
        chapter_id: id,
        parent_comment_id: replyingToComment?.id || null,
        chapter_media_id: commentImageId,

        body:
          commentText.trim() ||
          ' ',

        selected_text:
          commentMode ===
          'selection'
            ? selectedText ||
              null
            : null,

        start_offset:
          commentMode ===
          'selection'
            ? selectionOffset
            : null,

        sticker_id:
          selectedSticker?.id ||
          null,
      };

      const response =
        await fetch(
          '/api/comments',
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/json',
            },
            body:
              JSON.stringify(
                payload
              ),
          }
        );

      const data =
        await response.json();

      if (response.status === 401) {
        alert(
          'Você precisa estar logado para comentar.'
        );
        return;
      }

      if (!response.ok) {
        alert(
          data.error ||
            'Não foi possível publicar o comentário.'
        );
        return;
      }

      setComments(
        (current) => [
          ...current,
          data.comment,
        ]
      );

      if (selectedSticker) {
        setStickers(
          (current) =>
            current
              .map(
                (sticker) =>
                  sticker.id ===
                  selectedSticker.id
                    ? {
                        ...sticker,
                        last_used_at:
                          new Date().toISOString(),
                      }
                    : sticker
              )
              .sort(
                (a, b) => {
                  const aTime =
                    a.last_used_at
                      ? new Date(
                          a.last_used_at
                        ).getTime()
                      : 0;

                  const bTime =
                    b.last_used_at
                      ? new Date(
                          b.last_used_at
                        ).getTime()
                      : 0;

                  return (
                    bTime - aTime
                  );
                }
              )
        );
      }

      cancelComment();
    } catch {
      alert(
        'Não foi possível publicar o comentário.'
      );
    } finally {
      setSendingComment(false);
    }
  }

  function getCommentGroups(): CommentGroup[] {
    const groups =
      new Map<
        string,
        Comment[]
      >();

    comments.forEach(
      (comment) => {
        if (
          comment.start_offset ===
            null ||
          !comment.selected_text
        ) {
          return;
        }

        const key =
          String(
            comment.start_offset
          ) +
          '-' +
          String(
            comment.selected_text
              .length
          );

        const current =
          groups.get(key) || [];

        groups.set(key, [
          ...current,
          comment,
        ]);
      }
    );

    return Array.from(
      groups.values()
    )
      .map((group) => {
        const first =
          group[0];

        if (
          first.start_offset ===
            null ||
          !first.selected_text
        ) {
          return null;
        }

        return {
          comments: group,
          start:
            first.start_offset,
          end:
            first.start_offset +
            first.selected_text
              .length,
        };
      })
      .filter(
        (
          group
        ): group is CommentGroup =>
          group !== null
      )
      .sort(
        (a, b) =>
          a.start - b.start
      );
  }

  function getMediaUrl(
    item: ChapterMedia
  ) {
    return (
      item.url ||
      item.image_url ||
      item.media_url ||
      ''
    );
  }

  function openChapterDefinition(target: EventTarget) {
    const mark = target instanceof Element ? target.closest<HTMLElement>(chapterDefinitionSelector) : null;
    if (!mark || !chapterBodyRef.current?.contains(mark)) return;
    const meaning = mark.getAttribute(chapterDefinitionAttribute);
    if (!meaning) return;

    const term = mark.textContent?.trim();
    if (!term) return;
    setActiveDefinition({ term, meaning });
    mark.focus({ preventScroll: true });
    definitionDialog.current?.showModal();
  }

  function renderChapterBody() {
    if (!chapter?.body) {
      return (
        <p className="chapter-reader-muted">
          {t("Este capítulo ainda não possui conteúdo.")}
        </p>
      );
    }

    const body =
      chapter.body;

    const looksLikeHtml =
      /<\/?[a-z][\s\S]*>/i.test(
        body
      );

    if (looksLikeHtml) {
      return (
        <div
          className="chapter-content"
          ref={element => { chapterBodyRef.current = element; }}
          onClick={event => {
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode)) return;
            openChapterDefinition(event.target);
          }}
          onKeyDown={event => {
            if ((event.key === 'Enter' || event.key === ' ') &&
                event.target instanceof Element && event.target.matches(chapterDefinitionSelector)) {
              event.preventDefault();
              openChapterDefinition(event.target);
            }
          }}
          dangerouslySetInnerHTML={{
            __html: body,
          }}
        />
      );
    }

    return (
      <article
        ref={element => { chapterBodyRef.current = element; }}
        className="chapter-content whitespace-pre-wrap"
      >
        {body}
      </article>
    );
  }

  if (loading) {
    return (
      <main data-scroll-pending className="min-h-screen bg-[#0d0d0d] text-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-ui-accent">
            {t("Carregando capítulo...")}
          </p>

          <p className="text-xs text-gray-600 mt-2">
            {t("Aguarde um instante.")}
          </p>
        </div>
      </main>
    );
  }

  if (error && !chapter) {
    return (
      <main className="min-h-screen bg-[#0d0d0d] text-white flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <p className="text-red-400 mb-5">
            {error ||
              'Capítulo não encontrado.'}
          </p>


        </div>
      </main>
    );
  }

  if (!chapter) {
    return null;
  }

  const recentStickers =
    [...stickers]
      .sort((a, b) => {
        const aTime =
          a.last_used_at
            ? new Date(
                a.last_used_at
              ).getTime()
            : 0;

        const bTime =
          b.last_used_at
            ? new Date(
                b.last_used_at
              ).getTime()
            : 0;

        return bTime - aTime;
      })
      .slice(0, 12);

  const sortedMedia =
    [...media].filter(item=>!chapter?.body?.includes(item.id)&&!chapter?.body?.includes(getMediaUrl(item))).sort(
      (a, b) =>
        (a.position || 0) -
        (b.position || 0)
    );

  const _commentGroups =
    getCommentGroups();
  const commentIds = new Set(comments.map(comment => comment.id));
  const repliesByParent = new Map<string, Comment[]>();
  for (const comment of comments) {
    if (!comment.parent_comment_id) continue;
    const replies = repliesByParent.get(comment.parent_comment_id) ?? [];
    replies.push(comment);
    repliesByParent.set(comment.parent_comment_id, replies);
  }
  const byTime = (a: Comment, b: Comment) => Date.parse(a.created_at) - Date.parse(b.created_at);
  const visibleComments: { comment: Comment; depth: number }[] = [];
  const visitedComments = new Set<string>();
  function addThread(comment: Comment, depth: number) {
    if (visitedComments.has(comment.id)) return;
    visitedComments.add(comment.id);
    visibleComments.push({ comment, depth });
    for (const reply of (repliesByParent.get(comment.id) ?? []).sort(byTime)) addThread(reply, depth + 1);
  }
  comments.filter(comment => (!comment.parent_comment_id || !commentIds.has(comment.parent_comment_id)) &&
    (commentFilter === 'all' ||
      (comment.chapter_media_id ? commentFilter === 'image' : comment.selected_text ? commentFilter === 'selection' : commentFilter === 'general')))
    .sort((a, b) => commentOrder === 'newest' ? byTime(b, a) : byTime(a, b))
    .forEach(comment => addThread(comment, 0));

  const labels = readingLabels(chapters);
  function chapterLabel(entry: Chapter) {
    const kind = entry.entry_kind;
    return labels.get(entry.id)?.label ?? (kind && kind !== 'chapter' ? chapterKinds[kind] : `Capítulo ${entry.chapter_number}`);
  }

  const storyTitle = storyInfo && storyInfo.id === chapter.story_id ? storyInfo.title : undefined;

  return (
    <main className="chapter-reader-page min-h-screen">
      <div className="reader-surface" data-reader-theme={reader.preferences.theme} data-reading-width={wideReading ? 'wide' : 'standard'} style={{
        '--reader-font': readerFontFamily(reader.preferences),
        '--reader-size': `${reader.preferences.fontSize / 16}rem`,
        '--reader-line-height': reader.preferences.lineHeight,
        '--reader-margin': `${reader.preferences.margin / 16}rem`,
      } as CSSProperties}>
        <div className="chapter-reader-header">
          {chapter.story_id && (
            <Link href={`/historia/${chapter.story_id}`} className="chapter-story-link">
              <BookOpen size={16} aria-hidden="true" />
              <span>{storyTitle || 'Voltar à história'}</span>
            </Link>
          )}

          <header className="chapter-heading">
            <p>{chapterLabel(chapter)} · {countChapterWords(chapter.body ?? '').toLocaleString('pt-BR')} palavras</p>
            <h1>{chapter.title}</h1>
            {error && <p role="alert" className="mt-4">{error}</p>}
          </header>

          <div className="chapter-reader-toolbar" role="group" aria-label="Controles de leitura">
            <button type="button" className="chapter-reader-control" aria-haspopup="dialog" onClick={() => contentsDialog.current?.showModal()}>
              <List size={17} aria-hidden="true" /> {t("Sumário")}
            </button>
            <button type="button" className="chapter-reader-control" aria-pressed={wideReading} onClick={() => {
              setWideReading(!wideReading);
              try { localStorage.setItem('nooklie:reader:wide', wideReading ? '0' : '1'); } catch { /* Optional browser preference. */ }
            }}>
              {wideReading ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
              Ampliar
            </button>
            <ReaderSettings value={reader.preferences} onChange={reader.update} ready={reader.ready} status={reader.status} />
          </div>
        </div>

        {(chapter.banner_url || chapter.spotify_link) && (
          <div className="chapter-reader-media">
            {chapter.banner_url && <ChapterBanner value={chapter.banner_url} className="max-h-80 w-full rounded-xl" />}
            <SpotifyCard value={chapter.spotify_link} label="Trilha deste capítulo" />
          </div>
        )}

        <section className="chapter-reader-text" aria-label="Texto do capítulo">
          {chapter.body?.includes('data-au=') && <AuReader key={id} editor={chapterBodyRef} body={chapter.body} />}
          <InlineCommentMarkers comments={comments} onOpen={setActiveCommentGroup}>{renderChapterBody()}</InlineCommentMarkers>
        </section>

        <dialog
          key={id}
          ref={definitionDialog}
          className="chapter-definition-dialog"
          aria-labelledby="chapter-definition-title"
          onClick={event => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-[var(--reader-muted)]">{t("Significado")}</p>
              <h2 id="chapter-definition-title" className="mt-1 break-words text-xl font-semibold">{activeDefinition?.term}</h2>
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Fechar significado"
              className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-[var(--reader-highlight)]"
              onClick={() => definitionDialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed">{activeDefinition?.meaning}</p>
        </dialog>

        {media.length > 0 && (
          <section className="chapter-reader-media" aria-label="Imagens do capítulo">
            {[...media].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((item, index) => {
              const url = getMediaUrl(item);

              return url && (
                <figure id={`imagem-${item.id}`} key={item.id} className="mx-auto my-4 max-w-full">
                  {sortedMedia.some(image => image.id === item.id) &&
                    <img src={contentMediaUrl(url)} alt={`Imagem ${index + 1} do capítulo`} className="mx-auto h-auto max-h-[600px] max-w-full rounded-xl object-contain" />}
                  <figcaption className="mt-2 text-center">
                    <button className="discovery-secondary" type="button" onClick={() => commentOnImage(item)}>{t("Comentar na imagem")} {index + 1}</button>
                  </figcaption>
                </figure>
              );
            })}
          </section>
        )}
      </div>

      <div className="chapter-reader-footer">
        {chapter.author_notes?.trim() && (
          <section aria-labelledby="chapter-author-notes" className="chapter-reader-author-notes">
            <h2 id="chapter-author-notes">{t("Notas do autor")}</h2>
            <p>{chapter.author_notes}</p>
          </section>
        )}
        {chapter.story_id && chapter.published && <ReadingProgressTracker chapterId={id} storyId={chapter.story_id} />}
        <ChapterHighlights key={id} chapterId={id} body={chapter.body || ''} bodyRef={chapterBodyRef}
          initial={readerData?.highlights ?? null} onComment={openSelectionComment} />

        {chapter.published && <ChapterPolls key={chapter.id} chapterId={chapter.id} initial={readerData?.polls ?? null} />}
        {(previousChapter || nextChapter || (nextBook && chapter.published)) && (
          <nav className="chapter-reader-navigation" aria-label="Navegação entre capítulos">
            {previousChapter && (
              <Link href={`/capitulo/${previousChapter.id}`} className="chapter-reader-step">
                <ChevronLeft size={20} aria-hidden="true" />
                <span><small>{t("Capítulo anterior")}</small>{previousChapter.title || chapterLabel(previousChapter)}</span>
              </Link>
            )}
            {nextChapter ? (
              <Link href={`/capitulo/${nextChapter.id}`} className="chapter-reader-step" data-next>
                <span><small>{t("Próximo capítulo")}</small>{nextChapter.title || chapterLabel(nextChapter)}</span>
                <ChevronRight size={20} aria-hidden="true" />
              </Link>
            ) : nextBook && chapter.published && (
              <Link href={`/historia/${nextBook.id}`} className="chapter-reader-step" data-next>
                <span><small>{t("Próximo livro")}</small>{nextBook.title}</span>
                <ChevronRight size={20} aria-hidden="true" />
              </Link>
            )}
          </nav>
        )}

        <ChapterEngagement chapterId={id} onLike={handleLike} liked={liked} likes={likes} liking={liking} onPosted={()=>{void fetch('/api/comments?chapter_id='+id,{cache:'no-store'}).then(r=>r.json()).then(d=>setComments(d.comments||[]));}}/>
        {/* MODAL DE COMENTÁRIO */}

        {showCommentBox && (
          <div
            className="
              fixed
              inset-0
              z-[80]
              bg-black/70
              flex
              items-end
              md:items-center
              justify-center
              p-4
            "
          >
            <div
              className="
                w-full
                max-w-xl
                bg-[#151515]
                border
                border-white/10
                rounded-2xl
                p-5
                shadow-2xl
              "
            >
              <div
                className="
                  flex
                  items-start
                  justify-between
                  gap-4
                  mb-5
                "
              >
                <div className="min-w-0">
                  <p
                    className="
                      text-xs
                      text-ui-accent
                      uppercase
                      tracking-wider
                      mb-2
                    "
                  >
                    {commentMode ===
                    'selection'
                      ? 'Comentando o trecho'
                      : replyingToComment ? 'Respondendo a @' + (replyingToComment.profiles?.username || 'leitor') : 'Comentando o capítulo'}
                  </p>

                  {commentMode ===
                    'selection' &&
                    selectedText && (
                      <p
                        className="
                          text-sm
                          text-gray-300
                          italic
                          leading-6
                        "
                      >
                        “{selectedText}”
                      </p>
                    )}
                </div>

                <button
                  type="button"
                  onClick={
                    cancelComment
                  }
                  className="
                    text-gray-500
                    hover:text-white
                    text-2xl
                  "
                >
                  ×
                </button>
              </div>

              <textarea
                aria-label={commentImageId ? 'Comentário na imagem' : 'Seu comentário'}
                data-comment-composer
                value={commentText}
                onChange={(event) =>
                  setCommentText(
                    event.target.value
                  )
                }
                placeholder="Escreva seu comentário..."
                rows={4}
                autoFocus
                className="
                  w-full
                  resize-none
                  rounded-xl
                  bg-white/5
                  border
                  border-white/10
                  px-4
                  py-3
                  text-white
                  placeholder:text-gray-600
                  outline-none
                  focus:border-ui-accent/60
                "
              />

              {/* FIGURINHAS */}

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() =>
                    setShowStickers(
                      (current) =>
                        !current
                    )
                  }
                  className="
                    px-4
                    py-2
                    rounded-xl
                    bg-white/5
                    border
                    border-white/10
                    text-sm
                    text-gray-300
                    hover:border-ui-accent/50
                    transition
                  "
                >
                  {t("Figurinhas")}
                </button>

                {showStickers && (
                  <div
                    className="
                      mt-3
                      rounded-2xl
                      bg-[#101010]
                      border
                      border-white/10
                      p-4
                    "
                  >
                    <div
                      className="
                        flex
                        items-center
                        justify-between
                        gap-3
                        mb-4
                      "
                    >
                      <div>
                        <p
                          className="
                            text-sm
                            font-semibold
                            text-white
                          "
                        >
                          {t("Usadas recentemente")}
                        </p>

                        <p
                          className="
                            text-xs
                            text-gray-600
                            mt-1
                          "
                        >
                          {t("Escolha uma figurinha ou crie uma nova.")}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          fileInputRef.current?.click()
                        }
                        disabled={
                          uploadingSticker
                        }
                        className="
                          px-3
                          py-2
                          rounded-xl
                          bg-ui-action
                          text-ui-on-action
                          text-xs
                          font-semibold
                          disabled:opacity-50
                        "
                      >
                        {uploadingSticker
                          ? 'Enviando...'
                          : '+ Criar figurinha'}
                      </button>
                    </div>

                    {recentStickers.length ===
                    0 ? (
                      <div
                        className="
                          rounded-xl
                          bg-white/5
                          border
                          border-white/10
                          p-5
                          text-center
                        "
                      >
                        <p className="text-sm text-gray-500">
                          {t("Você ainda não tem figurinhas.")}
                        </p>

                        <p className="text-xs text-gray-600 mt-1">
                          {t("Crie a primeira usando uma imagem da sua galeria.")}
                        </p>
                      </div>
                    ) : (
                      <div
                        className="
                          grid
                          grid-cols-4
                          sm:grid-cols-6
                          gap-3
                        "
                      >
                        {recentStickers.map(
                          (sticker) => (
                            <button
                              key={sticker.id}
                              type="button"
                              onClick={() =>
                                selectSticker(
                                  sticker
                                )
                              }
                              className={`
                                aspect-square
                                rounded-xl
                                overflow-hidden
                                border
                                transition
                                ${
                                  selectedSticker?.id ===
                                  sticker.id
                                    ? 'border-ui-accent ring-2 ring-ui-accent/30'
                                    : 'border-white/10 hover:border-ui-accent/50'
                                }
                              `}
                            >
                              <img
                                src={
                                  contentMediaUrl(sticker.image_url)
                                }
                                alt="Figurinha"
                                className="
                                  w-full
                                  h-full
                                  object-cover
                                "
                              />
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={
                  handleStickerUpload
                }
                className="hidden"
              />

              {selectedSticker && (
                <div
                  className="
                    mt-4
                    rounded-xl
                    bg-white/5
                    border
                    border-white/10
                    p-3
                  "
                >
                  <div
                    className="
                      flex
                      items-center
                      justify-between
                      mb-2
                    "
                  >
                    <p className="text-xs text-gray-500">
                      {t("Figurinha selecionada")}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSticker(
                          null
                        )
                      }
                      className="
                        text-gray-500
                        hover:text-white
                      "
                    >
                      {t("Remover")}
                    </button>
                  </div>

                  <div className="flex justify-center">
                    <img
                      src={
                        contentMediaUrl(selectedSticker.image_url)
                      }
                      alt={t("Figurinha selecionada")}
                      className="
                        max-h-40
                        max-w-full
                        rounded-xl
                        object-contain
                      "
                    />
                  </div>
                </div>
              )}

              <div
                className="
                  flex
                  justify-end
                  gap-3
                  mt-4
                "
              >
                <button
                  type="button"
                  onClick={
                    cancelComment
                  }
                  className="
                    px-4
                    py-2
                    rounded-xl
                    text-sm
                    text-gray-400
                    hover:text-white
                    transition
                  "
                >
                  {t("Cancelar")}
                </button>

                <button
                  type="button"
                  onClick={
                    submitComment
                  }
                  disabled={
                    sendingComment ||
                    (!commentText.trim() &&
                      !selectedSticker)
                  }
                  className="
                    px-5
                    py-2
                    rounded-xl
                    bg-ui-action
                    text-ui-on-action
                    text-sm
                    font-semibold
                    disabled:opacity-50
                  "
                >
                  {sendingComment
                    ? 'Publicando...'
                    : t('Publicar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* COMENTÁRIOS DE TRECHOS */}

        {activeCommentGroup.length >
          0 && (
          <div
            className="
              fixed
              inset-0
              z-[80]
              bg-black/70
              flex
              items-end
              md:items-center
              justify-center
              p-4
              pb-[max(1rem,env(safe-area-inset-bottom))]
            "
            onClick={() =>
              setActiveCommentGroup([])
            }
          >
            <div
              className="
                w-full
                max-w-xl
                max-h-[80dvh]
                overflow-y-auto
                bg-[#151515]
                border
                border-white/10
                rounded-2xl
                p-5
                shadow-2xl
              "
              onClick={(event) =>
                event.stopPropagation()
              }
            >
              <div
                className="
                  flex
                  items-start
                  justify-between
                  gap-4
                  mb-5
                "
              >
                <div>
                  <p
                    className="
                      text-xs
                      text-gray-500
                      uppercase
                      tracking-wider
                      mb-1
                    "
                  >
                    {t("Comentários do trecho")}
                  </p>

                  <p className="text-sm text-white">
                    {activeCommentGroup[0]
                      ?.selected_text
                      ? '“' +
                        activeCommentGroup[0]
                          .selected_text +
                        '”'
                      : 'Trecho comentado'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setActiveCommentGroup([])
                  }
                  className="
                    text-gray-500
                    hover:text-white
                    text-2xl
                  "
                >
                  ×
                </button>
              </div>

              <div className="space-y-4">
                {activeCommentGroup.map(
                  (comment) => (
                    <div
                      key={comment.id}
                      className="
                        rounded-2xl
                        bg-white/5
                        border
                        border-white/10
                        p-4
                      "
                    >
                      <div
                        className="
                          flex
                          items-center
                          gap-3
                          mb-3
                        "
                      >
                        {comment.profiles
                          ?.avatar_url ? (
                          <img
                            src={
                              contentMediaUrl(comment
                                .profiles
                                .avatar_url)
                            }
                            alt=""
                            className="
                              w-8
                              h-8
                              rounded-full
                              object-cover
                            "
                          />
                        ) : (
                          <div
                            className="
                              w-8
                              h-8
                              rounded-full
                              bg-ui-accent/20
                              flex
                              items-center
                              justify-center
                              text-ui-accent
                              text-xs
                              font-bold
                            "
                          >
                            {(
                              comment.profiles
                                ?.display_name ||
                              comment.profiles
                                ?.username ||
                              '?'
                            )
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                        )}

                        <div>
                          <p className="text-sm font-semibold text-white">
                            {comment.profiles
                              ?.display_name ||
                              comment.profiles
                                ?.username ||
                              'Usuário'}<AccountBadge account={comment.profiles} />
                          </p>

                          {comment.profiles
                            ?.username && (
                            <p className="text-xs text-gray-600">
                              @
                              {
                                comment
                                  .profiles
                                  .username
                              }
                            </p>
                          )}
                        </div>
                      </div>

                      {comment.parent_comment_id && <p className="mb-2 text-xs text-ui-accent">{t("Em resposta a @")}{comments.find(parent => parent.id === comment.parent_comment_id)?.profiles?.username || 'um comentário'}</p>}
                    <button type="button" className="mb-3 text-sm font-semibold text-ui-accent" onClick={() => { openGeneralComment(); setReplyingToComment(comment); setShowCommentBox(true); window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('[data-comment-composer]')?.focus(), 0); }}>{t("Responder")}</button>
                    {comment.body.trim() && (
                        <p className="text-gray-300 leading-7">
                          {comment.body}
                        </p>
                      )}

                      {comment
                        .user_stickers
                        ?.image_url && (
                        <div className="mt-3">
                          <img
                            src={
                              contentMediaUrl(comment
                                .user_stickers
                                .image_url)
                            }
                            alt="Figurinha"
                            className="
                              max-w-full
                              max-h-64
                              rounded-xl
                              object-contain
                            "
                          />
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* COMENTÁRIOS */}

        <section
          className="
            mt-16
            pt-10
            border-t
            border-white/10
          "
        >
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold">
              {t("Comentários ·")} {comments.length}
            </h2>

            <label className="flex items-center gap-2 text-sm text-[var(--ui-muted)]">
              {t("Ordenar")}
              <select className="discovery-secondary" value={commentOrder} onChange={event => setCommentOrder(event.target.value === 'oldest' ? 'oldest' : 'newest')}>
                <option value="newest">Mais recentes</option>
                <option value="oldest">Mais antigos</option>
              </select>
            </label>
          </div>
          <div role="group" aria-label="Tipo de comentário" className="mb-5 flex flex-wrap gap-2">
            {([['all', 'Todos'], ['general', 'Do capítulo'], ['selection', 'Por trecho'], ['image', 'Em imagens']] as const).map(([value, label]) =>
              <button key={value} type="button" className="nook-choice" aria-pressed={commentFilter === value}
                onClick={() => setCommentFilter(value)}>{label}</button>
            )}
          </div>

          {visibleComments.length === 0 ? (
            <div
              className="
                rounded-2xl
                bg-white/5
                border
                border-white/10
                p-6
              "
            >
              <p className="text-gray-500 text-sm">
                {comments.length ? 'Ainda não há comentários neste filtro.' : 'Ainda não há comentários neste capítulo.'}
              </p>

              <p className="text-gray-600 text-xs mt-2">
                Você pode comentar o capítulo inteiro ou tocar duas vezes em um trecho.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleComments.map(
                ({ comment, depth }) => (
                  <div
                    key={comment.id}
                    id={`comentario-${comment.id}`}
                    style={{ marginInlineStart: Math.min(depth, 3) * 14 }}
                    className={depth ? 'border-l-2 border-ui-accent/40 bg-white/[0.025] px-3 py-3' : 'rounded-xl border border-white/10 bg-white/5 p-4'}
                  >
                    {comment.chapter_media_id && <a href={`#imagem-${comment.chapter_media_id}`} className="mb-2 inline-block text-sm text-ui-accent underline">Comentário em imagem</a>}
                    {comment.selected_text && (
                      <div
                        className="
                          border-l-2
                          border-ui-accent
                          pl-4
                          mb-4
                        "
                      >
                        <p className="text-xs text-gray-500 mb-1">
                          Trecho comentado
                        </p>

                        <p className="chapter-comment-quote text-sm text-gray-300 italic">
                          “
                          {
                            comment.selected_text
                          }
                          ”
                        </p>
                      </div>
                    )}

                    <div
                      className="
                        flex
                        items-center
                        gap-3
                        mb-3
                      "
                    >
                      {comment.profiles
                        ?.avatar_url ? (
                        <img
                          src={
                            contentMediaUrl(comment.profiles
                              .avatar_url)
                          }
                          alt=""
                          className="
                            w-8
                            h-8
                            rounded-full
                            object-cover
                          "
                        />
                      ) : (
                        <div
                          className="
                            w-8
                            h-8
                            rounded-full
                            bg-ui-accent/20
                            flex
                            items-center
                            justify-center
                            text-ui-accent
                            text-xs
                            font-bold
                          "
                        >
                          {(
                            comment.profiles
                              ?.display_name ||
                            comment.profiles
                              ?.username ||
                            '?'
                          )
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                      )}

                      <div>
                        <p className="text-sm font-semibold text-white">
                          {comment.profiles
                            ?.display_name ||
                            comment.profiles
                              ?.username ||
                            'Usuário'}<AccountBadge account={comment.profiles} />
                        </p>

                        {comment.profiles
                          ?.username && (
                          <p className="text-xs text-gray-600">
                            @
                            {
                              comment.profiles
                                .username
                            }
                          </p>
                        )}
                      </div>
                    </div>

                    {comment.parent_comment_id && <p className="mb-2 text-xs text-ui-accent">{t("Em resposta a @")}{comments.find(parent => parent.id === comment.parent_comment_id)?.profiles?.username || 'um comentário'}</p>}
                    <button type="button" className="mb-3 text-sm font-semibold text-ui-accent" onClick={() => { openGeneralComment(); setReplyingToComment(comment); setShowCommentBox(true); window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('[data-comment-composer]')?.focus(), 0); }}>{t("Responder")}</button>
                    {comment.body.trim() && (
                      <p className="text-gray-300 leading-7">
                        {comment.body}
                      </p>
                    )}

                    {comment
                      .user_stickers
                      ?.image_url && (
                      <div className="mt-3">
                        <img
                          src={
                            contentMediaUrl(comment
                              .user_stickers
                              .image_url)
                          }
                          alt="Figurinha"
                          className="
                            max-w-full
                            max-h-64
                            rounded-xl
                            object-contain
                          "
                        />
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          )}
        </section>

      </div>

      <dialog
        ref={contentsDialog}
        className="chapter-contents-dialog"
        aria-labelledby="chapter-contents-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="chapter-contents-panel">
          <header className="chapter-contents-header">
            <div>
              <h2 id="chapter-contents-title" className="text-xl font-bold">{t("Sumário")}</h2>
              {storyTitle && <p className="mt-1 break-words text-sm text-[var(--ui-muted)]">{storyTitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => contentsDialog.current?.close()}
              aria-label="Fechar sumário"
              className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--ui-muted)] hover:text-ui-accent"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          {chapters.length === 0 ? (
            <p className="p-5 text-sm text-[var(--ui-muted)]">Nenhum capítulo encontrado.</p>
          ) : (
            <ol className="space-y-2 p-4">
              {chapters.map((item) => {
                const isCurrent = item.id === chapter.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={() => {
                        contentsDialog.current?.close();
                        if (!isCurrent) router.push(`/capitulo/${item.id}`);
                      }}
                      className="chapter-contents-item"
                    >
                      <span>{labels.get(item.id)?.badge}</span>
                      <span>{item.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </dialog>
    </main>
  );
}
