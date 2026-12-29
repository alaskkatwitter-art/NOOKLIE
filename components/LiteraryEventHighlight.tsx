'use client';
import { UiText } from '@/components/Language';


import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronRight } from 'lucide-react';

type Highlight = { id: string; title: string };

export default function LiteraryEventHighlight() {
  const [event, setEvent] = useState<Highlight | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/events?destaque=1', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setEvent(data?.event ?? null); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return <Link prefetch={false} href={event ? '/eventos?evento=' + event.id : '/eventos'}
    className="mb-5 flex items-center gap-3 rounded-lg border border-ui-accent/30 bg-ui-accent/10 px-4 py-3 text-sm hover:border-ui-accent">
    <CalendarDays size={20} className="shrink-0" aria-hidden="true" />
    <span className="min-w-0 grow">
      <span className="block text-xs"><UiText source="Eventos literários" /></span>
      <strong className="block break-words">{event?.title ?? 'Ver eventos'}</strong>
    </span>
    <ChevronRight size={18} className="shrink-0" aria-hidden="true" />
  </Link>;
}
