'use client';
import { useTranslation } from '@/components/Language';

import AccountBadge, { type AccountBadgeFlags } from '@/components/AccountBadge';
import {contentMediaUrl} from '@/lib/security/content-media';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellRing, MessageCircle, Settings2, ArrowUpRight } from 'lucide-react';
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
  const t = useTranslation();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [section, setSection] = useState<'general' | 'messages'>('general');
  const [pending, setPending] = useState<string[]>([]);
  const [dismissError, setDismissError] = useState('');
  const dismissed = useRef(new Set<string>());
  const [loadedSection, setLoadedSection] = useState<typeof section>();
  const request = useRef<AbortController | null>(null);
  const initialLoading = loading && loadedSection !== section;
  const visible = notifications.filter(item => !pending.includes(item.id));

  const loadNotifications = useCallback(async (background = false) => {
    if (background && request.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    if (!background) {
      setLoading(true);
      setError('');
    }
    try {
      const response = await fetch('/api/notifications?unread=1&section=' + section, { cache: 'no-store', signal });
      if (response.status === 401) {
        if (!signal?.aborted) { setNeedsLogin(true); setNotifications([]); }
        return false;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar suas notificações.');
      if (!signal.aborted) {
        const items: NotificationItem[] = Array.isArray(data.notifications) ? data.notifications : [];
        setNotifications(items.filter(item => !item.read_at && !dismissed.current.has(item.id)));
        setNeedsLogin(false);
      }
      return true;
    } catch (cause) {
      if (!signal.aborted && !background) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar suas notificações.');
      return false;
    } finally {
      if (request.current === controller) request.current = null;
      if (!signal.aborted && !background) { setLoading(false); setLoadedSection(section); }
    }
  }, [section]);

  useEffect(() => {
    void loadNotifications();
    const refresh = () => {
      if (!document.hidden) void loadNotifications(true);
    };
    window.addEventListener('nooklie:notification-count-changed', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('nooklie:notification-count-changed', refresh);
      document.removeEventListener('visibilitychange', refresh);
      request.current?.abort();
    };
  }, [loadNotifications]);

  async function dismissNotification(item: NotificationItem) {
    if (pending.includes(item.id) || dismissed.current.has(item.id)) return;
    setPending(items => [...items, item.id]);
    setDismissError('');
    setMessage('');
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
        keepalive: true,
      });
      if (!response.ok) throw new Error('Não foi possível fechar a notificação. Tente novamente.');
      dismissed.current.add(item.id);
      setNotifications(items => items.filter(notification => notification.id !== item.id));
      setMessage('Notificação dispensada.');
      window.dispatchEvent(new Event('nooklie:notifications-changed'));
    } catch {
      setDismissError('Não foi possível fechar a notificação. Tente novamente.');
    } finally {
      setPending(items => items.filter(id => id !== item.id));
    }
  }

  return <main className="workspace-page notification-workspace">
    <div className="notification-workspace-inner">
      <header className="workspace-hero notification-workspace-header">
        <div>
          <Bell size={26} className="text-ui-accent" aria-hidden="true" />
          <h1>{t("Notificações")}</h1>
        </div>
        <div className="notification-header-actions">
          {!initialLoading && !needsLogin && <details className="notification-settings">
            <summary className="workspace-icon-action" aria-label="Opções de notificações" title="Opções de notificações">
              <Settings2 size={19} aria-hidden="true" />
            </summary>
            <div>
              <Link href="/configuracoes#notificacoes"><BellRing size={17} aria-hidden="true" /> {t("Configurar alertas")}</Link>
              <Link href={reprimandPath}>{t("Minhas repreensões")} <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
          </details>}
        </div>
      </header>
      {!needsLogin && <div className="notification-controls">
        <nav aria-label="Seções de notificações" className="notification-sections">
          {([['general', 'Geral', Bell], ['messages', 'Mensagens', MessageCircle]] as const).map(([value, label, Icon]) =>
            <button type="button" key={value} aria-pressed={section === value}
              onClick={() => {
                if (section === value) return;
                setSection(value); setNotifications([]); setLoading(true); setMessage(''); setDismissError('');
              }}><Icon size={17} aria-hidden="true" /> {label}</button>
          )}
        </nav>
      </div>}
    {initialLoading && <div className="mt-5 divide-y divide-white/10">
      <span role="status" className="sr-only">{t("Carregando suas notificações…")}</span>
      {[1, 2, 3].map(item => <div key={item} aria-hidden="true" className="flex gap-3 py-5">
        <div className="bg-ui-accent/10 size-11 shrink-0 rounded-full" />
        <div className="w-full space-y-3">
          <div className="bg-ui-accent/10 h-4 w-3/5 rounded" />
          <div className="bg-ui-accent/10 h-3 w-4/5 rounded" />
          <div className="bg-ui-accent/10 h-3 w-20 rounded" />
        </div>
      </div>)}
    </div>}
    {error && <div role="alert" className="mt-6 rounded-2xl border border-rose-300/25 bg-rose-300/5 p-5"><p className="text-sm leading-7 text-rose-100">{error}</p><button type="button" onClick={() => void loadNotifications()} disabled={loading} className="mt-3 min-h-11 text-sm text-ui-accent underline disabled:opacity-40">{t("Tentar novamente")}</button></div>}
    <p role="status" className="sr-only">{message}</p>
    {dismissError && <p role="alert" className="mt-4 text-sm">{dismissError}</p>}
    {!initialLoading && needsLogin && <section className="notification-empty"><BellRing className="mx-auto text-ui-accent" size={36}/><h2 className="mt-5 text-xl font-bold">{t("Entre para ver suas notificações")}</h2><p className="mt-3 text-sm leading-7 text-white/60">{t("As atualizações desta área são pessoais e ficam vinculadas à sua conta.")}</p><Link href="/login" className="discovery-secondary mt-6">{t("Entrar na minha conta")}</Link></section>}
    {!initialLoading && !needsLogin && !error && !pending.length && visible.length === 0 && <section className="notification-empty">
      <Bell className="mx-auto text-ui-accent" size={32} aria-hidden="true" />
      <h2 className="mt-4 text-xl font-bold">{section === 'messages' ? 'Nenhuma mensagem nova' : 'Você está em dia'}</h2>
    </section>}
    {!initialLoading && !needsLogin && visible.length > 0 && <div className="notification-list">{visible.map(item => {
      const href=notificationDestination(item.href);
      const severity = item.notification_type==='moderation_warning' ? 2 : item.href === reprimandPath
        ? Object.values(reprimandLevels).indexOf(item.title as (typeof reprimandLevels)[keyof typeof reprimandLevels]) + 1 : 0;
      const warningStyle = ['', 'border-l-sky-500 bg-sky-500/10', 'border-l-amber-500 bg-amber-500/10',
        'border-l-orange-500 bg-orange-500/15', 'border-l-red-500 bg-red-500/15', 'border-l-rose-600 bg-rose-600/20'][severity];
      return <article key={item.id} aria-label={item.title}
        className={`notification-row ${severity ? 'border-l-4 ' + warningStyle : ''}`}>
        {item.actor && <div className="notification-avatar">
          <Link href={notificationDestination('/perfil/' + encodeURIComponent(item.actor.username))!}
            aria-label={'Perfil de ' + (item.actor.display_name || item.actor.username)}>
            {item.actor.avatar_url
              ? <img loading="lazy" decoding="async" src={contentMediaUrl(item.actor.avatar_url)} alt="" className="h-full w-full object-cover" />
              : item.actor.username[0].toUpperCase()}
          </Link>
        </div>}
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold leading-snug">
            {href ? <Link href={href} onClick={() => void dismissNotification(item)} className="notification-title-link">
              {severity > 0 && `Nível ${severity} de 5 · `}{item.title}
            </Link> : item.title}<AccountBadge account={item.actor} />
          </h2>
          {item.body && <p className="notification-body">{item.body}</p>}
          <time dateTime={item.created_at} className="mt-2 block text-xs">
            {new Date(item.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
          </time>
        </div>
        <button type="button" className="notification-dismiss" aria-label={`Dispensar notificação: ${item.title}`}
          title="Dispensar notificação" disabled={pending.includes(item.id)}
          onClick={() => void dismissNotification(item)}>
          <Bell size={19} aria-hidden="true" />
        </button>
      </article>;
    })}</div>}
    </div>
  </main>;
}
