'use client';
import { nookCareFetch } from '@/lib/nookcare/client';

import { feedback } from '@/lib/motion/system';
import { profilePhotoType } from '@/lib/profile/photo-client';
import { optimizeJpegUpload } from '@/lib/media/optimize-jpeg-client';
import { feedImageTypes, feedVideoTypes, maxFeedUploadBytes } from '@/lib/social/attachments';
import { activeMention } from '@/lib/social/mentions';
import LinkedNewsCard from './LinkedNewsCard';
import LinkedStoryCard from './LinkedStoryCard';
import {isEditorialArticleId, isNewsArticle, newsArticles, newsArticleSlugs} from '@/lib/news/articles';
import {contentMediaUrl} from '@/lib/security/content-media';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ImagePlus, Newspaper, X } from 'lucide-react';

type Story = {
  id: string;
  title: string;
  cover_url: string | null;
};

type Props = {
  open: boolean;
  origin?: 'feed' | 'mural';
  initialNewsSlug?: string;
  initialNewsTitle?: string;
  initialStoryId?: string;
  sharedStory?: boolean;
  initialBody?: string;
  quotePostId?: string;
  author?: { avatar_url?: string | null; username?: string; verified?: boolean } | null;
  onClose: () => void;
  onPublished?: () => void;
};

const MAX_TEXT = 5000;
const MAX_MEDIA = 4;
const ACCEPTED_TYPES = [...feedImageTypes, ...feedVideoTypes];
const PHOTO_INPUT_TYPES = [...ACCEPTED_TYPES, 'image/heic', 'image/heif', '.heic', '.heif'];
const MAX_PHOTO_INPUT = 20 * 1024 * 1024;

async function prepareFeedAttachment(file: File): Promise<File> {
  const detectedType = profilePhotoType(file);
  const extension = file.name.split('.').pop()?.toLowerCase();
  const type = detectedType === 'image/jpg' ? 'image/jpeg' : detectedType ||
    (extension === 'mp4' ? 'video/mp4' : extension === 'webm' ? 'video/webm' : '');
  if (type === 'image/heic' || type === 'image/heif') {
    if (file.size > MAX_PHOTO_INPUT) throw new Error(`“${file.name}” precisa ter até 20 MB para ser convertida.`);
    try {
      const { heicTo } = await import('heic-to/csp');
      const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: .86 });
      const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      return await optimizeJpegUpload(new File([jpeg], name, { type: 'image/jpeg' }));
    } catch {
      throw new Error(`Não consegui abrir “${file.name}”. Tente salvar a foto como JPG.`);
    }
  }
  if (!ACCEPTED_TYPES.includes(type) || !file.size) throw new Error('Use JPG, PNG, WebP, GIF, HEIC, MP4 ou WebM.');
  if (type === 'image/jpeg' && file.size > MAX_PHOTO_INPUT) throw new Error(`“${file.name}” precisa ter até 20 MB para ser redimensionada.`);
  const normalized = file.type === type ? file : new File([file], file.name, { type, lastModified: file.lastModified });
  return optimizeJpegUpload(normalized);
}

export default function NookPostComposer({
  open,
  onClose,
  onPublished,
  origin = 'feed',
  initialNewsSlug,
  initialNewsTitle,
  initialStoryId = '',
  sharedStory = false,
  initialBody = '',
  quotePostId,
  author,
}: Props) {
  const titleId = useId();
  const attachmentId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const [linkPicker, setLinkPicker] = useState<'story' | 'news' | null>(null);
  const [body, setBody] = useState(initialBody);
  const [designCredit, setDesignCredit] = useState('');
  const [parts, setParts] = useState<string[]>([]);
  const sequenceId = useRef<string | null>(null);
  const [caret, setCaret] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [matches, setMatches] = useState<{ query: string; people: { id: string; username: string; display_name: string | null }[] }>();
  const textInput = useRef<HTMLTextAreaElement>(null);
  const mention = mentionDismissed ? null : activeMention(body, caret);
  const query = open ? mention?.query : undefined;
  const suggestions = query && matches?.query === query ? matches.people : [];

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/chat/people?q=' + encodeURIComponent(query), { signal: controller.signal });
        if (!response.ok) return;
        const { people } = await response.json();
        if (!controller.signal.aborted) setMatches({ query, people: (people ?? []).slice(0, 5) });
      } catch { /* Typing a full username works without suggestions. */ }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  function selectMention(username: string) {
    if (!mention) return;
    const prefix = body.slice(0, mention.start) + '@' + username + ' ';
    const updated = prefix + body.slice(mention.end);
    if (updated.length > MAX_TEXT) return;
    setBody(updated);
    setCaret(prefix.length);
    setMentionDismissed(true);
    requestAnimationFrame(() => {
      textInput.current?.focus();
      textInput.current?.setSelectionRange(prefix.length, prefix.length);
    });
  }
  const [storyId, setStoryId] = useState(initialStoryId);
  const [newsSlug,setNewsSlug]=useState(isNewsArticle(initialNewsSlug) || isEditorialArticleId(initialNewsSlug) ? initialNewsSlug : '');
  const [stories, setStories] = useState<Story[]>([]);
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<string[]>([]);
  const previewUrls = useRef(new Set<string>());
  const [loadingStories, setLoadingStories] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [preparingMedia, setPreparingMedia] = useState(false);
  const mediaPreparation = useRef(0);
  const [error, setError] = useState('');

  const canPublish = useMemo(() => {
    if (parts.length) return Boolean(body.trim() && parts.every(part => part.trim()) && !mediaFiles.length && !newsSlug && !storyId);
    if (quotePostId) return body.trim().length > 0;
    return body.trim().length > 0 || mediaFiles.length > 0 || !!newsSlug || !!storyId;
  }, [body, mediaFiles, newsSlug, storyId, quotePostId, parts]);

  const needsStories = open && !sharedStory && (linkPicker === 'story' || Boolean(storyId));
  useEffect(() => {
    if (!needsStories) return;

    setError('');

    let active = true;

    async function loadStories() {
      setLoadingStories(true);

      try {
        const response = await fetch('/api/profile/stories', {
          cache: 'no-store',
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || 'Não foi possível carregar suas histórias.'
          );
        }

        if (active) {
          setStories(data.stories || []);
        }
      } catch (err) {
        console.error(err);

        if (active) {
          setStories([]);
        }
      } finally {
        if (active) {
          setLoadingStories(false);
        }
      }
    }

    loadStories();

    return () => {
      active = false;
    };
  }, [needsStories]);

  /*
   * Libera os previews criados com URL.createObjectURL
   * quando o componente for desmontado.
   */
  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      mediaPreparation.current++;
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    const previousOverflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      node?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  /*
   * Limpa completamente o compositor.
   */
  function resetComposer() {
    setDesignCredit('');
    setParts([]);
    sequenceId.current = null;
    mediaPreparation.current++;
    setPreparingMedia(false);
    mediaPreviews.forEach((url) => {
      URL.revokeObjectURL(url);
      previewUrls.current.delete(url);
    });

    setBody('');
    setCaret(0);
    setMentionDismissed(false);
    setStoryId('');
    setNewsSlug('');
    setLinkPicker(null);
    setMediaFiles([]);
    setMediaPreviews([]);
    setError('');
  }

  function handleClose() {
    if (publishing) return;

    resetComposer();
    onClose();
  }

  /*
   * Seleção de imagens/GIFs.
   */
  async function handleMediaSelection(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!selected.length || preparingMedia) return;

    setError('');
    if (mediaFiles.length + selected.length > MAX_MEDIA) {
      setError(`Você pode adicionar no máximo ${MAX_MEDIA} arquivos.`);
      return;
    }

    const preparation = ++mediaPreparation.current;
    setPreparingMedia(true);
    try {
      const files: File[] = [];
      for (const file of selected) {
        files.push(await prepareFeedAttachment(file));
        if (preparation !== mediaPreparation.current) return;
      }

      if ([...mediaFiles, ...files].reduce((size, file) => size + file.size, 0) > maxFeedUploadBytes) {
        throw new Error('Os arquivos podem somar até 4 MB depois de preparados.');
      }

      const previews = files.map(file => URL.createObjectURL(file));
      previews.forEach(url => previewUrls.current.add(url));
      setMediaFiles(current => [...current, ...files]);
      setMediaPreviews(current => [...current, ...previews]);
    } catch (cause) {
      if (preparation === mediaPreparation.current) {
        setError(cause instanceof Error ? cause.message : 'Não foi possível preparar os arquivos.');
      }
    } finally {
      if (preparation === mediaPreparation.current) setPreparingMedia(false);
    }
  }

  /*
   * Remove uma imagem/GIF selecionado.
   */
  function removeMedia(index: number) {
    const preview = mediaPreviews[index];

    if (preview) {
      URL.revokeObjectURL(preview);
      previewUrls.current.delete(preview);
    }

    setMediaFiles((current) =>
      current.filter((_, fileIndex) => fileIndex !== index)
    );

    setMediaPreviews((current) =>
      current.filter((_, previewIndex) => previewIndex !== index)
    );
  }

  function moveMedia(index: number, offset: -1 | 1) {
    const destination = index + offset;
    if (publishing || destination < 0 || destination >= mediaFiles.length) return;
    function swap<T,>(items: T[]) {
      const ordered = [...items];
      [ordered[index], ordered[destination]] = [ordered[destination], ordered[index]];
      return ordered;
    }
    setMediaFiles(swap);
    setMediaPreviews(swap);
  }

  async function handlePublish() {
    if (!canPublish || publishing || preparingMedia) return;

    setPublishing(true);
    setError('');

    try {
      const fields = { origin, body: body.trim(), story_id: storyId || null, news_slug: newsSlug || null, quote_post_id: quotePostId, design_credit: designCredit.trim() || null };
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        if (value) form.set(key, value);
      }
      for (const file of mediaFiles) form.append('files', file);
      const response = parts.length
        ? await nookCareFetch('/api/nook-posts/nookreads', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: sequenceId.current ??= crypto.randomUUID(), parts: [body, ...parts] }),
        }, textInput.current)
        : mediaFiles.length
        ? await nookCareFetch('/api/nook-posts/attachments', { method: 'POST', body: form }, textInput.current)
        : await nookCareFetch(quotePostId ? '/api/nook-posts/reposts' : '/api/nook-posts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(quotePostId ? { ...fields, post_id: quotePostId, comment: fields.body } : fields),
        }, textInput.current);
      const data = await response.json().catch(() => null);
      if (response.status === 401) {
        window.location.assign('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
        return;
      }
      if (!response.ok) throw new Error(data?.error || 'Não foi possível criar a publicação.');

      /*
       * Sucesso.
       *
       * Importante:
       * não usamos handleClose() aqui porque publishing ainda
       * está como true. Resetamos diretamente antes de fechar.
       */
      feedback();
      resetComposer();
      onClose();
      onPublished?.();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível publicar.'
      );
    } finally {
      setPublishing(false);
    }
  }

  if (!open) return null;

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`nook-composer ${origin === 'feed' ? 'nook-composer-feed' : ''}`}
      onCancel={event => { event.preventDefault(); handleClose(); }}
      onClick={event => { if (event.target === event.currentTarget) handleClose(); }}
    >
      <div className="nook-composer-layout">
        <header className="nook-composer-header">
          <button type="button" onClick={handleClose} disabled={publishing} className="nook-composer-tool" aria-label="Fechar">
            <X size={24} aria-hidden="true" />
          </button>
          <h2 id={titleId} className="text-sm font-bold sm:text-base">{quotePostId ? 'Nooklar com comentário' : origin === 'mural' ? 'Nooklar no mural' : 'Nooklar no feed'}</h2>
          <button type="button" onClick={handlePublish} disabled={!canPublish || publishing || preparingMedia} className="nook-composer-publish">
            {publishing ? 'Publicando…' : preparingMedia ? 'Preparando…' : 'Publicar'}
          </button>
        </header>
        <div className="nook-composer-body">
          <span className="nook-composer-avatar" aria-hidden="true">
            {author?.avatar_url ? <img src={contentMediaUrl(author.avatar_url)} alt="" /> : author?.username?.charAt(0).toUpperCase() || 'N'}
          </span>
          <div className="min-w-0 flex-1">
            <textarea
              ref={textInput}
              value={body}
              maxLength={MAX_TEXT}
              onChange={(event) => {
                setBody(event.target.value);
                setCaret(event.target.selectionStart);
                setMentionDismissed(false);
              }}
              onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && suggestions.length) {
                  event.preventDefault();
                  event.stopPropagation();
                  setMentionDismissed(true);
                }
              }}
              aria-label="Texto do aviso ou publicação"
              placeholder={quotePostId ? 'Acrescente seu comentário…' : origin === 'mural' ? 'Publique alguma coisa no seu mural…' : 'O que está acontecendo?'}
              rows={5}
              className="nook-composer-text"
            />

            {author?.verified && !quotePostId && !parts.length && <label className="my-2 block text-sm font-semibold">Crédito da arte
              <input className="nook-input" maxLength={120} value={designCredit} placeholder="Nome ou @ do designer"
                onChange={event => setDesignCredit(event.target.value)} />
            </label>}
            {parts.map((part, index) => <div key={index} className="my-2 rounded-lg border border-[var(--ui-border)] p-3">
              <label className="block text-sm font-semibold">Parte {index + 2} do NookReads
                <textarea className="nook-composer-text" maxLength={MAX_TEXT} rows={3} value={part} disabled={publishing}
                  onChange={event => setParts(previous => previous.map((value, position) =>
                    position === index ? event.target.value : value))} />
              </label>
              <button type="button" className="discovery-secondary" disabled={publishing}
                onClick={() => setParts(previous => previous.filter((_, position) => position !== index))}>Remover parte</button>
            </div>)}
            {origin === 'feed' && !quotePostId && !storyId && !newsSlug && !mediaFiles.length && !designCredit.trim() && parts.length < 7 &&
              <button type="button" className="discovery-secondary my-2" disabled={publishing || preparingMedia}
                onClick={() => setParts(previous => [...previous, ''])}>
                {parts.length ? 'Adicionar parte' : 'Criar NookReads'}
              </button>}
            {suggestions.length > 0 && <ul aria-label="Sugestões de menções" className="mt-2 rounded-xl border border-ui-accent/20 bg-[#211520] p-1">
              {suggestions.map(person => <li key={person.id}>
                <button type="button" onClick={() => selectMention(person.username)} disabled={publishing}
                  className="block min-h-11 w-full rounded-lg px-3 text-left text-sm text-ui-accent hover:bg-white/10">
                  @{person.username}{person.display_name && <span className="ml-2 text-white/70">{person.display_name}</span>}
                </button>
              </li>)}
            </ul>}

            {mediaPreviews.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {mediaPreviews.map((preview, index) => (
                  <div
                    key={`${preview}-${index}`}
                    className="group relative aspect-square overflow-hidden rounded-2xl border border-white/[0.08] bg-black/30"
                  >
                    {feedVideoTypes.includes(mediaFiles[index]?.type) ? (
                      <video src={preview} muted playsInline preload="metadata" className="h-full w-full object-contain" />
                    ) : (
                    <img
                      src={contentMediaUrl(preview)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    )}

                    <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-lg bg-black/75 px-1 text-white">
                      <span className="px-1 text-xs" aria-label={`Posição ${index + 1}`}>{index + 1}</span>
                      <button type="button" className="grid size-9 place-items-center disabled:opacity-35"
                        aria-label={`Mover anexo ${index + 1} para antes`} disabled={publishing || index === 0}
                        onClick={() => moveMedia(index, -1)}>←</button>
                      <button type="button" className="grid size-9 place-items-center disabled:opacity-35"
                        aria-label={`Mover anexo ${index + 1} para depois`} disabled={publishing || index === mediaFiles.length - 1}
                        onClick={() => moveMedia(index, 1)}>→</button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeMedia(index)}
                      disabled={publishing}
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-ui-action hover:text-ui-on-action disabled:opacity-30"
                      aria-label="Remover arquivo"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {quotePostId && <a href={'/feed?post=' + encodeURIComponent(quotePostId)} target="_blank" rel="noreferrer"
              className="block rounded-lg border border-[var(--ui-border)] p-3 text-sm font-semibold text-ui-accent">Ver publicação original</a>}
            <div id={attachmentId}>
              {(linkPicker === 'news' || newsSlug) && (
                <div className="mt-3">
                  <label className="block text-sm font-semibold">Matéria do jornal
                    <select value={newsSlug} disabled={publishing} onChange={event => {
                      setNewsSlug(event.target.value);
                      if (event.target.value) setStoryId('');
                    }} className="nook-input mt-2 w-full">
                      <option value="">Nenhuma matéria</option>
                      {isEditorialArticleId(initialNewsSlug) && <option value={initialNewsSlug}>{initialNewsTitle || 'Matéria do Jornal Nooklie'}</option>}
                      {newsArticleSlugs.map(slug => <option key={slug} value={slug}>{newsArticles[slug].title}</option>)}
                    </select>
                  </label>
                  <LinkedNewsCard slug={newsSlug} />
                </div>
              )}
              {sharedStory && storyId && <LinkedStoryCard storyId={storyId} />}
              {!sharedStory && (linkPicker === 'story' || storyId) && (
                <label className="mt-3 block text-sm font-semibold">História vinculada
                  <select value={storyId} disabled={publishing || loadingStories} onChange={event => {
                    setStoryId(event.target.value);
                    if (event.target.value) setNewsSlug('');
                  }} className="nook-input mt-2 w-full">
                    <option value="">{loadingStories ? 'Carregando histórias…' : 'Nenhuma história'}</option>
                    {stories.map(story => <option key={story.id} value={story.id}>{story.title}</option>)}
                  </select>
                </label>
              )}
            </div>

            {/* Erro */}
            {error && (
              <div className="mt-4 rounded-xl border border-red-400/15 bg-red-400/[0.05] px-4 py-3">
                <p className="text-xs font-semibold leading-5 text-red-300">
                  {error}
                </p>
              </div>
            )}
          </div>
        </div>

        <footer className="nook-composer-toolbar">
          <input ref={mediaInput} type="file" accept={PHOTO_INPUT_TYPES.join(',')} multiple onChange={handleMediaSelection} hidden />
          <button type="button" className="nook-composer-tool" aria-label="Adicionar imagens, GIFs ou vídeos" title="Adicionar imagens, GIFs ou vídeos" disabled={publishing || preparingMedia || Boolean(parts.length) || mediaFiles.length >= MAX_MEDIA} onClick={() => mediaInput.current?.click()}>
            <ImagePlus size={23} aria-hidden="true" />
          </button>
          {!sharedStory && <button type="button" className="nook-composer-tool" aria-label="Vincular história" title="Vincular história" aria-controls={attachmentId} aria-pressed={linkPicker === 'story' || Boolean(storyId)} disabled={publishing} onClick={() => setLinkPicker(linkPicker === 'story' ? null : 'story')}>
            <BookOpen size={23} aria-hidden="true" />
          </button>}
          {!sharedStory && <button type="button" className="nook-composer-tool" aria-label="Vincular matéria do jornal" title="Vincular matéria do jornal" aria-controls={attachmentId} aria-pressed={linkPicker === 'news' || Boolean(newsSlug)} disabled={publishing} onClick={() => setLinkPicker(linkPicker === 'news' ? null : 'news')}>
            <Newspaper size={23} aria-hidden="true" />
          </button>}
          <span className="ml-auto text-xs tabular-nums text-[var(--ui-muted)]">{body.length} / {MAX_TEXT}</span>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
