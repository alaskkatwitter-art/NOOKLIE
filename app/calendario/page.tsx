'use client';

import EventList from '@/components/LiteraryEvents';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import UpcomingUpdatesCalendar, { type CalendarStatus, type UpcomingUpdate } from '@/components/UpcomingUpdatesCalendar';

export default function CalendarioPage() {
  const [view,setView] = useState<'updates'|'events'>('updates');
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
      <h1 className="mb-4 text-2xl font-bold">Calendário e eventos</h1>
      <div role="group" aria-label="Calendários" className="mb-5 flex flex-wrap gap-3">{([['updates','Atualizações das histórias'],['events','Eventos literários']] as const).map(([key,label])=><button type="button" key={key} aria-pressed={view===key} onClick={()=>setView(key)} className={'rounded-full border px-4 py-3 '+(view===key?'bg-pink-200 text-black':'border-white/20')}>{label}</button>)}</div>
      {view==='updates'?<main className="max-w-xl"><UpcomingUpdatesCalendar updates={updates} status={status} onRetry={load} /></main>:<Suspense fallback={<p>Carregando eventos…</p>}><EventList /></Suspense>}
    </div>
  );
}
