'use client';

import { BookOpen, CalendarHeart } from 'lucide-react';
import { HolidaySprig } from '@/components/HolidayArtwork';
import EventList from '@/components/LiteraryEvents';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import UpcomingUpdatesCalendar, { type CalendarStatus, type UpcomingUpdate } from '@/components/UpcomingUpdatesCalendar';

const calendars = [
  { id: 'updates', label: 'Atualizações', caption: 'Capítulos das histórias que você acompanha', icon: BookOpen },
  { id: 'events', label: 'Eventos literários', caption: 'Mostras, desafios e encontros da comunidade', icon: CalendarHeart },
] as const;

export default function CalendarioPage() {
  const [view, setView] = useState<'updates' | 'events'>('updates');
  const [updates, setUpdates] = useState<UpcomingUpdate[]>([]);
  const [status, setStatus] = useState<CalendarStatus>('loading');
  const pending = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    setStatus('loading');
    try {
      const response = await fetch('/api/upcoming-updates', { cache: 'no-store', signal: request.signal });
      if (request.signal.aborted) return;
      if (response.status === 401) {
        setStatus('signed-out');
        return;
      }
      if (!response.ok) throw new Error('Calendário indisponível.');
      const data = await response.json();
      if (request.signal.aborted) return;
      setUpdates(Array.isArray(data.updates) ? data.updates : []);
      setStatus('ready');
    } catch {
      if (!request.signal.aborted) setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="relative mb-5 overflow-hidden rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-5 py-6 sm:px-7">
        <HolidaySprig className="pointer-events-none absolute -bottom-2 right-0 h-24 w-32 opacity-60 sm:right-6" />
        <h1 className="relative text-2xl font-bold sm:text-3xl">Calendário e eventos</h1>
      </header>
      <div role="group" aria-label="Escolher calendário" className="mb-6 grid gap-2 sm:grid-cols-2">
        {calendars.map(({ id, label, caption, icon: Icon }) => (
          <button
            type="button"
            key={id}
            aria-pressed={view === id}
            aria-controls="calendar-panel"
            className="calendar-option"
            data-calendar={id}
            onClick={() => setView(id)}
          >
            <span className="calendar-option-icon"><Icon size={21} aria-hidden="true" /></span>
            <span><span className="block font-bold">{label}</span><span className="mt-1 block text-xs leading-4 text-[var(--ui-muted)]">{caption}</span></span>
          </button>
        ))}
      </div>
      <main id="calendar-panel">
        {view === 'updates' ? (
          <div className="max-w-xl"><UpcomingUpdatesCalendar updates={updates} status={status} onRetry={load} /></div>
        ) : (
          <Suspense fallback={<p>Carregando eventos…</p>}><EventList /></Suspense>
        )}
      </main>
    </div>
  );
}
