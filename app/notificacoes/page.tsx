'use client';
import RenaissanceFeedback from '@/components/RenaissanceFeedback';
import AccountBadge, { type AccountBadgeFlags } from '@/components/AccountBadge';
import {contentMediaUrl} from '@/lib/security/content-media';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, MessageCircle, RefreshCw } from 'lucide-react';
import { reprimandLevels, reprimandPath } from '@/lib/moderation/reprimands';
import { notificationDestination } from '@/lib/notifications/presentation';

type NotificationItem = {
  actor?: (AccountBadgeFlags & {username:string;display_name:string|null;avatar_url:string|null})|null;
  id: string;
  notification_type?: string;
  title: string;
  body: string;
  href: string | null;
  created_at: string;
  read_at: string | null;
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [section, setSection] = useState<'general' | 'messages'>('general');
  const [busy, setBusy] = useState(false);
  const [loadedSection, setLoadedSection] = useState<typeof section>();
  const request = useRef<AbortController | null>(null);
  const initialLoading = loading && loadedSection !== section;
  const unread = notifications.filter(item => !item.read_at).length;
  const visible = filter === 'unread' ? notifications.filter(item => !item.read_at) : notifications;

  const loadNotifications = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/notifications?section=' + section, { cache: 'no-store', signal });
      if (response.status === 401) {
        if (!signal?.aborted) { setNeedsLogin(true); setNotifications([]); }
        return false;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar suas notificações.');
      if (!signal?.aborted) { setNotifications(Array.isArray(data.notifications) ? data.notifications : []); setNeedsLogin(false); }
      return true;
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar suas notificações.');
      return false;
    } finally {
      if (!signal.aborted) { setLoading(false); setLoadedSection(section); }
    }
  }, [section]);

  useEffect(() => {
    void loadNotifications();
    return () => request.current?.abort();
  }, [loadNotifications]);

  function openNotification(item: NotificationItem) {
    if (item.read_at) return;
    void fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id }),
      keepalive: true,
    }).then(response => {
      if (!response.ok) return;
      setNotifications(items => items.map(notification =>
        notification.id === item.id ? { ...notification, read_at: new Date().toISOString() } : notification
      ));
      window.dispatchEvent(new Event('nooklie:notifications-changed'));
    }).catch(() => {});
  }

  async function markRead(id?: string) {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id, section } : { all: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível marcar como lida.');
      window.dispatchEvent(new Event('nooklie:notifications-changed'));
      const now = new Date().toISOString();
      setNotifications(items => items.map(item => !item.read_at && (!id || item.id === id) ? { ...item, read_at: now } : item));
      setMessage(id ? 'Notificação marcada como lida.' : 'Todas as notificações foram marcadas como lidas.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar as notificações.'); }
    finally { setBusy(false); }
  }

  return <main data-renaissance-screen="notifications" className="discovery-home"><div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
    <div className="mt-5 flex flex-wrap items-start justify-between gap-5">
      <div><div className="flex items-center gap-3"><Bell className="text-ui-accent" size={28} aria-hidden="true"/><h1 className="text-3xl font-bold">Notificações</h1></div></div>
      <button type="button" disabled={loading || busy} onClick={() => { setMessage(''); void loadNotifications(); }} className="discovery-secondary disabled:opacity-40"><RefreshCw size={16} aria-hidden="true"/>Atualizar</button>
    </div>
    {!initialLoading && !needsLogin && <div className="mt-5 flex flex-wrap gap-3">
      <Link href="/configuracoes#notificacoes" className="discovery-secondary"><BellRing size={16} aria-hidden="true"/>Configurar alertas</Link>
      <Link href={reprimandPath} className="discovery-secondary">Minhas repreensões</Link>
    </div>}
    {!needsLogin && <nav aria-label="Seções de notificações" className="renaissance-segments mt-7 flex flex-wrap gap-2">
      {([['general', 'Geral', Bell], ['messages', 'Mensagens', MessageCircle]] as const).map(([value, label, Icon]) =>
        <button type="button" key={value} disabled={busy} aria-pressed={section === value}
          className={section === value ? 'nook-primary' : 'discovery-secondary'}
          onClick={() => {
            if (section === value) return;
            setSection(value); setNotifications([]); setLoading(true); setMessage('');
          }}><Icon size={17} aria-hidden="true"/> {label}</button>)}
    </nav>}
    {!needsLogin && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
      <div role="group" aria-label="Filtrar notificações" className="flex gap-2">{([['all','Todas'],['unread','Não lidas']] as const).map(([value,label]) => <button key={value} type="button" aria-pressed={filter===value} onClick={() => setFilter(value)} className={`min-h-11 rounded-full border px-4 text-sm ${filter===value ? 'border-ui-accent/50 bg-ui-accent/15 text-ui-accent' : 'border-white/15 text-white/65 hover:bg-white/5'}`}>{label}{value==='unread' && !initialLoading && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs">{unread}</span>}</button>)}</div>
      {!initialLoading && !error && <button type="button" disabled={loading || busy} onClick={() => void markRead()} className="flex min-h-11 items-center gap-2 text-sm text-ui-accent disabled:opacity-40"><CheckCheck size={17} aria-hidden="true"/>Marcar todas como lidas</button>}
    </div>}
    {initialLoading && <div className="mt-5 divide-y divide-white/10">
      <span role="status" className="sr-only">Carregando suas notificações…</span>
      {[1, 2, 3].map(item => <div key={item} aria-hidden="true" className="flex gap-3 py-5">
        <div className="bg-ui-accent/10 size-11 shrink-0 rounded-full" />
        <div className="w-full space-y-3">
          <div className="bg-ui-accent/10 h-4 w-3/5 rounded" />
          <div className="bg-ui-accent/10 h-3 w-4/5 rounded" />
          <div className="bg-ui-accent/10 h-3 w-20 rounded" />
        </div>
      </div>)}
    </div>}
    {error && <div role="alert" className="mt-6 rounded-2xl border border-rose-300/25 bg-rose-300/5 p-5"><p className="text-sm leading-7 text-rose-100">{error}</p><button type="button" onClick={() => void loadNotifications()} disabled={loading || busy} className="mt-3 min-h-11 text-sm text-ui-accent underline disabled:opacity-40">Tentar novamente</button></div>}
    <RenaissanceFeedback message={message} />
    {!initialLoading && needsLogin && <section className="mt-8 rounded-3xl border border-ui-accent/20 bg-[#241520] p-7 text-center"><BellRing className="mx-auto text-ui-accent" size={36}/><h2 className="mt-5 text-xl font-bold">Entre para ver suas notificações</h2><p className="mt-3 text-sm leading-7 text-white/60">As atualizações desta área são pessoais e ficam vinculadas à sua conta.</p><Link href="/login" className="discovery-secondary mt-6">Entrar na minha conta</Link></section>}
    {!initialLoading && !needsLogin && !error && visible.length===0 && <section className="mt-8 rounded-3xl border border-dashed border-ui-accent/25 p-8 text-center"><Bell className="mx-auto text-ui-accent" size={38}/><h2 className="mt-5 text-xl font-bold">{filter==='unread' && notifications.length ? 'Tudo em dia!' : section === 'messages' ? 'Nenhuma notificação de mensagem' : 'Nenhuma notificação por enquanto'}</h2><p className="mx-auto mt-3 max-w-md text-sm leading-7 text-white/60">{filter==='unread' && notifications.length ? 'Você já leu todas as notificações desta lista.' : 'Quando houver uma atualização para sua conta, ela aparecerá aqui.'}</p><Link href="/inicio" className="discovery-secondary mt-6">Minhas leituras</Link></section>}
    {!initialLoading && !needsLogin && visible.length > 0 && <div className="renaissance-notification-list mt-5 divide-y divide-white/10">{visible.map(item => {
      const href=notificationDestination(item.href);
      const severity = item.notification_type==='moderation_warning' ? 2 : item.href === reprimandPath
        ? Object.values(reprimandLevels).indexOf(item.title as (typeof reprimandLevels)[keyof typeof reprimandLevels]) + 1 : 0;
      const warningStyle = ['', 'border-l-sky-500 bg-sky-500/10', 'border-l-amber-500 bg-amber-500/10',
        'border-l-orange-500 bg-orange-500/15', 'border-l-red-500 bg-red-500/15', 'border-l-rose-600 bg-rose-600/20'][severity];
      return <article key={item.id} data-unread={!item.read_at || undefined} data-severity={severity || undefined} aria-label={`${item.read_at ? 'Lida' : 'Não lida'}: ${item.title}`} className={`px-3 py-4 sm:px-4 ${severity ? 'border-l-4 ' + warningStyle : item.read_at ? '' : 'bg-ui-accent/[0.07]'}`}>
        <div className="flex items-start gap-3">{item.actor&&<Link href={notificationDestination('/perfil/'+encodeURIComponent(item.actor.username))!} onClick={() => openNotification(item)} aria-label={'Perfil de '+(item.actor.display_name||item.actor.username)} className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ui-accent/15">{item.actor.avatar_url?<img loading="lazy" decoding="async" src={contentMediaUrl(item.actor.avatar_url)} alt="" className="h-full w-full object-cover"/>:item.actor.username[0].toUpperCase()}</Link>}<span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${item.read_at ? 'bg-white/20' : 'bg-ui-action'}`} aria-hidden="true"/><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold leading-6">{severity > 0 && `Nível ${severity} de 5 · `}{item.title}<AccountBadge account={item.actor} /></h2>{item.body && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-white/70">{item.body}</p>}<time dateTime={item.created_at} className="mt-3 block text-xs text-white/45">{new Date(item.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</time><div className="mt-4 flex flex-wrap gap-3">{href && <Link href={href} onClick={() => openNotification(item)} className="discovery-secondary">Ver</Link>}{!item.read_at && <button type="button" disabled={busy || loading} onClick={() => void markRead(item.id)} className="min-h-11 rounded-full border border-white/15 px-4 text-sm text-white/70 hover:bg-white/5 disabled:opacity-40">Marcar como lida</button>}</div></div></div>
      </article>;
    })}</div>}
  </div></main>;
}
