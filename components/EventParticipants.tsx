'use client';

import Link from 'next/link';
import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { contentMediaUrl } from '@/lib/security/content-media';

type Entry = { id: string; title: string; cover_url: string | null; cover_orientation?: string };

export default function EventParticipants({ eventId, canRemove }: { eventId: string; canRemove: boolean }) {
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<{ cursor: string | null } | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  async function removeEntry(entry: Entry) {
    const reason = window.prompt('Motivo para retirar “' + entry.title + '” do evento');
    if (!reason?.trim()) return;
    setRemoving(entry.id);
    setNotice('');
    try {
      const response = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove_entry', event_id: eventId, story_id: entry.id, reason }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setEntries(current => current.filter(story => story.id !== entry.id));
      setNotice('Inscrição retirada do evento.');
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Não foi possível retirar a inscrição.');
    } finally {
      setRemoving(null);
    }
  }

  useEffect(() => {
    if (!open || !request) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ participantes: eventId });
    if (request.cursor) params.set('cursor', request.cursor);
    setLoading(true);
    setError('');
    async function load() {
      try {
        const response = await fetch('/api/events?' + params, { signal: controller.signal });
        if (!response.ok) throw Error('Não foi possível carregar as histórias inscritas.');
        const data: { stories: Entry[]; cursor: string | null } = await response.json();
        if (controller.signal.aborted) return;
        setEntries(existing => request?.cursor ? [...existing, ...data.stories] : data.stories);
        setCursor(data.cursor);
      } catch {
        if (!controller.signal.aborted) setError('Não foi possível carregar as histórias inscritas.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [open, request, eventId]);

  return <section className="border-t border-white/10 pt-4">
    <button type="button" className="discovery-secondary" aria-expanded={open} aria-controls={'entries-' + eventId}
      onClick={() => { setOpen(!open); setRequest(open ? null : { cursor: null }); }}>
      <BookOpen size={16} aria-hidden="true" /> {open ? 'Ocultar histórias inscritas' : 'Ver todas as histórias inscritas'}
    </button>
    {open && <div id={'entries-' + eventId} className="mt-4">
      {entries.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">
        {entries.map(story => <li key={story.id}>
          <Link href={'/historia/' + story.id} className="flex min-h-14 items-center gap-3 rounded-xl border border-white/10 bg-black/15 p-2 hover:border-ui-accent/40">
            {story.cover_url && <span data-cover-orientation={story.cover_orientation} className="relative block h-14 w-10 shrink-0">
              <img src={contentMediaUrl(story.cover_url, 'cover')} alt="" className="h-full w-full rounded-md object-cover" loading="lazy" />
              <ChristmasStoryBadge storyId={story.id} />
            </span>}
            <span className="min-w-0 break-words text-sm font-semibold">{story.title}</span>
          </Link>
          {canRemove && <button type="button" disabled={removing !== null || loading}
            className="discovery-secondary mt-1" onClick={() => void removeEntry(story)}>
            {removing === story.id ? 'Retirando…' : 'Retirar inscrição'}
          </button>}
        </li>)}
      </ul>}
      {notice && <p role="status" className="mt-2 text-sm">{notice}</p>}
      {loading && <p role="status" className="mt-3 text-sm text-white/70">Carregando histórias…</p>}
      {!loading && !error && !entries.length && !cursor && <p className="text-sm text-white/70">Ainda não há histórias inscritas disponíveis.</p>}
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {!loading && (error || cursor) && <button type="button" className="discovery-secondary mt-3"
        onClick={() => setRequest({ cursor: error ? request?.cursor ?? null : cursor })}>
        {error ? 'Tentar novamente' : 'Carregar mais histórias'}
      </button>}
    </div>}
  </section>;
}
