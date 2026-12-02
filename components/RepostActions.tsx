"use client";
import { useId, useRef, useState } from "react";
import { Repeat2, X } from "lucide-react";
import { feedImageTypes, maxFeedUploadBytes } from '@/lib/social/attachments';
import { optimizeJpegUpload } from '@/lib/media/optimize-jpeg-client';
export default function RepostActions({ postId }: { postId: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [nookled, setNookled] = useState<boolean | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [opened, setOpened] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setQuoting(false);
    setNookled(null);
    setOpened(true);
    setError("");
    dialog.current?.showModal();
    try {
      const response = await fetch('/api/nook-posts/reposts?post_id=' + encodeURIComponent(postId) + '&status=1', { cache: 'no-store' });
      if (!response.ok) throw Error('Não foi possível carregar a republicação.');
      setNookled(Boolean((await response.json()).nookled));
    } catch {
      setError('Não foi possível carregar o RT simples. Feche e tente novamente.');
    }
  }

  async function toggleSimpleRepost() {
    if (busy || nookled === null) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/nook-posts/reposts', {
        method: nookled ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post_id: postId }),
      });
      if (response.status === 401) throw Error('Entre na sua conta para nooklar.');
      if (!response.ok) throw Error('Não foi possível atualizar seu RT.');
      setNookled(!nookled);
      setAnimate(true);
      dialog.current?.close();
      window.dispatchEvent(new Event('nooklie:simple-reposts-changed'));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const form = photo ? new FormData() : null;
      if (form && photo) {
        form.set('quote_post_id', postId);
        form.set('body', text);
        form.append('files', await optimizeJpegUpload(photo));
      }
      const r = form ? await fetch('/api/nook-posts/attachments', { method: 'POST', body: form }) :
        await fetch("/api/nook-posts/reposts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          post_id: postId,
          comment: text,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(data.error || "Não foi possível nooklar.");
      setAnimate(true);
      setText("");
      setPhoto(null);
      dialog.current?.close();
      window.dispatchEvent(new Event("nooklie:reposts-changed"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        aria-label="Nooklar"
        data-action-pop={animate || undefined}
        onAnimationEnd={() => setAnimate(false)}
        onClick={() => void open()}
        className="flex min-h-11 min-w-14 items-center justify-center rounded-xl px-2 text-[var(--ui-muted)] hover:bg-white/5"
      >
        <Repeat2 size={21} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="nook-dialog nook-repost-dialog"
        onClose={() => setOpened(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        {opened && <>
        <header className="flex items-center gap-3 border-b border-[var(--ui-border)] pb-3">
          <h2 id={titleId} className="min-w-0 flex-1 text-base font-bold">Nooklar</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Fechar" className="nook-composer-tool">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {error && (
          <p role="alert" className="my-3 text-sm text-rose-200">
            {error}
          </p>
        )}
          {!quoting ? <div className="mt-4 grid gap-2">
            <button type="button" className="nook-primary" disabled={busy || nookled === null} onClick={() => void toggleSimpleRepost()}>
              {nookled ? 'Desfazer RT simples' : 'Nooklar sem comentário'}
            </button>
            <button type="button" className="nook-primary" disabled={busy} onClick={() => setQuoting(true)}>
              Nooklar com comentário
            </button>
          </div> : <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="mt-4 space-y-4"
          >
            <textarea
              aria-label="Seu comentário"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={5000}
              rows={5}
              className="w-full rounded-2xl border border-white/15 bg-black/20 p-4"
              placeholder="Acrescente seu comentário…"
            />
            <label className="grid gap-1 text-sm text-ui-accent">Anexar foto
              <input type="file" accept={feedImageTypes.join(',')} disabled={busy} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (!feedImageTypes.includes(file.type) || file.size > maxFeedUploadBytes) {
                  setError('Escolha uma foto JPG, PNG, WebP ou GIF de até 4 MB.');
                } else {
                  setError('');
                  setPhoto(file);
                }
              }} />
            </label>
            {photo && <button type="button" disabled={busy} className="block break-all text-sm text-ui-accent"
              onClick={() => setPhoto(null)}>{photo.name} · Remover</button>}
            <button disabled={busy || !text.trim()} className="nook-primary">
              {busy ? "Nooklando…" : "Nooklar com comentário"}
            </button>
          </form>}
        </>}
      </dialog>
    </>
  );
}
