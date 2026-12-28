'use client';
import { AuComposer } from '@/components/NookAU';

import { countChapterWords } from '@/lib/stories/reading-labels';
import { profilePhotoAccept, profilePhotoType } from '@/lib/profile/photo-client';
import { AlignJustify, Highlighter } from 'lucide-react';
import '@/components/chapter-glossary.css';
import { chapterDefinitionAttribute, chapterDefinitionSelector, maxChapterDefinitionLength } from '@/lib/stories/chapter-glossary';
import ChapterTextTools, { replaceTypedSymbol, type TextReplacement } from '@/components/ChapterTextTools';

import StoryCoverFormatPicker from '@/components/StoryCoverFormatPicker';
import { storyCoverFormats, storyCoverOrientation, type StoryCoverOrientation } from '@/lib/stories/cover-orientation';
import ChristmasBadgeEditor from '@/components/ChristmasBadgeEditor';
import StoryPlanner from '@/components/StoryPlanner';
import StoryConnections from '@/components/StoryConnections';
import { SpotifyField } from '@/components/SpotifyLink';
import type { SpotifyLink } from '@/lib/spotify/link';
import ChapterBanner from '@/components/ChapterBanner';
import ChapterOrganizer from '@/components/ChapterOrganizer';
import StoryPublicationControls from '@/components/StoryPublicationControls';
import type { StoryPublication } from '@/lib/stories/publication';
import ChapterPolls from '@/components/ChapterPolls';
import ChapterBannerEditor from '@/components/ChapterBannerEditor';
import DeleteStoryButton from '@/components/DeleteStoryButton';
import {contentMediaUrl} from '@/lib/security/content-media';
import BetaReadingInvite from '@/components/BetaReadingInvite';
import StoryMetadataFields, { StoryKindFields } from '@/components/StoryMetadataFields';
import WritingPanel from '@/components/WritingPanel';
import { chapterKinds, ChapterKind, emptyStoryMetadata, StoryMetadata } from '@/lib/stories/metadata';

import React, {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  useParams,
  useRouter,
  useSearchParams,
} from 'next/navigation';

type ChapterStatus =
  | 'scheduled'
  | 'draft'
  | 'published'
  | 'unpublished';

type Tag = {
  id?: string;
  name: string;
};

type StoryChapter = {
  id: string;
  chapter_number: number;
  title: string;
  published: boolean;
  publication_status?: ChapterStatus;
};

type Story = {
  views_count?: number;
  readers_count?: number;
  likes?: number;
  chapter_votes_count?: number;
  engagement?: { returning_readers: number; chapter_voters: number; chapter_comments: number; commenters: number };
  spotify_link?: SpotifyLink | null;
  publication?: StoryPublication;
  release_at?: string | null;
  has_content_warnings?: boolean;
  series_name?: string;
  series_volume?: number | null;
  story_kind?: StoryMetadata['story_kind'];
  story_format?: StoryMetadata['story_format'];
  fandom?: string;
  work_has_ai?: boolean;
  cover_has_ai?: boolean;
  content_warnings?: string;
  accepts_translation?: boolean;
  allows_download?: boolean;
  feedback_preference?: StoryMetadata['feedback_preference'];
  id: string;
  title: string;
  description: string;
  cover_url: string | null;
  cover_orientation?: StoryCoverOrientation;
  status: string;
  rating: string;
  genre: string;
  tags: Tag[];
  chapters: StoryChapter[];
};

type ChapterMedia = {
  id: string;
  media_url: string;
  media_type: 'image' | 'gif';
  created_at?: string;
};

type Chapter = {
  spotify_link?: SpotifyLink | null;
  entry_kind?: ChapterKind;
  id: string;
  story_id: string;
  chapter_number: number;
  title: string;
  body: string;
  banner_url?: string|null;
  scheduled_for?: string|null;
  published: boolean;
  created_at: string;
  updated_at?: string | null;
  publication_status: ChapterStatus;
  original_published_at: string | null;
  republished_at: string | null;
  author_notes: string;
  media?: ChapterMedia[];
};

type ChapterResponse = {
  inline_media_saved?: boolean;
  chapter?: Chapter;
  media?: ChapterMedia[];
  published?: boolean;
  error?: string;
};

type EditorMedia = {
  id: string;
  url: string;
  type: 'image' | 'gif';
  existing: boolean;
  file?: File;
};

const MAX_MEDIA = 25;
const MAX_MEDIA_SIZE = 5 * 1024 * 1024;

const ALLOWED_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

function formatDate(value: string | null | undefined) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function getStatusLabel(
  status: ChapterStatus,
  published?: boolean
) {
  if (status === 'published' || published) {
    return 'PUBLICADO';
  }

  if (status === 'scheduled') return 'AGENDADO';
  if (status === 'unpublished') {
    return 'FORA DO AR';
  }

  return 'RASCUNHO';
}

function getStatusClass(
  status: ChapterStatus,
  published?: boolean
) {
  if (status === 'published' || published) {
    return 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200';
  }

  if (status === 'unpublished') {
    return 'border-orange-400/20 bg-orange-500/10 text-orange-200';
  }

  return 'border-white/10 bg-white/[0.04] text-gray-400';
}

function sanitizeHtml(html: string) {
  if (!html) return '';

  if (typeof window === 'undefined') {
    return html;
  }

  const documentNode = new DOMParser().parseFromString(
    html,
    'text/html'
  );

  documentNode
    .querySelectorAll(
      'script, iframe, object, embed, style, link'
    )
    .forEach((element) => {
      element.remove();
    });

  documentNode
    .querySelectorAll('*')
    .forEach((element) => {
      Array.from(element.attributes).forEach(
        (attribute) => {
          const name = attribute.name.toLowerCase();
          const value = attribute.value.trim();

          if (name.startsWith('on')) {
            element.removeAttribute(attribute.name);
            return;
          }

          if (
            ['href', 'src', 'action', 'formaction'].includes(
              name
            ) &&
            value
              .toLowerCase()
              .startsWith('javascript:')
          ) {
            element.removeAttribute(attribute.name);
          }
        }
      );
    });

  documentNode
    .querySelectorAll('a')
    .forEach((anchor) => {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute(
        'rel',
        'noopener noreferrer nofollow'
      );
    });

  return documentNode.body.innerHTML;
}

export default function EditarHistoriaPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const id = String(params.id);

  const [copyingToDocs, setCopyingToDocs] = useState(false);

  const replacementRules = useRef<TextReplacement[]>([]);
  const updateReplacementRules = useCallback((rules: TextReplacement[]) => {
    replacementRules.current = rules;
  }, []);
  const editorRef =
    useRef<HTMLDivElement | null>(null);

  const mediaInputRef =
    useRef<HTMLInputElement | null>(null);

  const coverInputRef =
    useRef<HTMLInputElement | null>(null);

  const linkInputRef =
    useRef<HTMLInputElement | null>(null);

  const savedSelectionRef =
    useRef<Range | null>(null);

  const storyRef =
    useRef<Story | null>(null);

  const [story, setStory] =
    useState<Story | null>(null);

  const [chapter, setChapter] =
    useState<Chapter | null>(null);

  const [selectedChapterId, setSelectedChapterId] =
    useState<string | null>(
      searchParams.get('chapter')
    );

  const [title, setTitle] =
    useState('');

  const [storyMetadata, setStoryMetadata] = useState<StoryMetadata>(emptyStoryMetadata);
  const [storySpotifyUrl, setStorySpotifyUrl] = useState('');
  const [chapterSpotifyUrl, setChapterSpotifyUrl] = useState('');
  const [description, setDescription] =
    useState('');

  const [status, setStatus] =
    useState('');

  const [rating, setRating] =
    useState('');

  const [genre, setGenre] =
    useState('');

  const [tags, setTags] =
    useState<string[]>([]);

  const [tagInput, setTagInput] =
    useState('');

  const [coverPreview, setCoverPreview] =
    useState<string | null>(null);

  const [entryKind, setEntryKind] = useState<ChapterKind>('chapter');
  const [chapterTitle, setChapterTitle] =
    useState('');

  const [importingChapter, setImportingChapter] = useState(false);
  const [chapterBody, setChapterBody] =
    useState('');

  const [authorNotes, setAuthorNotes] =
    useState('');

  const [chapterStatus, setChapterStatus] =
    useState<ChapterStatus>('draft');

  const [scheduledFor,setScheduledFor]=useState('');
  const [chapterMedia, setChapterMedia] =
    useState<EditorMedia[]>([]);

  const [previewMode, setPreviewMode] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [loadingChapter, setLoadingChapter] =
    useState(false);

  const [savingStory, setSavingStory] =
    useState(false);

  const [savingChapter, setSavingChapter] =
    useState(false);

  const [managingChapters, setManagingChapters] = useState(false);

  const [creatingChapter, setCreatingChapter] =
    useState(false);

  const [mediaUploading, setMediaUploading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [showLinkBox, setShowLinkBox] =
    useState(false);

  const [linkValue, setLinkValue] =
    useState('');

  const definitionDialog = useRef<HTMLDialogElement>(null);
  const definitionSelection = useRef<{ editor: HTMLDivElement; range: Range; mark: HTMLElement | null } | null>(null);
  const [definition, setDefinition] = useState('');
  const [definitionTerm, setDefinitionTerm] = useState('');
  const [editingDefinition, setEditingDefinition] = useState(false);
  const [definitionError, setDefinitionError] = useState('');

  function saveSelection() {
    if (!editorRef.current) return;

    const selection = window.getSelection();

    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);

    if (
      editorRef.current.contains(
        range.commonAncestorContainer
      )
    ) {
      savedSelectionRef.current =
        range.cloneRange();
    }
  }

  function restoreSelection() {
    if (!savedSelectionRef.current) return;

    const selection = window.getSelection();

    if (!selection) return;

    selection.removeAllRanges();
    selection.addRange(
      savedSelectionRef.current
    );
  }

  function openDefinitionEditor() {
    saveSelection();
    const editor = editorRef.current;
    const range = savedSelectionRef.current;
    if (!editor || !range || !editor.contains(range.commonAncestorContainer)) {
      setDefinitionError('Selecione uma palavra ou expressão no texto para grifar.');
      return;
    }

    const elementAt = (node: Node) => node instanceof Element ? node : node.parentElement;
    const start = elementAt(range.startContainer);
    const end = elementAt(range.endContainer);
    const firstMark = start?.closest<HTMLElement>(chapterDefinitionSelector);
    const lastMark = end?.closest<HTMLElement>(chapterDefinitionSelector);
    const mark = firstMark && firstMark === lastMark ? firstMark : null;
    const term = (mark?.textContent ?? range.toString()).trim();

    if (!term) {
      setDefinitionError('Selecione uma palavra ou expressão no texto para grifar.');
      return;
    }

    const blocks = 'div, p, li, h1, h2, h3, h4, blockquote';
    const contents = range.cloneContents();
    if (!mark && (firstMark || lastMark || start?.closest('a') || end?.closest('a') ||
        start?.closest(blocks) !== end?.closest(blocks) ||
        contents.querySelector(`${blocks}, ul, ol, a, img, hr, br, ${chapterDefinitionSelector}`))) {
      setDefinitionError('Selecione um trecho do mesmo parágrafo, sem incluir links, imagens ou outros grifos.');
      return;
    }

    const selected = range.cloneRange();
    if (mark) {
      selected.selectNode(mark);
    } else if (selected.startContainer === selected.endContainer && selected.startContainer.nodeType === Node.TEXT_NODE) {
      const text = selected.toString();
      selected.setStart(selected.startContainer, selected.startOffset + text.length - text.trimStart().length);
      selected.setEnd(selected.endContainer, selected.endOffset - (text.length - text.trimEnd().length));
    }
    definitionSelection.current = { editor, range: selected, mark };
    setDefinitionTerm(term);
    setDefinition(mark?.getAttribute(chapterDefinitionAttribute) ?? '');
    setEditingDefinition(Boolean(mark));
    setDefinitionError('');
    definitionDialog.current?.showModal();
  }

  function changeDefinition(remove = false) {
    const value = definition.trim();
    if (!remove && !value) return;
    const target = definitionSelection.current;
    definitionDialog.current?.close();
    if (!target || editorRef.current !== target.editor || !target.editor.contains(target.range.commonAncestorContainer)) return;

    const replacement = document.createElement('div');
    const contents = target.mark ? target.mark.cloneNode(true) as HTMLElement : document.createElement('mark');
    if (!target.mark) contents.append(target.range.cloneContents());

    // Inserting HTML can replace the enclosing inline format when the whole word is selected.
    const ancestor = target.range.commonAncestorContainer;
    let format = ancestor instanceof Element ? ancestor : ancestor.parentElement;
    while (format?.matches('strong, b, em, i, u, s, span')) {
      const wrapper = format.cloneNode(false) as Element;
      wrapper.append(...contents.childNodes);
      contents.append(wrapper);
      format = format.parentElement;
    }
    if (remove) {
      replacement.append(...contents.childNodes);
    } else {
      contents.setAttribute(chapterDefinitionAttribute, value);
      contents.setAttribute('role', 'button');
      contents.setAttribute('tabindex', '0');
      contents.setAttribute('aria-haspopup', 'dialog');
      replacement.append(contents);
    }

    target.editor.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(target.range);
    if (!document.execCommand('insertHTML', false, replacement.innerHTML)) {
      setDefinitionError('O grifo não pôde ser atualizado. Selecione o trecho e tente de novo.');
      return;
    }
    saveSelection();
    syncEditorBody();
  }

  function syncEditorBody() {
    if (!editorRef.current) {
      return chapterBody;
    }

    const value =
      editorRef.current.innerHTML;

    setChapterBody(value);

    return value;
  }

  async function copyChapterToNookDocs() {
    if (!chapter || !editorRef.current || copyingToDocs) return;
    setCopyingToDocs(true);
    setError('');
    try {
      const response = await fetch('/api/nookdocs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: chapter.title.trim().slice(0,160) || 'Capítulo sem título', body: editorRef.current.innerText }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      router.push('/nookdocs?documento=' + encodeURIComponent(result.document.id));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setCopyingToDocs(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadStory() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
          `/api/stories/${id}?editor=1`,
          {
            cache: 'no-store',
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ||
              'Não foi possível carregar a obra.'
          );
        }

        const loadedStory: Story =
          data.story || data;

        if (!loadedStory?.id) {
          throw new Error(
            'Resposta inválida da obra.'
          );
        }

        if (cancelled) return;

        const normalizedChapters =
          Array.isArray(
            loadedStory.chapters
          )
            ? loadedStory.chapters.map(
                (item: StoryChapter) => ({
                  ...item,
                  publication_status:
                    item.publication_status ||
                    (item.published
                      ? 'published'
                      : 'draft'),
                })
              )
            : [];

        const normalizedTags =
          Array.isArray(
            loadedStory.tags
          )
            ? loadedStory.tags.map(
                (tag: Tag | string) =>
                  typeof tag === 'string'
                    ? { name: tag }
                    : tag
              )
            : [];

        const normalizedStory: Story = {
          ...loadedStory,
          chapters:
            normalizedChapters,
          tags:
            normalizedTags,
        };

        storyRef.current =
          normalizedStory;

        setStory(normalizedStory);
        setStorySpotifyUrl(normalizedStory.spotify_link?.url || '');

        setTitle(
          normalizedStory.title || ''
        );

        setDescription(
          normalizedStory.description || ''
        );
        setStoryMetadata({ series_name: normalizedStory.series_name ?? '', series_volume: normalizedStory.series_volume ?? null, story_kind: normalizedStory.story_kind ?? '', story_format: normalizedStory.story_format ?? '', fandom: normalizedStory.fandom ?? "", work_has_ai: normalizedStory.work_has_ai ?? false, cover_has_ai: normalizedStory.cover_has_ai ?? false, has_content_warnings: normalizedStory.has_content_warnings ?? false, content_warnings: normalizedStory.content_warnings ?? "", accepts_translation: normalizedStory.accepts_translation ?? false, feedback_preference: normalizedStory.feedback_preference ?? '', allows_download: normalizedStory.allows_download ?? false });

        setStatus(
          normalizedStory.status || ''
        );

        setRating(
          normalizedStory.rating || ''
        );

        setGenre(
          normalizedStory.genre || ''
        );

        setTags(
          normalizedTags.map(
            (tag) => tag.name
          )
        );

        setCoverPreview(
          normalizedStory.cover_url || null
        );

      } catch (caughtError) {
        if (cancelled) return;

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Erro ao carregar a obra.'
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadStory();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const requestedChapterId = searchParams.get('chapter');
  useEffect(() => {
    setSelectedChapterId(requestedChapterId || null);
  }, [requestedChapterId]);

  useEffect(() => {
    if (!selectedChapterId) {
      setChapter(null);
      setLoadingChapter(false);
      return;
    }

    let cancelled = false;

    async function loadChapter() {
      setLoadingChapter(true);
      setError('');
      setSuccess('');

      try {
        const response = await fetch(
          `/api/chapters/${selectedChapterId}?editor=1`,
          {
            cache: 'no-store',
          }
        );

        const data: ChapterResponse =
          await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ||
              'Não foi possível carregar o capítulo.'
          );
        }

        if (!data.chapter) {
          throw new Error(
            'Capítulo não encontrado.'
          );
        }

        if (cancelled) return;

        const loadedChapter = data.chapter;
        const scheduled=(data as ChapterResponse & {scheduled_for?:string|null}).scheduled_for;
        if(scheduled){const date=new Date(scheduled);setScheduledFor(new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16));}else setScheduledFor('');

        const normalizedChapter: Chapter =
          {
            ...loadedChapter,
            publication_status:
              loadedChapter.publication_status ||
              (loadedChapter.published
                ? 'published'
                : 'draft'),
            author_notes:
              loadedChapter.author_notes ||
              '',
          };

        setChapter(
          normalizedChapter
        );

        setChapterSpotifyUrl(normalizedChapter.spotify_link?.url || '');
        setEntryKind(normalizedChapter.entry_kind ?? 'chapter');
        setChapterTitle(
          normalizedChapter.title || ''
        );

        setChapterBody(
          normalizedChapter.body || ''
        );

        setAuthorNotes(
          normalizedChapter.author_notes ||
            ''
        );

        setChapterStatus(
          normalizedChapter.publication_status
        );

        const loadedMedia =
          data.media ||
          normalizedChapter.media ||
          [];

        setChapterMedia(
          loadedMedia.map(
            (media) => ({
              id: media.id,
              url: media.media_url,
              type:
                media.media_type ===
                'gif'
                  ? 'gif'
                  : 'image',
              existing: true,
            })
          )
        );

        savedSelectionRef.current =
          null;

        const currentUrl =
          new URL(
            window.location.href
          );

        currentUrl.searchParams.set(
          'chapter',
          normalizedChapter.id
        );

        window.history.replaceState(
          null,
          '',
          currentUrl.toString()
        );
      } catch (caughtError) {
        if (cancelled) return;

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Erro ao carregar o capítulo.'
        );

        setChapter(null);
      } finally {
        if (!cancelled) {
          setLoadingChapter(false);
        }
      }
    }

    void loadChapter();

    return () => {
      cancelled = true;
    };
  }, [selectedChapterId]);

  useEffect(() => {
    if (loading || loadingChapter || previewMode) return;
    if (!editorRef.current) return;
    if (!chapter) return;

    if (
      editorRef.current.innerHTML !==
      chapterBody
    ) {
      editorRef.current.innerHTML =
        chapterBody || '';
    }
  }, [chapter, chapterBody, loading, loadingChapter, previewMode]);

  useEffect(() => {
    if (!showLinkBox) return;

    const timer =
      window.setTimeout(() => {
        linkInputRef.current?.focus();
      }, 50);

    return () => {
      window.clearTimeout(timer);
    };
  }, [showLinkBox]);

  async function manageChapterRequest(payload: Record<string, unknown>) {
    const response = await fetch(`/api/stories/${id}/chapters/manage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível alterar os capítulos.');
  }

  async function handleMoveChapter(from: number, to: number) {
    if (!story || managingChapters) return;
    const previous = story.chapters;
    const reordered = [...previous];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(to, 0, moved);
    const numbered = reordered.map((item, index) => ({ ...item, chapter_number: index + 1 }));
    setManagingChapters(true); setError(''); setSuccess('');
    setStory(current => current ? { ...current, chapters: numbered } : current);
    try {
      await manageChapterRequest({ action: 'reorder', ids: numbered.map(item => item.id) });
      setSuccess('Ordem dos capítulos salva.');
    } catch (cause) {
      setStory(current => current ? { ...current, chapters: previous } : current);
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a ordem.');
      throw cause;
    } finally { setManagingChapters(false); }
  }

  async function handleDeleteChapter(chapterId: string) {
    if (!story || managingChapters) return;
    setManagingChapters(true); setError(''); setSuccess('');
    try {
      await manageChapterRequest({ action: 'delete', chapterId });
      setStory(current => current ? { ...current, chapters: current.chapters.filter(item => item.id !== chapterId).map((item, index) => ({ ...item, chapter_number: index + 1 })) } : current);
      if (selectedChapterId === chapterId) clearChapterSelection();
      setSuccess('Capítulo excluído permanentemente.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível excluir o capítulo.');
      throw cause;
    } finally { setManagingChapters(false); }
  }

  async function handleCreateChapter() {
    if (creatingChapter) return;

    setCreatingChapter(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        '/api/chapters/create',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            story_id: id,
            title: 'Novo capítulo',
            body: '<p><br></p>',
            author_notes: '',
            publication_status: 'draft',
          }),
        }
      );

      const data: ChapterResponse =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível criar o novo capítulo.'
        );
      }

      const newChapter = data.chapter;

      if (!newChapter?.id) {
        throw new Error(
          'O capítulo foi criado, mas o ID não foi retornado.'
        );
      }

      const normalizedNewChapter: Chapter = {
        ...newChapter,
        publication_status:
          newChapter.publication_status ||
          'draft',
        author_notes:
          newChapter.author_notes || '',
      };

      setSelectedChapterId(
        normalizedNewChapter.id
      );

      setChapter(
        normalizedNewChapter
      );

      setChapterSpotifyUrl(normalizedNewChapter.spotify_link?.url || '');
      setChapterTitle(
        normalizedNewChapter.title ||
          'Novo capítulo'
      );

      setChapterBody(
        normalizedNewChapter.body ||
          '<p><br></p>'
      );

      setAuthorNotes(
        normalizedNewChapter.author_notes ||
          ''
      );

      setChapterStatus(
        normalizedNewChapter.publication_status
      );

      setChapterMedia([]);
      setPreviewMode(false);
      setShowLinkBox(false);
      setLinkValue('');

      savedSelectionRef.current =
        null;

      setStory((currentStory) => {
        if (!currentStory) {
          return currentStory;
        }

        const exists =
          currentStory.chapters.some(
            (item) =>
              item.id ===
              normalizedNewChapter.id
          );

        if (exists) {
          return currentStory;
        }

        const newStoryChapter:
          StoryChapter = {
            id: normalizedNewChapter.id,
            chapter_number:
              normalizedNewChapter.chapter_number,
            title:
              normalizedNewChapter.title ||
              'Novo capítulo',
            published:
              normalizedNewChapter.published,
            publication_status:
              normalizedNewChapter.publication_status,
          };

        const updatedStory = {
          ...currentStory,
          chapters: [
            ...currentStory.chapters,
            newStoryChapter,
          ].sort(
            (a, b) =>
              a.chapter_number -
              b.chapter_number
          ),
        };

        storyRef.current =
          updatedStory;

        return updatedStory;
      });

      const currentUrl =
        new URL(
          window.location.href
        );

      currentUrl.searchParams.set(
        'chapter',
        normalizedNewChapter.id
      );

      router.replace(
        currentUrl.pathname +
          '?' +
          currentUrl.searchParams.toString()
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Não foi possível criar o novo capítulo.'
      );
    } finally {
      setCreatingChapter(false);
    }
  }

  function selectChapter(
    chapterId: string
  ) {
    setSelectedChapterId(chapterId);
    setPreviewMode(false);
    setShowLinkBox(false);
    setLinkValue('');
    setError('');
    setSuccess('');

    const currentUrl =
      new URL(window.location.href);

    currentUrl.searchParams.set(
      'chapter',
      chapterId
    );

    router.replace(
      currentUrl.pathname +
        '?' +
        currentUrl.searchParams.toString()
    );
  }

  const [coverOrientationDraft, setCoverOrientationDraft] = useState<StoryCoverOrientation>();
  const coverOrientation = coverOrientationDraft ?? storyCoverOrientation(story?.cover_orientation) ?? 'portrait';

  async function saveCover(file?: File) {

    if (
      file && !ALLOWED_MEDIA_TYPES.includes(
        file.type
      )
    ) {
      setError(
        'Formato de capa inválido.'
      );
      return;
    }

    if (
      file && file.size >
      4 * 1024 * 1024
    ) {
      setError(
        'A capa pode ter no máximo 4 MB.'
      );
      return;
    }

    setSavingStory(true);
    setError('');
    setSuccess('');

    try {
      const formData =
        new FormData();

      if (file) formData.set('cover',file);
      if (coverOrientationDraft) formData.set('cover_orientation',coverOrientationDraft);

      const response =
        await fetch(
          `/api/stories/${id}`,
          {
            method: 'PUT',
            body: formData,
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível alterar a capa.'
        );
      }

      const newCover =
        data.story?.cover_url ||
        data.cover_url ||
        null;

      if (newCover) setCoverPreview(newCover);
      setCoverOrientationDraft(undefined);
      const orientation = storyCoverOrientation(data.story?.cover_orientation);
      if (newCover || orientation) {

        setStory(
          (current) =>
            current
              ? {
                  ...current,
                  cover_url: newCover ?? current.cover_url,
                  cover_orientation: orientation ?? current.cover_orientation,
                }
              : current
        );
      }

      setSuccess(
        file ? 'Capa alterada com sucesso.' : 'Formato da capa salvo.'
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Erro ao alterar a capa.'
      );
    } finally {
      setSavingStory(false);

      if (
        coverInputRef.current
      ) {
        coverInputRef.current.value =
          '';
      }
    }
  }

  function addTag(value?: string) {
    const valueToAdd =
      (
        value ??
        tagInput
      ).trim();

    if (!valueToAdd) return;

    const newTags =
      valueToAdd
        .split(',')
        .map((item) =>
          item.trim()
        )
        .filter(Boolean);

    setTags((current) => {
      const result = [
        ...current,
      ];

      for (const tag of newTags) {
        if (
          result.length >=
          30
        ) {
          break;
        }

        if (
          !result.some(
            (item) =>
              item.toLowerCase() ===
              tag.toLowerCase()
          )
        ) {
          result.push(tag);
        }
      }

      return result;
    });

    setTagInput('');
  }

  function removeTag(
    index: number
  ) {
    setTags((current) =>
      current.filter(
        (_, itemIndex) =>
          itemIndex !== index
      )
    );
  }

  function handleTagKeyDown(
    event: KeyboardEvent<HTMLInputElement>
  ) {
    if (
      event.key === 'Enter' ||
      event.key === ','
    ) {
      event.preventDefault();
      addTag();
    }

    if (
      event.key === 'Backspace' &&
      !tagInput &&
      tags.length > 0
    ) {
      setTags((current) =>
        current.slice(
          0,
          -1
        )
      );
    }
  }

  async function handleSaveStory(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!title.trim()) {
      setError(
        'O título da obra é obrigatório.'
      );
      return;
    }

    setSavingStory(true);
    setError('');
    setSuccess('');

    try {
      const formData =
        new FormData();
      formData.set('spotify_url', storySpotifyUrl);
      Object.entries(storyMetadata).forEach(([key, value]) => formData.set(key, String(value ?? '')));

      formData.append(
        'title',
        title.trim()
      );

      formData.append(
        'description',
        description
      );

      formData.append(
        'status',
        status
      );

      formData.append(
        'rating',
        rating
      );

      formData.append(
        'genre',
        genre
      );

      [...tags, ...(tagInput.trim() ? [tagInput.trim()] : [])].forEach((tag) => {
        formData.append(
          'tags',
          tag
        );
      });

      const response =
        await fetch(
          `/api/stories/${id}`,
          {
            method: 'PUT',
            body: formData,
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível salvar a obra.'
        );
      }

      const updatedStory =
        data.story;

      if (updatedStory) {
        const normalizedStory: Story =
          {
            ...story,
            ...updatedStory,
            chapters:
              Array.isArray(
                updatedStory.chapters
              )
                ? updatedStory.chapters
                : story?.chapters ||
                  [],
            tags:
              Array.isArray(
                updatedStory.tags
              )
                ? updatedStory.tags.map(
                    (tag: Tag | string) =>
                      typeof tag ===
                      'string'
                        ? {
                            name: tag,
                          }
                        : tag
                  )
                : tags.map(
                    (name) => ({
                      name,
                    })
                  ),
          };

        storyRef.current =
          normalizedStory;

        setStory(
          normalizedStory
        );

        setTitle(
          normalizedStory.title ||
            title
        );

        setDescription(
          normalizedStory.description ||
            description
        );

        setStatus(
          normalizedStory.status ||
            status
        );

        setRating(
          normalizedStory.rating ||
            rating
        );

        setGenre(
          normalizedStory.genre ||
            genre
        );

        setTags(
          normalizedStory.tags.map(
            (tag) => tag.name
          )
        );

        setCoverPreview(
          normalizedStory.cover_url ||
            coverPreview
        );
      }

      setTagInput('');
      setSuccess(
        'Informações da obra salvas com sucesso.'
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Erro ao salvar a obra.'
      );
    } finally {
      setSavingStory(false);
    }
  }

  function executeCommand(
    command: string,
    value?: string
  ) {
    restoreSelection();

    document.execCommand(
      command,
      false,
      value
    );

    saveSelection();
    syncEditorBody();
  }

  function setAlignment(
    alignment:
      | 'left'
      | 'center'
      | 'right'
      | 'justify'
  ) {
    restoreSelection();

    document.execCommand(
      alignment === 'justify' ? 'justifyFull' : 'justify' + alignment.charAt(0).toUpperCase() + alignment.slice(1),
      false
    );

    saveSelection();
    syncEditorBody();
  }

  function addLink() {
    const value =
      linkValue.trim();

    if (!value) return;

    let url = value;

    if (
      !/^https?:\/\//i.test(
        url
      )
    ) {
      url =
        'https://' + url;
    }

    restoreSelection();

    document.execCommand(
      'createLink',
      false,
      url
    );

    saveSelection();
    syncEditorBody();

    setLinkValue('');
    setShowLinkBox(false);
  }

  function insertPendingMediaBatch(mediaItems: EditorMedia[], target?: HTMLElement) {
    restoreSelection();

    const editor = editorRef.current;
    if (!editor) return;
    const selection = window.getSelection();
    const range = selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)
      ? selection.getRangeAt(0).cloneRange() : document.createRange();
    if (!editor.contains(range.commonAncestorContainer)) {
      range.selectNodeContents(editor);
      range.collapse(false);
    } else {
      range.collapse(false);
    }
    const fragment = document.createDocumentFragment();
    for (const media of mediaItems) {
      const marker = document.createElement('div');
      marker.className = 'chapter-media-placeholder';
      marker.dataset.pendingMediaId = media.id;
      marker.dataset.mediaType = media.type;
      marker.contentEditable = 'false';
      const image = document.createElement('img');
      image.src = media.url;
      image.alt = media.file?.name || 'Imagem do capítulo';
      image.addEventListener('error', () => {
        setError(`Não foi possível abrir “${image.alt}”. Remova a imagem e selecione outro arquivo.`);
      }, { once: true });
      marker.append(image);
      if (target === editor) {
        const frame = document.createElement('blockquote');
        frame.dataset.au = 'print';
        frame.append(marker);
        fragment.append(frame);
      } else {
        fragment.append(marker);
      }
    }
    const last = fragment.lastChild;
    if (target && editor.contains(target)) target.append(fragment);
    else range.insertNode(fragment);
    if (last && selection) {
      range.setStartAfter(last);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    saveSelection();
    syncEditorBody();
  }

  async function handleImportChapter(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    const editor = editorRef.current;
    if (!file || !editor) return;

    setImportingChapter(true);
    setError('');
    setSuccess('');
    try {
      const { importChapter } = await import('@/lib/books/import-chapter');
      const result = await importChapter(file, Math.max(0, MAX_MEDIA - chapterMedia.length));
      if (editorRef.current !== editor || input.closest('[data-import-chapter]')?.getAttribute('data-import-chapter') !== chapter?.id) return;
      const media: EditorMedia[] = result.images.map(({ token, file }) => ({
        id: token, file, url: URL.createObjectURL(file),
        type: file.type === 'image/gif' ? 'gif' : 'image', existing: false,
      }));
      setChapterMedia(current => [...current, ...media]);
      const imported = document.createElement('template');
      imported.innerHTML = result.html;
      for (const item of media) {
        const marker = imported.content.querySelector(`[data-pending-media-id="${item.id}"]`);
        if (!marker) continue;
        const image = document.createElement('img');
        image.src = item.url;
        image.alt = marker.textContent || 'Imagem importada';
        image.style.cssText = 'display:block;max-width:100%;height:auto;margin:auto';
        marker.replaceChildren(image);
      }
      setChapterBody(editor.innerHTML + imported.innerHTML);
      setSuccess(result.notice || 'Arquivo importado. Revise o capítulo antes de salvar.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível importar este arquivo.');
    } finally {
      setImportingChapter(false);
    }
  }

  async function handleMediaSelect(event: ChangeEvent<HTMLInputElement>, target?: HTMLElement) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const editor = editorRef.current;
    if (!files.length || !editor) return;
    if (files.length > MAX_MEDIA - chapterMedia.length) {
      setError(`Este capítulo aceita até ${MAX_MEDIA} imagens. Selecione menos arquivos.`);
      return;
    }

    setError('');
    setSuccess('');
    setMediaUploading(true);
    try {
      const normalized: File[] = [];
      for (const file of files) {
        const mime = profilePhotoType(file);
        let image = file.type === mime ? file : new File([file], file.name, { type: mime });
        if (mime === 'image/heic' || mime === 'image/heif') {
          if (file.size > 20 * 1024 * 1024) throw Error(`“${file.name}” supera 20 MB. Use uma foto menor.`);
          try {
            const { heicTo } = await import('heic-to/csp');
            const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: .86 });
            image = new File([jpeg], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
          } catch {
            throw Error(`Não foi possível converter “${file.name}”. Salve a foto como JPG e tente novamente.`);
          }
        }
        if (!ALLOWED_MEDIA_TYPES.includes(image.type) || !image.size || image.size > MAX_MEDIA_SIZE) {
          throw Error(`“${file.name}” precisa ser uma imagem JPG, PNG, WebP ou GIF de até 5 MB.`);
        }
        normalized.push(image);
      }
      if (editorRef.current !== editor) return;
      const newMedia: EditorMedia[] = normalized.map(file => ({
        id: crypto.randomUUID(), url: URL.createObjectURL(file), type: file.type === 'image/gif' ? 'gif' : 'image',
        existing: false, file,
      }));
      insertPendingMediaBatch(newMedia, target);
      setChapterMedia(current => [...current, ...newMedia]);
      setSuccess('Imagens adicionadas ao texto. Salve o capítulo para enviar os arquivos.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível preparar as imagens.');
    } finally {
      setMediaUploading(false);
    }
  }

  function replacePendingMediaWithRealUrls(
    body: string,
    pending: EditorMedia[],
    uploaded: ChapterMedia[]
  ) {
    let result = body;

    pending.forEach(
      (item, index) => {
        const uploadedMedia =
          uploaded[index];

        if (!uploadedMedia) {
          return;
        }

        const marker =
          new RegExp(
            '<div[^>]*data-pending-media-id=["\\\']' +
              item.id +
              '["\\\'][^>]*>.*?<\\/div>',
            'gi'
          );

        const imageHtml =
          '<img src="' +
          uploadedMedia.media_url +
          '" alt="Imagem do capítulo" data-media-id="' +
          uploadedMedia.id +
          '" data-media-type="' +
          uploadedMedia.media_type +
          '" loading="lazy" style="max-width: 100%; height: auto;">';

        result = result.replace(marker, imageHtml);
      }
    );

    return result;
  }

  // The gallery mirrors the order of the images in the chapter. Older
  // attachments without an inline marker follow the stored attachment order.
  const inlineMediaOrder = new Map(Array.from(
    new Set(Array.from(chapterBody.matchAll(/data-(?:pending-)?media-id="([^"]+)"/g), match => match[1])),
    (id, position) => [id, position],
  ));
  const orderedChapterMedia = [...chapterMedia].sort((left, right) =>
    (inlineMediaOrder.get(left.id) ?? Infinity) - (inlineMediaOrder.get(right.id) ?? Infinity) || 0);

  function canMoveChapterMedia(index: number, offset: -1 | 1) {
    const item = orderedChapterMedia[index];
    const other = orderedChapterMedia[index + offset];
    return !savingChapter && !loadingChapter && !previewMode && Boolean(item && other &&
      inlineMediaOrder.has(item.id) === inlineMediaOrder.has(other.id));
  }

  function moveChapterMedia(index: number, offset: -1 | 1) {
    if (!canMoveChapterMedia(index, offset)) return;
    const item = orderedChapterMedia[index];
    const other = orderedChapterMedia[index + offset];
    if (inlineMediaOrder.has(item.id)) {
      const editor = editorRef.current;
      if (!editor) return;
      const selector = (id: string) => `[data-media-id="${CSS.escape(id)}"], [data-pending-media-id="${CSS.escape(id)}"]`;
      const first = editor.querySelector(selector(item.id));
      const second = editor.querySelector(selector(other.id));
      if (!first || !second || first.contains(second) || second.contains(first)) return;
      const marker = document.createComment('');
      first.replaceWith(marker);
      second.replaceWith(first);
      marker.replaceWith(second);
      savedSelectionRef.current = null;
      syncEditorBody();
      return;
    }
    setChapterMedia(current => {
      const ordered = [...current];
      const first = ordered.findIndex(media => media.id === item.id);
      const second = ordered.findIndex(media => media.id === other.id);
      if (first === -1 || second === -1) return current;
      [ordered[first], ordered[second]] = [ordered[second], ordered[first]];
      return ordered;
    });
  }

  function removeMedia(
    mediaId: string
  ) {
    const media =
      chapterMedia.find(
        (item) =>
          item.id === mediaId
      );

    if (
      media &&
      !media.existing
    ) {
      URL.revokeObjectURL(
        media.url
      );
    }

    setChapterMedia(
      (current) =>
        current.filter(
          (item) =>
            item.id !== mediaId
        )
    );

    if (editorRef.current) {
      const element =
        editorRef.current.querySelector(
          `[data-media-id="${mediaId}"]`
        );

      element?.remove();

      const pendingElement =
        editorRef.current.querySelector(
          `[data-pending-media-id="${mediaId}"]`
        );

      pendingElement?.remove();

      syncEditorBody();
    }
  }

  async function saveChapter(
    targetStatus?: ChapterStatus
  ) {
    if (!chapter || savingChapter || importingChapter) return;

    const finalStatus =
      targetStatus ||
      chapterStatus;

    if(finalStatus==='scheduled'&&(!scheduledFor||!Number.isFinite(new Date(scheduledFor).getTime())||new Date(scheduledFor).getTime()<=Date.now())){setError('Escolha uma data e um horário no futuro.');return;}
    if (finalStatus === 'published' && !chapter.published) {
      const message = story?.publication === 'scheduled'
        ? 'Preparar o capítulo para a publicação agendada da história?'
        : story?.publication === 'unpublished' || story?.publication === 'draft'
          ? 'Preparar o capítulo? Você poderá publicar a história na próxima tela.'
          : 'Publicar o capítulo e disponibilizá-lo para os leitores?';
      if (!window.confirm(message)) return;
    }
    const body = syncEditorBody();

    const sanitizedBody =
      sanitizeHtml(body);

    const plainText =
      sanitizedBody
        .replace(
          /<[^>]+>/g,
          ''
        )
        .replace(
          /&nbsp;/gi,
          ' '
        )
        .trim();

    if (finalStatus !== 'draft' &&
      (plainText === '' && !/<img\b|data-pending-media-id=/i.test(sanitizedBody))
    ) {
      setError(
        'O conteúdo do capítulo não pode estar vazio.'
      );
      return;
    }

    if (
      !chapterTitle.trim()
    ) {
      setError(
        'O título do capítulo é obrigatório.'
      );
      return;
    }

    if (
      chapterTitle.trim().length >
      150
    ) {
      setError(
        'O título do capítulo pode ter no máximo 150 caracteres.'
      );
      return;
    }

    if (
      authorNotes.length > 5000
    ) {
      setError(
        'As notas do autor podem ter no máximo 5000 caracteres.'
      );
      return;
    }

    const documentBody = new DOMParser().parseFromString(sanitizedBody, 'text/html').body;
    const markerIds = [...new Set(Array.from(documentBody.querySelectorAll('[data-pending-media-id]'),
      element => element.getAttribute('data-pending-media-id')))];
    const pending = markerIds.flatMap(id => chapterMedia.filter(media => media.id === id && media.file && !media.existing));
    for (const marker of documentBody.querySelectorAll('[data-pending-media-id]')) {
      const alt = marker.querySelector('img')?.alt;
      if (alt) marker.setAttribute('data-media-alt', alt);
      marker.replaceChildren();
    }
    const existing = orderedChapterMedia.filter(media => media.existing);
    if (markerIds.length !== pending.length) {
      setError('Uma imagem perdeu a seleção original. Remova o marcador e selecione o arquivo novamente.');
      return;
    }
    if (pending.reduce((size, item) => size + (item.file?.size ?? 0), 0) > 20 * 1024 * 1024) {
      setError('Envie até 20 MB de imagens por vez. Salve em partes para incluir mais imagens.');
      return;
    }

    try {
      setSavingChapter(true);
      setMediaUploading(pending.length > 0);
      setError('');
      setSuccess('');

      const formData =
        new FormData();

      formData.set('entry_kind', entryKind);
      formData.set('spotify_url', chapterSpotifyUrl);
      formData.append(
        'title',
        chapterTitle.trim()
      );

      formData.append(
        'body',
        documentBody.innerHTML
      );

      formData.append(
        'author_notes',
        authorNotes
      );

      formData.append(
        'publication_status',
        finalStatus
      );

      if(finalStatus==='scheduled')formData.set('scheduled_for',new Date(scheduledFor).toISOString());

      formData.set('replace_media', '1');
      existing.forEach(media => formData.append('existing_media_ids', media.id));
      for (const media of pending) {
        formData.append('pending_media_ids', media.id);
        formData.append('media', media.file!);
      }

      const save = () => fetch(`/api/chapters/${chapter.id}`, { method: 'PUT', body: formData });
      let response = await save();
      let data: ChapterResponse = await response.json().catch(() => ({
        error: response.status === 413 ? 'O envio ficou grande demais. Salve as imagens em partes.'
          : 'Não foi possível salvar o capítulo. Seus arquivos ainda estão selecionados para tentar novamente.',
      }));
      // Older storage returns the newly uploaded files in upload order.
      if (response.ok && pending.length && !data.inline_media_saved) {
        const newMedia = (data.media || []).filter(media => !existing.some(item => item.id === media.id));
        if (newMedia.length !== pending.length) throw new Error('Algumas mídias não foram salvas corretamente.');
        formData.set('body', replacePendingMediaWithRealUrls(sanitizedBody, pending, newMedia));
        for (const name of ['media', 'pending_media_ids', 'existing_media_ids']) formData.delete(name);
        for (const media of data.media || []) formData.append('existing_media_ids', media.id);
        response = await save();
        data = await response.json();
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível salvar o capítulo.'
        );
      }

      if (!data.chapter) {
        throw new Error(
          'O servidor não retornou o capítulo salvo.'
        );
      }

      for (const media of chapterMedia) {
        if (!media.existing) URL.revokeObjectURL(media.url);
      }
      const savedChapter =
        data.chapter;

      const normalizedSavedChapter:
        Chapter = {
          ...savedChapter,
          publication_status:
            savedChapter.publication_status ||
            finalStatus,
          author_notes:
            savedChapter.author_notes ||
            '',
        };

      setChapter(
        normalizedSavedChapter
      );

      setChapterStatus(
        normalizedSavedChapter.publication_status
      );

      setChapterBody(
        normalizedSavedChapter.body ||
          String(formData.get('body') || '')
      );

      setAuthorNotes(
        normalizedSavedChapter.author_notes ||
          ''
      );

      if (data.media) {
        setChapterMedia(
          data.media.map(
            (media) => ({
              id: media.id,
              url: media.media_url,
              type:
                media.media_type ===
                'gif'
                  ? 'gif'
                  : 'image',
              existing: true,
            })
          )
        );
      }

      if (editorRef.current) {
        editorRef.current.innerHTML =
          normalizedSavedChapter.body ||
          String(formData.get('body') || '');
      }

      savedSelectionRef.current =
        null;

      if (
        finalStatus ===
        'published'
      ) {
        setSuccess(
          'Capítulo publicado com sucesso.'
        );
      } else if (
        finalStatus ===
        'unpublished'
      ) {
        setSuccess(
          'Capítulo retirado do ar.'
        );
      } else if(finalStatus==='scheduled'){
        setSuccess('Capítulo agendado para '+new Date(scheduledFor).toLocaleString('pt-BR')+'.');
      } else {
        setSuccess(
          'Rascunho salvo com sucesso.'
        );
      }

      setStory((currentStory) => {
        if (!currentStory) {
          return currentStory;
        }

        const updatedChapters =
          currentStory.chapters.map(
            (item) => {
              if (
                item.id !==
                normalizedSavedChapter.id
              ) {
                return item;
              }

              return {
                ...item,
                title:
                  normalizedSavedChapter.title,
                published:
                  normalizedSavedChapter.published,
                publication_status:
                  normalizedSavedChapter.publication_status,
              };
            }
          );

        const updatedStory =
          {
            ...currentStory,
            chapters:
              updatedChapters,
          };

        storyRef.current =
          updatedStory;

        return updatedStory;
      });
      if (finalStatus === 'published' && !chapter.published) {
        router.push(`/capitulo-publicado/${normalizedSavedChapter.id}`);
        router.refresh();
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Erro ao salvar o capítulo.'
      );
    } finally {
      setSavingChapter(false);
      setMediaUploading(false);
    }
  }

  function handleEditorInput(event: React.FormEvent<HTMLDivElement>) {
    if (!editorRef.current) return;
    replaceTypedSymbol(editorRef.current, event.nativeEvent as InputEvent, replacementRules.current);

    setChapterBody(
      editorRef.current.innerHTML
    );

    saveSelection();
  }

  function handleEditorPaste(
    event: React.ClipboardEvent<HTMLDivElement>
  ) {
    event.preventDefault();

    const text =
      event.clipboardData.getData(
        'text/plain'
      );

    document.execCommand(
      'insertText',
      false,
      text
    );

    saveSelection();
    syncEditorBody();
  }

  function handleEditorKeyDown(
    event: KeyboardEvent<HTMLDivElement>
  ) {
    if (
      (event.ctrlKey ||
        event.metaKey) &&
      event.key.toLowerCase() ===
        's'
    ) {
      event.preventDefault();

      void saveChapter(
        chapterStatus
      );

      return;
    }

    saveSelection();
  }

  function handleChapterFormSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    void saveChapter(
      chapterStatus
    );
  }

  function addHorizontalRule() {
    restoreSelection();

    document.execCommand(
      'insertHorizontalRule',
      false
    );

    saveSelection();
    syncEditorBody();
  }

  function handleMediaButtonClick(
    event?: MouseEvent<HTMLButtonElement>
  ) {
    event?.preventDefault();

    saveSelection();

    if (
      chapterMedia.length >=
      MAX_MEDIA
    ) {
      setError(
        `Este capítulo já possui o limite de ${MAX_MEDIA} mídias.`
      );
      return;
    }

    mediaInputRef.current?.click();
  }

  function clearChapterSelection() {
    chapterMedia.forEach(
      (media) => {
        if (!media.existing) {
          URL.revokeObjectURL(
            media.url
          );
        }
      }
    );

    setSelectedChapterId(
      null
    );

    setChapter(null);
    setEntryKind('chapter');
    setChapterTitle('');
    setChapterBody('');
    setAuthorNotes('');
    setChapterStatus('draft');
    setChapterMedia([]);
    setPreviewMode(false);
    setShowLinkBox(false);
    setLinkValue('');
    setError('');
    setSuccess('');

    savedSelectionRef.current =
      null;

    const currentUrl =
      new URL(
        window.location.href
      );

    currentUrl.searchParams.delete(
      'chapter'
    );

    router.replace(
      currentUrl.pathname
    );
  }

  if (loading) {
    return (
      <main className="writer-studio min-h-screen bg-[#0b090c] text-white">
        <div className="min-h-screen flex items-center justify-center">
          <p className="text-sm text-gray-500">
            Carregando obra...
          </p>
        </div>
      </main>
    );
  }

  if (!story) {
    return (
      <main className="writer-studio min-h-screen bg-[#0b090c] text-white">
        <div className="mx-auto max-w-2xl px-6 py-20 text-center">
          <p className="text-red-300">
            {error ||
              'Obra não encontrada.'}
          </p>

          <button
            type="button"
            onClick={() =>
              router.push(
                `/historia/${id}`
              )
            }
            className="mt-6 rounded-xl bg-ui-action px-5 py-3 text-sm font-medium text-ui-on-action hover:bg-ui-action-end transition"
          >
            Voltar para a obra
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="writer-studio min-h-screen bg-[#0b090c] text-white">
      <style jsx global>{`
        .chapter-editor {
          min-height: 900px;
          outline: none;
          white-space: pre-wrap;
          word-break: break-word;
          overflow-wrap: anywhere;
        }

        .chapter-editor:empty:before {
          content: 'Comece a escrever seu capítulo...';
          color: rgba(156, 163, 175, 0.35);
          pointer-events: none;
        }

        .chapter-editor p,
        .chapter-preview p {
          margin: 0;
        }

        .chapter-editor p + p,
        .chapter-preview p + p {
          margin-top: var(--chapter-paragraph-gap, .5em);
        }

        .chapter-editor h2 {
          font-size: 1.75rem;
          line-height: 1.3;
          font-weight: 600;
          margin: 1.5rem 0 1rem;
        }

        .chapter-editor h3 {
          font-size: 1.35rem;
          line-height: 1.35;
          font-weight: 600;
          margin: 1.5rem 0 1rem;
        }

        .chapter-editor blockquote {
          border-left: 3px solid rgba(236, 72, 153, 0.6);
          padding-left: 1rem;
          margin: 1.5rem 0;
          color: rgba(209, 213, 219, 0.8);
          font-style: italic;
        }

        .chapter-editor a {
          color: rgb(244, 114, 182);
          text-decoration: underline;
        }

        .chapter-editor img {
          display: block;
          max-width: 100%;
          height: auto;
          margin: 1.5rem auto;
          border-radius: 0.75rem;
        }

        .chapter-editor hr {
          border: 0;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          margin: 2rem 0;
        }

        .chapter-media-placeholder {
          margin: 1.5rem 0;
          padding: 2rem;
          border: 1px dashed rgba(236, 72, 153, 0.35);
          border-radius: 0.75rem;
          color: rgba(244, 114, 182, 0.7);
          background: rgba(236, 72, 153, 0.04);
          text-align: center;
        }

        .chapter-media-placeholder img {
          display: block;
          max-width: 100%;
          max-height: 32rem;
          margin: auto;
          object-fit: contain;
        }

        .chapter-preview h2 {
          font-size: 1.75rem;
          line-height: 1.3;
          font-weight: 600;
          margin: 1.5rem 0 1rem;
        }

        .chapter-preview h3 {
          font-size: 1.35rem;
          line-height: 1.35;
          font-weight: 600;
          margin: 1.5rem 0 1rem;
        }

        .chapter-preview blockquote {
          border-left: 3px solid rgba(236, 72, 153, 0.6);
          padding-left: 1rem;
          margin: 1.5rem 0;
          color: rgba(209, 213, 219, 0.8);
          font-style: italic;
        }

        .chapter-preview a {
          color: rgb(244, 114, 182);
          text-decoration: underline;
        }

        .chapter-preview img {
          display: block;
          max-width: 100%;
          height: auto;
          margin: 1.5rem auto;
          border-radius: 0.75rem;
        }

        .chapter-preview hr {
          border: 0;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          margin: 2rem 0;
        }

        .editor-toolbar-button {
          min-width: 34px;
          flex-shrink: 0;
          white-space: nowrap;
          height: 34px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0 9px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(255, 255, 255, 0.025);
          color: rgba(209, 213, 219, 0.85);
          transition: all 0.15s ease;
        }

        .editor-toolbar-button:hover {
          background: rgba(255, 255, 255, 0.08);
          color: white;
        }

        .editor-toolbar-divider {
          width: 1px;
          flex-shrink: 0;
          height: 24px;
          margin: 0 3px;
          background: rgba(255, 255, 255, 0.1);
        }
      `}</style>

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b090c]/95 backdrop-blur">
        <div className="mx-auto max-w-[1550px] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() =>
              router.push(
                `/historia/${id}`
              )
            }
            className="text-xl font-semibold tracking-tight hover:text-ui-accent transition"
          >
            Nooklie
          </button>

          <div className="flex items-center gap-2">
            {chapter && <span className="text-sm text-[var(--ui-muted)]">{countChapterWords(chapterBody).toLocaleString('pt-BR')} palavras</span>}
            {chapter && (
              <button
                type="button"
                onClick={() =>
                  setPreviewMode(
                    (current) =>
                      !current
                  )
                }
                className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-gray-300 hover:bg-white/[0.08] hover:text-white transition"
              >
                {previewMode
                  ? 'Voltar ao editor'
                  : 'Pré-visualizar'}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                router.push(
                  `/historia/${id}`
                )
              }
              className="text-sm text-gray-400 hover:text-white transition"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1550px] px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-5 rounded-xl border border-red-400/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] px-4 py-3 text-sm text-emerald-200">
            {success}
          </div>
        )}

        {!chapter && selectedChapterId && !error ? (
          <p role="status" className="py-16 text-center text-[var(--ui-muted)]">Carregando capítulo…</p>
        ) : !chapter ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[220px_minmax(0,1fr)_300px]">
            <aside className="xl:sticky xl:top-24 xl:self-start">
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="mx-auto max-w-xs overflow-hidden rounded-xl border border-white/10 bg-black/20" style={{aspectRatio:storyCoverFormats[coverOrientation].ratio}}>
                  {coverPreview ? (
                    <img
                      src={contentMediaUrl(coverPreview)}
                      alt={`Capa de ${story.title}`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center text-sm text-gray-600">
                      Sem capa
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <StoryCoverFormatPicker value={coverOrientation} onChange={setCoverOrientationDraft} disabled={savingStory} />
                  {coverOrientationDraft && coverOrientationDraft !== (story.cover_orientation ?? 'portrait') && <button type="button" disabled={savingStory}
                    className="nook-primary w-full" onClick={()=>void saveCover()}>Salvar formato</button>}
                </div>
                <label className="mt-4 block cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center text-sm text-gray-300 hover:bg-white/[0.08] hover:text-white transition">
                  ALTERAR A CAPA

                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={savingStory}
                    onChange={event=>{
                      const file=event.target.files?.[0];
                      if (file) void saveCover(file);
                    }}
                    className="hidden"
                  />
                </label>

                <p className="mt-2 text-center text-xs text-gray-600">
                  JPG, PNG, WEBP ou GIF
                  <br />
                  até 4 MB
                </p>
                <DeleteStoryButton storyId={story.id} title={story.title}/>
              </div>
            </aside>

            <section>
              <div className="mb-7">
                <p className="text-xs uppercase tracking-[0.18em] text-ui-accent/70">
                  Editar obra
                </p>

                <h1 className="mt-2 text-3xl font-semibold">
                  {story.title}
                </h1>

                <p className="mt-2 text-sm text-gray-500">
                  Edite as informações da obra ou escolha um capítulo para editar.
                </p>
              </div>

              {story.engagement && <details className="mb-5 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
                <summary className="cursor-pointer font-semibold">Desempenho da obra</summary>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    ['Visitas registradas', story.views_count ?? 0],
                    ['Leitores únicos', story.readers_count ?? 0],
                    ['Leitores que voltaram', story.engagement.returning_readers],
                    ['Curtidas na obra', story.likes ?? 0],
                    ['Votos nos capítulos', story.chapter_votes_count ?? 0],
                    ['Pessoas que votaram', story.engagement.chapter_voters],
                    ['Comentários nos capítulos', story.engagement.chapter_comments],
                    ['Pessoas que comentaram', story.engagement.commenters],
                  ].map(([label,value]) => <div className="border border-[var(--ui-border)] p-3" key={label}>
                    <dt className="text-sm text-[var(--ui-muted)]">{label}</dt>
                    <dd className="text-xl font-bold">{value.toLocaleString('pt-BR')}</dd>
                  </div>)}
                </dl>
                <p className="mt-3 font-semibold">Taxa de retorno · {story.readers_count
                  ? new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(story.engagement.returning_readers / story.readers_count)
                  : 'Sem leituras registradas'}</p>
                <p className="text-sm text-[var(--ui-muted)]">Proporção de leitores únicos que leram em mais de um dia.</p>
              </details>}
              <StoryConnections key={story.id} mode="invite" storyId={story.id} />
              <StoryPlanner storyId={story.id} />
              <StoryPublicationControls storyId={story.id} publication={story.publication ?? 'draft'}
                releaseAt={story.release_at} hasPublishedChapter={story.chapters.some(chapter => chapter.published)}
                onChange={(publication, release_at) => setStory(current => current ? { ...current, publication, release_at } : current)} />

              <form
                onSubmit={
                  handleSaveStory
                }
                className="space-y-6"
              >
                <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                  <h2 className="text-base font-medium">
                    Informações da obra
                  </h2>

                  <div className="mt-5">
                    <label className="mb-2 block text-sm text-gray-300">
                      Título
                    </label>

                    <input
                      value={title}
                      onChange={(event) =>
                        setTitle(
                          event.target.value
                        )
                      }
                      maxLength={150}
                      required
                      className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-ui-accent/40"
                    />
                  </div>

                  <div className="mt-5">
                    <label className="mb-2 block text-sm text-gray-300">
                      Sinopse
                    </label>

                    <WritingPanel value={description} onChange={setDescription} />
                    <ChristmasBadgeEditor key={id} storyId={id} />
                    <SpotifyField label="Trilha da história" value={storySpotifyUrl} onChange={setStorySpotifyUrl} saved={story?.spotify_link} playlistOnly />
                    <StoryKindFields value={storyMetadata} onChange={setStoryMetadata} /><StoryMetadataFields value={storyMetadata} onChange={setStoryMetadata} />

                    <div className="mt-1 text-right text-xs text-gray-600">
                      {description.length}/5000
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className="mb-2 block text-sm text-gray-300">
                      Status da obra
                    </label>

                    <select
                      value={status}
                      onChange={(event) =>
                        setStatus(
                          event.target.value
                        )
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#110e12] px-4 py-3 text-sm text-white outline-none focus:border-ui-accent/40"
                    >
                      <option value="">
                        Selecione
                      </option>

                      <option value="EM ANDAMENTO">
                        EM ANDAMENTO
                      </option>

                      <option value="CONCLUÍDA">
                        CONCLUÍDA
                      </option>

                      <option value="HIATUS">
                        HIATUS
                      </option>
                    </select>
                  </div>

                  <div className="mt-5">
                    <label className="mb-2 block text-sm text-gray-300">
                      Classificação
                    </label>

                    <select
                      value={rating}
                      onChange={(event) =>
                        setRating(
                          event.target.value
                        )
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#110e12] px-4 py-3 text-sm text-white outline-none focus:border-ui-accent/40"
                    >
                      <option value="">
                        Selecione
                      </option>

                      <option value="Livre">
                        Livre
                      </option>

                      <option value="10">
                        10 anos
                      </option>

                      <option value="12">
                        12 anos
                      </option>

                      <option value="14">
                        14 anos
                      </option>

                      <option value="16">
                        16 anos
                      </option>

                      <option value="18">
                        18 anos
                      </option>
                    </select>
                  </div>

                  <div className="mt-5">
                    <label className="mb-2 block text-sm text-gray-300">
                      Gênero
                    </label>

                    <input
                      value={genre}
                      onChange={(event) =>
                        setGenre(
                          event.target.value
                        )
                      }
                      maxLength={50}
                      className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-ui-accent/40"
                      placeholder="Romance, Fantasia, Drama..."
                    />
                  </div>
                </section>

                <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                  <h2 className="text-base font-medium">
                    Tags
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    Pressione Enter ou vírgula para adicionar.
                  </p>

                  <div className="mt-5 flex min-h-[48px] flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 focus-within:border-ui-accent/40">
                    {tags.map(
                      (tag, index) => (
                        <span
                          key={`${tag}-${index}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-ui-accent/20 bg-ui-accent/10 px-3 py-1.5 text-sm text-ui-accent"
                        >
                          {tag}

                          <button
                            type="button"
                            onClick={() =>
                              removeTag(
                                index
                              )
                            }
                            className="text-ui-accent/60 hover:text-ui-accent transition"
                          >
                            ×
                          </button>
                        </span>
                      )
                    )}

                    <input
                      value={
                        tagInput
                      }
                      onChange={(event) =>
                        setTagInput(
                          event.target.value
                        )
                      }
                      onKeyDown={
                        handleTagKeyDown
                      }
                      className="min-w-[150px] flex-1 bg-transparent px-1 py-2 text-sm text-white outline-none placeholder:text-gray-600"
                      placeholder={
                        tags.length >=
                        30
                          ? 'Limite atingido'
                          : 'Adicionar tag...'
                      }
                      disabled={
                        tags.length >=
                        30
                      }
                    />
                  </div>

                  <div className="mt-2 text-right text-xs text-gray-600">
                    {tags.length}/30
                  </div>
                </section>

                <button
                  type="submit"
                  disabled={
                    savingStory
                  }
                  className="w-full rounded-xl bg-ui-action px-6 py-3 text-sm font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                >
                  {savingStory
                    ? 'Salvando...'
                    : 'Salvar informações da obra'}
                </button>
              </form>
            </section>

            <aside className="xl:sticky xl:top-24 xl:self-start">
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-medium">
                      Capítulos
                    </h2>

                    <p className="mt-1 text-xs text-gray-600">
                      {story.chapters.length}{' '}
                      {story.chapters
                        .length === 1
                        ? 'capítulo'
                        : 'capítulos'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCreateChapter()
                    }
                    disabled={
                      creatingChapter
                    }
                    className="shrink-0 rounded-lg bg-ui-action px-3 py-2 text-xs font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                  >
                    {creatingChapter
                      ? 'CRIANDO...'
                      : '+ NOVO CAPÍTULO'}
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  {story.chapters
                    .length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center">
                      <p className="text-sm text-gray-600">
                        Sua obra ainda não possui capítulos.
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCreateChapter()
                        }
                        disabled={
                          creatingChapter
                        }
                        className="mt-4 rounded-lg bg-ui-action px-4 py-2 text-xs font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                      >
                        {creatingChapter
                          ? 'CRIANDO...'
                          : '+ CRIAR PRIMEIRO CAPÍTULO'}
                      </button>
                    </div>
                  ) : (
                    <ChapterOrganizer chapters={story.chapters} selectedId={selectedChapterId} onSelect={selectChapter} onMove={handleMoveChapter} onDelete={handleDeleteChapter} statusLabel={getStatusLabel} busy={managingChapters || savingChapter || creatingChapter} />
                  )}
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="order-2 space-y-4 lg:order-none lg:sticky lg:top-24 lg:self-start">
              <SpotifyField label="Trilha deste capítulo" value={chapterSpotifyUrl} onChange={setChapterSpotifyUrl} saved={chapter.spotify_link} />
              <ChapterBannerEditor key={chapter.id} chapterId={chapter.id} value={chapter.banner_url||null} onChange={banner=>setChapter(old=>old?{...old,banner_url:banner}:old)}/>
              <ChapterPolls key={chapter.id} chapterId={chapter.id} editor />
              <button type="button" onClick={clearChapterSelection} className="nook-choice w-full">Editar informações da obra</button>

              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-medium">
                      Capítulos
                    </h2>

                    <span className="text-xs text-gray-600">
                      {story.chapters.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCreateChapter()
                    }
                    disabled={
                      creatingChapter
                    }
                    className="shrink-0 rounded-lg bg-ui-action px-2.5 py-2 text-[10px] font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                  >
                    {creatingChapter
                      ? 'CRIANDO...'
                      : '+ NOVO CAPÍTULO'}
                  </button>
                </div>

                <div className="mt-3 max-h-[500px] overflow-y-auto space-y-2 pr-1">
                  <ChapterOrganizer chapters={story.chapters} selectedId={selectedChapterId} onSelect={selectChapter} onMove={handleMoveChapter} onDelete={handleDeleteChapter} statusLabel={getStatusLabel} busy={managingChapters || savingChapter || creatingChapter} />
                </div>
              </div>
            </aside>

            <section className="min-w-0">
              {loadingChapter ? (
                <div className="min-h-[700px] flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02]">
                  <p className="text-sm text-gray-500">
                    Carregando capítulo...
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={
                    handleChapterFormSubmit
                  }
                  className="space-y-4"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-[0.18em] text-ui-accent/70">
                        Editando capítulo{' '}
                        {
                          chapter.chapter_number
                        }
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 text-[10px] tracking-wide ${getStatusClass(
                            chapterStatus,
                            chapter.published
                          )}`}
                        >
                          {getStatusLabel(
                            chapterStatus,
                            chapter.published
                          )}
                        </span>

                        {chapter.original_published_at && (
                          <span className="text-xs text-gray-600">
                            Original:{' '}
                            {formatDate(
                              chapter.original_published_at
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="rounded-xl border border-[var(--ui-border)] px-4 py-2.5 text-sm text-ui-accent"
                        disabled={copyingToDocs || savingChapter} onClick={() => void copyChapterToNookDocs()}
                        title="Cria um documento independente com o texto do capítulo">
                        {copyingToDocs ? 'Copiando…' : 'Copiar texto para NookDocs'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void saveChapter(
                            'draft'
                          )
                        }
                        disabled={
                          savingChapter ||
                          mediaUploading
                        }
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-gray-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-50 transition"
                      >
                        {savingChapter
                          ? 'Salvando...'
                          : 'Salvar rascunho'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void saveChapter(
                            'published'
                          )
                        }
                        disabled={
                          savingChapter ||
                          mediaUploading
                        }
                        className="rounded-xl bg-ui-action px-4 py-2.5 text-sm font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                      >
                        {savingChapter
                          ? 'Salvando...'
                          : 'Publicar'}
                      </button>
                    </div>
                  </div>

                  {storyMetadata.story_kind === 'original' && !chapter.published && <BetaReadingInvite key={chapter.id} chapterId={chapter.id} />}
                  <details className="mb-5 rounded-2xl border border-ui-accent/20 bg-ui-accent/[.04] p-4" open={chapterStatus==='scheduled'||undefined}><summary className="min-h-9 cursor-pointer text-sm font-semibold text-ui-accent">Agendar atualização</summary><div className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-xs text-white/65">Dia e horário de publicação<input type="datetime-local" value={scheduledFor} onChange={e=>setScheduledFor(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-[#171018] px-3 text-sm text-white [color-scheme:dark]"/></label><button type="button" disabled={savingChapter||mediaUploading||!scheduledFor} onClick={()=>void saveChapter('scheduled')} className="nook-primary">Agendar capítulo</button></div><p className="mt-3 text-xs leading-6 text-white/50">Horário do seu dispositivo. A atualização fica visível no calendário de quem segue você e é liberada automaticamente no minuto marcado.</p>{chapterStatus==='scheduled'&&<button type="button" disabled={savingChapter} onClick={()=>void saveChapter('draft')} className="mt-2 min-h-11 text-xs text-rose-200">Cancelar agendamento e salvar como rascunho</button>}</details>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
                    {chapter.banner_url&&<ChapterBanner value={chapter.banner_url} className="max-h-80 w-full rounded-t-2xl"/>}
                    <div className="border-b border-white/10 bg-black/20 px-3 sm:px-6 py-3">
                      <label className="block text-sm font-semibold text-ui-accent">No sumário
                        <select value={entryKind} onChange={event => setEntryKind(event.target.value as ChapterKind)} className="ml-3 min-h-11 rounded-xl border border-ui-accent/20 bg-[#171018] px-3 text-white">
                          {Object.entries(chapterKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                        </select>
                      </label>
                      <input
                        value={
                          chapterTitle
                        }
                        onChange={(event) =>
                          setChapterTitle(
                            event.target.value
                          )
                        }
                        maxLength={150}
                        className="w-full border-none bg-transparent px-2 py-3 text-2xl sm:text-3xl font-semibold text-white outline-none placeholder:text-gray-700"
                        placeholder="Título do capítulo"
                      />
                    </div>

                    {previewMode ? (
                      <article className="chapter-preview min-h-[900px] px-4 sm:px-12 lg:px-20 py-10 text-[17px] leading-8 text-gray-200">
                        <div
                          dangerouslySetInnerHTML={{
                            __html:
                              sanitizeHtml(
                                chapterBody
                              ) ||
                              '<p>O capítulo está vazio.</p>',
                          }}
                        />

                        {authorNotes.trim() && (
                          <div className="mt-12 border-t border-white/10 pt-8">
                            <p className="text-xs uppercase tracking-[0.2em] text-ui-accent/70">
                              NOTAS DO AUTOR
                            </p>

                            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-gray-400">
                              {
                                authorNotes
                              }
                            </p>
                          </div>
                        )}
                      </article>
                    ) : (
                      <>
                        {(tags.some(tag => tag.toLowerCase() === 'nookau') || chapterBody.includes('data-au=')) &&
                          <AuComposer focusPanel={searchParams.get('montar')==='1'} saveDraft={chapterStatus==='draft'?()=>void saveChapter('draft'):undefined} startImport={searchParams.get('importar')==='x'} key={chapter.id} editor={editorRef} onChange={syncEditorBody}
                            disabled={savingChapter || mediaUploading} upload={handleMediaSelect} />}
                        <div className="sticky top-[var(--site-shell-height)] z-30 border-b border-white/10 bg-[#0d0a0e]/98 backdrop-blur">
                          <div className="flex items-center gap-1 overflow-x-auto p-2 sm:flex-wrap">
                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                executeCommand(
                                  'bold'
                                )
                              }
                              className="editor-toolbar-button font-bold"
                              title="Negrito"
                            >
                              B
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                executeCommand(
                                  'italic'
                                )
                              }
                              className="editor-toolbar-button italic"
                              title="Itálico"
                            >
                              I
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                executeCommand(
                                  'underline'
                                )
                              }
                              className="editor-toolbar-button underline"
                              title="Sublinhado"
                            >
                              U
                            </button>

                            <span className="editor-toolbar-divider" />

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                setAlignment(
                                  'left'
                                )
                              }
                              className="editor-toolbar-button"
                              title="Alinhar à esquerda"
                            >
                              <span className="text-lg">
                                ≡
                              </span>
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                setAlignment(
                                  'center'
                                )
                              }
                              className="editor-toolbar-button"
                              title="Centralizar"
                            >
                              <span className="text-lg">
                                ≡
                              </span>
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                setAlignment(
                                  'right'
                                )
                              }
                              className="editor-toolbar-button"
                              title="Alinhar à direita"
                            >
                              <span className="text-lg">
                                ≡
                              </span>
                            </button>

                            <button
                              type="button"
                              onMouseDown={event => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() => setAlignment('justify')}
                              className="editor-toolbar-button"
                              title="Justificar texto"
                              aria-label="Justificar texto"
                            >
                              <AlignJustify size={18} aria-hidden="true" />
                            </button>

                            <span className="editor-toolbar-divider" />

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                executeCommand(
                                  'formatBlock',
                                  'h2'
                                )
                              }
                              className="editor-toolbar-button text-xs font-semibold"
                              title="Título"
                            >
                              Título
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                executeCommand(
                                  'formatBlock',
                                  'blockquote'
                                )
                              }
                              className="editor-toolbar-button text-xs"
                              title="Citação"
                            >
                              Citação
                            </button>

                            <span className="editor-toolbar-divider" />

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={
                                handleMediaButtonClick
                              }
                              className="editor-toolbar-button text-xs"
                              title="Adicionar imagem ou GIF"
                            >
                              Imagem / GIF
                            </button>

                            <input
                              ref={
                                mediaInputRef
                              }
                              type="file"
                              disabled={savingChapter || mediaUploading}
                              accept={profilePhotoAccept}
                              multiple
                              onChange={
                                event => void handleMediaSelect(event)
                              }
                              className="hidden"
                            />

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={() =>
                                setShowLinkBox(
                                  (current) =>
                                    !current
                                )
                              }
                              className="editor-toolbar-button text-xs"
                              title="Adicionar link"
                            >
                              Link
                            </button>

                            <button
                              type="button"
                              onMouseDown={(
                                event
                              ) => {
                                event.preventDefault();
                                saveSelection();
                              }}
                              onClick={
                                addHorizontalRule
                              }
                              className="editor-toolbar-button text-xs"
                              title="Adicionar separador"
                            >
                              Separador
                            </button>

                            <button
                              type="button"
                              className="editor-toolbar-button gap-1.5 text-xs"
                              aria-haspopup="dialog"
                              title="Selecione uma palavra ou expressão para adicionar ou editar o significado"
                              onPointerDown={saveSelection}
                              onMouseDown={event => event.preventDefault()}
                              onClick={openDefinitionEditor}
                            >
                              <Highlighter size={15} aria-hidden="true" /> Grifar
                            </button>

                            <span className="ml-auto px-2 text-[11px] text-gray-600">
                              {
                                chapterMedia.length
                              }
                              /{MAX_MEDIA}
                            </span>
                          </div>

                          {definitionError && <p role="alert" className="px-3 pb-2 text-sm text-ui-accent">{definitionError}</p>}

                          <dialog ref={definitionDialog} className="chapter-definition-dialog" aria-labelledby="edit-chapter-definition-title">
                            <h2 id="edit-chapter-definition-title" className="text-lg font-semibold">
                              {editingDefinition ? 'Editar significado' : 'Grifar com significado'}
                            </h2>
                            <p className="mb-4 mt-2 break-words"><mark className="rounded bg-amber-200 px-1 text-amber-950">{definitionTerm}</mark></p>
                            <label className="block text-sm font-medium" htmlFor="chapter-definition-input">Significado</label>
                            <textarea
                              id="chapter-definition-input"
                              autoFocus
                              rows={4}
                              maxLength={maxChapterDefinitionLength}
                              value={definition}
                              onChange={event => setDefinition(event.target.value)}
                              className="mt-2 w-full rounded-lg border border-[var(--ui-border)] bg-[var(--ui-bg)] p-3"
                            />
                            <div className="mt-4 flex flex-wrap justify-end gap-2 text-sm">
                              {editingDefinition && <button type="button" className="rounded-lg px-3 py-2 text-ui-accent" onClick={() => changeDefinition(true)}>Remover grifo</button>}
                              <button type="button" className="rounded-lg px-3 py-2" onClick={() => definitionDialog.current?.close()}>Cancelar</button>
                              <button type="button" className="rounded-lg bg-ui-action px-3 py-2 font-medium text-ui-on-action disabled:opacity-50" disabled={!definition.trim()} onClick={() => changeDefinition()}>
                                Salvar grifo
                              </button>
                            </div>
                          </dialog>

                          {showLinkBox && (
                            <div className="border-t border-white/10 p-3">
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <input
                                  ref={
                                    linkInputRef
                                  }
                                  value={
                                    linkValue
                                  }
                                  onChange={(
                                    event
                                  ) =>
                                    setLinkValue(
                                      event.target.value
                                    )
                                  }
                                  onKeyDown={(
                                    event
                                  ) => {
                                    if (
                                      event.key ===
                                      'Enter'
                                    ) {
                                      event.preventDefault();
                                      addLink();
                                    }

                                    if (
                                      event.key ===
                                      'Escape'
                                    ) {
                                      event.preventDefault();
                                      setShowLinkBox(
                                        false
                                      );
                                      setLinkValue(
                                        ''
                                      );
                                    }
                                  }}
                                  placeholder="https://exemplo.com"
                                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-ui-accent/40"
                                />

                                <button
                                  type="button"
                                  onMouseDown={(
                                    event
                                  ) => {
                                    event.preventDefault();
                                    saveSelection();
                                  }}
                                  onClick={
                                    addLink
                                  }
                                  className="rounded-lg bg-ui-action px-4 py-2 text-sm font-medium text-ui-on-action hover:bg-ui-action-end transition"
                                >
                                  Inserir link
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <label data-import-chapter={chapter.id} className="mx-5 my-2 inline-flex min-h-11 cursor-pointer items-center rounded-md border border-ui-accent/25 px-3 text-sm font-semibold text-ui-accent focus-within:outline-2">
                          {importingChapter ? 'Importando…' : 'Importar .docx ou PDF'}
                          <input type="file" className="sr-only" accept=".docx,.doc,.pdf" disabled={importingChapter || savingChapter} onChange={event => void handleImportChapter(event)} />
                        </label>

                        <ChapterTextTools editor={editorRef} onChange={syncEditorBody}
                          onRulesChange={updateReplacementRules} />
                        <div
                          ref={
                            editorRef
                          }
                          contentEditable
                          suppressContentEditableWarning
                          onInput={
                            handleEditorInput
                          }
                          onPaste={
                            handleEditorPaste
                          }
                          onKeyDown={
                            handleEditorKeyDown
                          }
                          onMouseUp={
                            saveSelection
                          }
                          onKeyUp={
                            saveSelection
                          }
                          onFocus={
                            saveSelection
                          }
                          className="chapter-editor px-5 sm:px-12 lg:px-20 py-12 text-[17px] leading-8 text-gray-200"
                          spellCheck
                        />
                      </>
                    )}
                  </div>

                  {chapterMedia.length >
                    0 && (
                    <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-sm font-medium">
                            Mídias do capítulo
                          </h2>

                          <p className="mt-1 text-xs text-gray-600">
                            Máximo de 25 arquivos. Cada arquivo pode ter até 5 MB.
                          </p>
                        </div>

                        <span className="text-xs text-gray-500">
                          {
                            chapterMedia.length
                          }
                          /{MAX_MEDIA}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {orderedChapterMedia.map(
                          (media, index) => (
                            <div
                              key={
                                media.id
                              }
                              className="relative overflow-hidden rounded-xl border border-white/10 bg-black/20"
                            >
                              <div className="aspect-video">
                                <img
                                  src={
                                    contentMediaUrl(media.url)
                                  }
                                  alt="Mídia do capítulo"
                                  className="h-full w-full object-cover"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  removeMedia(
                                    media.id
                                  )
                                }
                                disabled={
                                  savingChapter
                                }
                                className="absolute right-2 top-2 rounded-lg border border-white/10 bg-black/70 px-2 py-1 text-xs text-gray-300 hover:bg-red-500/80 hover:text-white disabled:opacity-50 transition"
                              >
                                Remover
                              </button>

                              <div className="border-t border-white/10 px-3 py-2 text-[10px] uppercase tracking-wide text-gray-600">
                                <div className="flex items-center justify-between gap-2">
                                  <span>{index + 1} · {media.type === 'gif' ? 'GIF' : 'Imagem'}</span>
                                  <div className="flex gap-1 text-[var(--ui-text)]">
                                    <button type="button" className="grid size-9 place-items-center rounded border border-[var(--ui-border)] disabled:opacity-30"
                                      aria-label={`Mover mídia ${index + 1} para antes`} disabled={!canMoveChapterMedia(index, -1)}
                                      onClick={() => moveChapterMedia(index, -1)}>←</button>
                                    <button type="button" className="grid size-9 place-items-center rounded border border-[var(--ui-border)] disabled:opacity-30"
                                      aria-label={`Mover mídia ${index + 1} para depois`} disabled={!canMoveChapterMedia(index, 1)}
                                      onClick={() => moveChapterMedia(index, 1)}>→</button>
                                  </div>
                                </div>
                                {!media.existing && <span>Não salva</span>}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </section>
                  )}

                  <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-medium">
                          NOTAS DO AUTOR
                        </h2>

                        <p className="mt-1 text-xs text-gray-600">
                          Uma mensagem opcional para seus leitores no final do capítulo.
                        </p>
                      </div>

                      <span className="text-xs text-gray-600">
                        {
                          authorNotes.length
                        }
                        /5000
                      </span>
                    </div>

                    <textarea
                      value={
                        authorNotes
                      }
                      onChange={(event) =>
                        setAuthorNotes(
                          event.target.value
                        )
                      }
                      maxLength={5000}
                      rows={6}
                      placeholder="Escreva uma mensagem para seus leitores..."
                      className="mt-4 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-gray-700 focus:border-ui-accent/40"
                    />
                  </section>

                  <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h2 className="text-base font-medium">
                          Publicação
                        </h2>

                        <p className="mt-1 text-xs text-gray-600">
                          Salve como rascunho, publique agora ou retire o capítulo do ar.
                        </p>
                      </div>

                      <select
                        value={
                          chapterStatus
                        }
                        onChange={(event) => {
                          const nextStatus =
                            event.target
                              .value as ChapterStatus;

                          setChapterStatus(
                            nextStatus
                          );
                        }}
                        className="rounded-xl border border-white/10 bg-[#110e12] px-4 py-3 text-sm text-white outline-none focus:border-ui-accent/40"
                      >
                        <option value="draft">
                          Rascunho privado
                        </option>

                        <option value="scheduled">Agendado</option>
                        <option value="published">
                          Publicar agora
                        </option>

                        <option value="unpublished">
                          Retirar do ar
                        </option>
                      </select>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          void saveChapter(
                            'draft'
                          )
                        }
                        disabled={
                          savingChapter ||
                          mediaUploading
                        }
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 text-sm text-gray-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-50 transition"
                      >
                        {savingChapter
                          ? 'Salvando...'
                          : 'Salvar rascunho'}
                      </button>

                      <button
                        type="submit"
                        disabled={
                          savingChapter ||
                          mediaUploading
                        }
                        className="rounded-xl bg-ui-action px-5 py-3 text-sm font-medium text-ui-on-action hover:bg-ui-action-end disabled:opacity-50 transition"
                      >
                        {savingChapter
                          ? 'Salvando...'
                          : chapterStatus ===
                              'published'
                            ? 'Publicar capítulo'
                            : chapterStatus ===
                                'unpublished'
                              ? 'Retirar do ar'
                              : 'Salvar capítulo'}
                      </button>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                    <h2 className="text-base font-medium">
                      Histórico de publicação
                    </h2>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                        <p className="text-[10px] uppercase tracking-wider text-gray-600">
                          Criado em
                        </p>

                        <p className="mt-2 text-sm text-gray-300">
                          {formatDate(
                            chapter.created_at
                          )}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                        <p className="text-[10px] uppercase tracking-wider text-gray-600">
                          Publicação original
                        </p>

                        <p className="mt-2 text-sm text-gray-300">
                          {formatDate(
                            chapter.original_published_at
                          )}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                        <p className="text-[10px] uppercase tracking-wider text-gray-600">
                          Republicação
                        </p>

                        <p className="mt-2 text-sm text-gray-300">
                          {formatDate(
                            chapter.republished_at
                          )}
                        </p>
                      </div>
                    </div>
                  </section>
                </form>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
