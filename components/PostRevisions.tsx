'use client';
import { nookCareFetch } from '@/lib/nookcare/client';

import { useId, useRef, useState } from 'react';
import LinkedStoryCard from '@/components/LinkedStoryCard';
import LinkedNewsCard from '@/components/LinkedNewsCard';
import { contentMediaUrl } from '@/lib/security/content-media';

type Revision = {
  revision: number;
  body: string | null;
  image_url: string | null;
  story_id: string | null;
  news_slug: string | null;
  replaced_at: string;
};

export default function PostRevisions({ postId, body, canEdit, edited, onSaved }: {
  postId: string;
  body: string | null;
  canEdit: boolean;
  edited: boolean;
  onSaved: (body: string) => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function history(before: number | null = null) {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/nook-posts/' + postId + '/history' + (before === null ? '' : '?before=' + before),
        { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setRevisions(current => before === null ? data.revisions : [...current, ...data.revisions]);
      setCursor(data.next);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'Não foi possível carregar o histórico.');
    } finally {
      setLoading(false);
    }
  }

  return <div className="flex flex-wrap gap-3 text-xs text-ui-accent">
    {canEdit && <button type="button" onClick={() => {
      setEditing(true);
      setDraft(body ?? '');
      setError('');
      dialog.current?.showModal();
    }}>Editar publicação</button>}
    {edited && <button type="button" onClick={() => {
      setEditing(false);
      setRevisions([]);
      setCursor(null);
      dialog.current?.showModal();
      void history();
    }}>Editado · Ver versões anteriores</button>}
    <dialog ref={dialog} className="nook-dialog" aria-labelledby={title}
      onCancel={event => { if (loading) event.preventDefault(); }}>
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 id={title} className="text-base font-bold">{editing ? 'Editar publicação' : 'Versões anteriores'}</h2>
        <button type="button" className="nook-choice" disabled={loading} onClick={() => dialog.current?.close()}>Fechar</button>
      </header>
      {error && <p role="alert" className="mb-3 text-sm text-rose-200">{error}</p>}
      {editing ? <form className="grid gap-3" onSubmit={async event => {
        event.preventDefault();
        if (loading) return;
        setLoading(true);
        setError('');
        try {
          const response = await nookCareFetch('/api/nook-posts/' + postId, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ body: draft }),
          });
          const data = await response.json();
          if (!response.ok) throw Error(data.error);
          onSaved(data.post.body);
          dialog.current?.close();
        } catch (failure) {
          setError(failure instanceof Error && failure.message ? failure.message : 'Não foi possível salvar.');
        } finally {
          setLoading(false);
        }
      }}>
        <label className="grid gap-2 text-sm">Texto da publicação
          <textarea className="nook-input min-h-28" value={draft} maxLength={5000} disabled={loading}
            onChange={event => setDraft(event.target.value)} />
        </label>
        <p className="text-sm">Quem pode ver a publicação também pode consultar as versões anteriores.</p>
        <button className="nook-primary" disabled={loading || draft.trim() === (body ?? '')}>Salvar edição</button>
      </form> : <section className="grid gap-3 text-sm">
        {loading && <p role="status">Carregando versões…</p>}
        {!loading && !error && !revisions.length && <p>Sem versões anteriores disponíveis.</p>}
        {revisions.map(revision => <article className="grid gap-2 border-t border-white/15 py-3" key={revision.revision}>
          <time className="text-xs text-white/60" dateTime={revision.replaced_at}>
            Até {new Date(revision.replaced_at).toLocaleString('pt-BR')}
          </time>
          {revision.body && <p className="whitespace-pre-wrap break-words">{revision.body}</p>}
          {revision.image_url && <img alt="Imagem da versão anterior" className="max-h-56 object-contain"
            src={contentMediaUrl(revision.image_url)} loading="lazy" referrerPolicy="no-referrer" />}
          {revision.story_id && <LinkedStoryCard storyId={revision.story_id} />}
          <LinkedNewsCard slug={revision.news_slug} />
          {!revision.body && !revision.image_url && !revision.story_id && !revision.news_slug &&
            <p>Esta versão estava sem legenda.</p>}
        </article>)}
        {cursor !== null && <button type="button" className="nook-choice" disabled={loading}
          onClick={() => void history(cursor)}>Ver versões mais antigas</button>}
      </section>}
    </dialog>
  </div>;
}
