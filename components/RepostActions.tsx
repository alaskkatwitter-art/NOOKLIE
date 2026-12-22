"use client";
import { nookCareFetch } from '@/lib/nookcare/client';
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Repeat2, X } from "lucide-react";
import { lazy, Suspense } from 'react';
const NookPostComposer = lazy(() => import('./NookPostComposer'));
export default function RepostActions({ postId, reposts = 0, quotes = 0 }: { postId: string; reposts?: number; quotes?: number }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [nookled, setNookled] = useState<boolean | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [opened, setOpened] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [people, setPeople] = useState<{ id: string; username: string; display_name: string | null }[] | null>(null);

  async function showPeople() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/nook-posts/reposts?post_id=' + encodeURIComponent(postId), { cache: 'no-store' });
      if (!response.ok) throw Error('Não foi possível carregar as republicações.');
      const { reposts } = await response.json();
      setPeople(reposts.flatMap((entry: { author?: { id: string; username: string; display_name: string | null } }) =>
        entry.author?.username ? [entry.author] : []));
    } catch {
      setError('Não foi possível carregar as republicações.');
    } finally {
      setBusy(false);
    }
  }

  async function open() {
    setQuoting(false);
    setPeople(null);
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
      const response = await nookCareFetch('/api/nook-posts/reposts', {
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
      window.dispatchEvent(new Event('nooklie:reposts-changed'));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Nooklar · ${reposts} sem comentário e ${quotes} com comentário`}
        data-action-pop={animate || undefined}
        onAnimationEnd={() => setAnimate(false)}
        onClick={() => void open()}
        className="flex min-h-11 min-w-14 items-center justify-center rounded-xl px-2 text-[var(--ui-muted)] hover:bg-white/5"
      >
        <Repeat2 size={21} aria-hidden="true" />
        {reposts+quotes>0 && <span className="ml-1 text-xs">{reposts+quotes}</span>}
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
          <div className="mt-4 grid gap-2">
            <p className="text-sm text-[var(--ui-muted)]">{reposts} sem comentário · {quotes} com comentário</p>
            <button type="button" className="nook-primary" disabled={busy || nookled === null} onClick={() => void toggleSimpleRepost()}>
              {nookled ? 'Desfazer RT simples' : 'Nooklar sem comentário'}
            </button>
            <button type="button" className="nook-primary" disabled={busy} onClick={() => {
              dialog.current?.close();
              setQuoting(true);
            }}>
              Nooklar com comentário
            </button>
            <button type="button" className="discovery-secondary" disabled={busy} onClick={() => void showPeople()}>
              Ver quem nooklou sem comentário
            </button>
            {people && (people.length ? <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Quem nooklou">
              {people.map(person => <li key={person.id}>
                <Link className="block min-h-9 text-sm text-ui-accent" href={'/perfil/' + encodeURIComponent(person.username)}>
                  {person.display_name || '@' + person.username}
                </Link>
              </li>)}
            </ul> : <p role="status" className="text-sm">Nenhuma republicação visível.</p>)}
          </div>
        </>}
      </dialog>
      {quoting && <Suspense fallback={null}>
        <NookPostComposer open quotePostId={postId} onClose={() => setQuoting(false)} onPublished={() => {
          setAnimate(true);
          window.dispatchEvent(new Event('nooklie:reposts-changed'));
        }} />
      </Suspense>}
    </>
  );
}
