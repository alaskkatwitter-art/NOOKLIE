'use client';
import { UiText } from '@/components/Language';


import Link from 'next/link';
import { Bookmark, ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { contentMediaUrl } from '@/lib/security/content-media';

type SavedPost = { id: string; body?: string | null; image_url: string | null };
type SavedReply = { id: string; post_id: string; content: string; image_url: string | null };
type Tab = 'posts' | 'comments';
type Item = SavedPost | SavedReply;

const tabs = { posts: 'Publicações', comments: 'Respostas' } as const;
const routes = { posts: '/api/nook-posts/save?list=1', comments: '/api/nook-comments?saved=1' };

function SavedList({ tab }: { tab: Tab }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch(routes[tab] + '&offset=' + offset, { signal: request.signal, cache: 'no-store' });
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        if (!response.ok) throw Error('Não foi possível carregar os itens salvos.');
        const data = await response.json();
        if (request.signal.aborted) return;
        setItems(current => offset === 0 ? data[tab] : [...current, ...data[tab].filter((item: Item) => !current.some(previous => previous.id === item.id))]);
        setHasMore(Boolean(data.hasMore));
      } catch {
        if (!request.signal.aborted) setError('Não foi possível carregar os itens salvos.');
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => request.abort();
  }, [tab, offset, attempt, router]);

  return (
    <section aria-label={tabs[tab]} className="space-y-3">
      {items.map(item => {
        const reply = 'post_id' in item;
        const href = reply ? '/feed?post=' + item.post_id + '&reply=' + item.id : '/feed?post=' + item.id;
        return (
          <Link key={item.id} prefetch={false} href={href} className="flex items-start gap-3 rounded-2xl border border-[var(--ui-border)] p-4 hover:border-ui-accent/50">
            {item.image_url && <img src={contentMediaUrl(item.image_url, 'feed')} alt="" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-lg object-cover" />}
            <span className="min-w-0 whitespace-pre-wrap break-words text-sm leading-6">
              {(reply ? item.content : item.body) || (reply ? 'Abrir resposta' : 'Abrir publicação')}
            </span>
          </Link>
        );
      })}
      {loading && <p role="status" className="py-4 text-sm opacity-70">Carregando itens salvos…</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {error && <button type="button" className="nook-choice" onClick={() => { setError(''); setLoading(true); setAttempt(value => value + 1); }}><UiText source="Tentar novamente" /></button>}
      {!items.length && !loading && !error && !hasMore && (
        <p className="rounded-2xl border border-dashed border-[var(--ui-border)] p-6 text-sm opacity-70">
          {tab === 'posts' ? 'Nenhuma publicação salva.' : 'Nenhuma resposta salva.'}
        </p>
      )}
      {hasMore && !error && <button type="button" disabled={loading} className="nook-choice" onClick={() => { setLoading(true); setOffset(value => value + 30); }}>Carregar mais</button>}
    </section>
  );
}

export default function LerDepoisPage() {
  const [tab, setTab] = useState<Tab>('posts');

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-6 sm:px-6">
      <Link href="/feed" className="inline-flex min-h-11 items-center gap-2 text-sm text-ui-accent">
        <ArrowLeft size={17} aria-hidden="true" /> Voltar ao Feed
      </Link>
      <h1 className="mb-5 mt-3 flex items-center gap-3 text-2xl font-bold">
        <Bookmark size={24} className="text-ui-accent" aria-hidden="true" /> Itens salvos
      </h1>
      <div className="mb-4 flex gap-2 border-b border-[var(--ui-border)]">
        {(Object.keys(tabs) as Tab[]).map(key => (
          <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
            className={'min-h-11 border-b-2 px-4 text-sm font-semibold ' + (tab === key ? 'border-ui-accent text-ui-accent' : 'border-transparent opacity-75')}>
            {tabs[key]}
          </button>
        ))}
      </div>
      <SavedList key={tab} tab={tab} />
    </main>
  );
}
