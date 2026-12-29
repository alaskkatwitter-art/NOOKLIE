"use client";
import { useTranslation, LanguagePicker } from '@/components/Language';


import { SetVideoAutoplay } from '@/components/VideoAutoplayPreference';
import { useFeedHidden } from '@/lib/social/feed-visibility';
import { restoreDocumentUiTheme } from '@/lib/appearance/ui-themes';
import { HolidayLogo } from "@/components/HolidayArtwork";
import AccountBadge from '@/components/AccountBadge';
import { fetchAuthSummary } from '@/lib/auth/client-summary';
import { contentMediaUrl } from "@/lib/security/content-media";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Bell,
  ArrowLeft,
  BookOpen,
  Compass,
  House,
  Menu,
  MessageCircle,
  MessagesSquare,
  NotebookPen,
  Newspaper,
  X,
  UserRound,
  Settings,
  CalendarDays,
  HeartHandshake,
  Heart,
  ShieldCheck,
  Sparkles,
  FlaskConical,
  Briefcase,
  Users,
  LogOut,
  Bookmark,
  ChevronDown,
  Smartphone,
} from "lucide-react";

import { notificationReturnParam, notificationsPath } from '@/lib/notifications/presentation';

function NotificationsBackLink() {
  const t = useTranslation();
  const search = useSearchParams();
  const pathname = usePathname();
  if (pathname === notificationsPath || search.get(notificationReturnParam) !== 'notificacoes') return null;
  return <Link prefetch={false} href={notificationsPath} className="inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-ui-accent hover:underline">
    <ArrowLeft size={16} aria-hidden="true" /> {t("Voltar às notificações")}
  </Link>;
}

function closeDrawer(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

type User = {
  username: string;
  display_name: string | null; verified?: boolean; is_official?: boolean;
  bio?: string | null;
  avatar_url: string | null;
};
const links = [
  ["/inicio", "Início", House],
  ["/explorar", "Explorar", Compass],
  ["/feed", "Feed", MessageCircle],
  ["/chat", "Chat", MessagesSquare],
  ["/biblioteca", "Biblioteca", BookOpen],
  ["/escrever", "Escrever", NotebookPen],
] as const;
const workspaceRoutes = new Set(["/inicio", "/explorar", "/feed", "/biblioteca", "/notificacoes", "/chat", "/configuracoes"]);
const writingLinks = [
  ["/criar-au", "Criar AU", MessagesSquare],
  ["/criar", "Criar História", BookOpen],
  ["/minhas-historias", "Minhas histórias e planejamento", NotebookPen],
  ["/nookdocs", "NookDocs", NotebookPen],
  ["/designers-e-servicos", "Designers e serviços", Briefcase],
] as const;
const communityLinks = [
  ["/calendario", "Calendário e eventos", CalendarDays],
  ["/conexoes", "Conexões e convites", Users],
  ["/entre-nooks", "Entre Nooks", HeartHandshake],
  ["/noticias", "Jornal Nooklie", Newspaper],
  ["/fandoms", "Universos e favoritos", Sparkles],
  ["/equipe", "Equipe e oportunidades", Users],
] as const;
const nooklieLinks = [
  ["/nookroom", "NookRoom", House],
  ["/nookview", "Nookview", Sparkles],
  ["/labs", "Nooklie Labs", FlaskConical],
  ["/baixar", "Baixar o app para Android", Smartphone],
] as const;

const helpLinks = [
  ["/medidas-de-imagens", "Medidas de imagens", BookOpen],
  ["/ouvidoria", "Ouvidoria e ajuda", HeartHandshake],
  ["/politicas", "Políticas da comunidade", ShieldCheck],
  ["/doacoes", "Doação voluntária", Heart],
] as const;

function DrawerGroup({ label, icon: Icon, items, onNavigate }: {
  label: string;
  icon: typeof MessageCircle;
  items: readonly (readonly [string, string, typeof MessageCircle])[];
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslation();
  return (
    <details className="drawer-group">
      <summary>
        <span className="drawer-group-icon"><Icon size={20} aria-hidden="true" /></span>
        {label}
        <ChevronDown size={16} className="drawer-group-chevron" aria-hidden="true" />
      </summary>
      <ul>
        {items.map(([href, text, ItemIcon]) => (
          <li key={href}>
            <Link prefetch={false} href={href} onClick={onNavigate} aria-current={pathname === href ? "page" : undefined}>
              <ItemIcon size={16} aria-hidden="true" />{t(text)}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function SiteNavigation() {
  const t = useTranslation();
  const feedHidden = useFeedHidden();
  const pathname = usePathname();
  const router = useRouter();
  useLayoutEffect(() => { restoreDocumentUiTheme(); }, [pathname]);
  useEffect(() => {
    const documentTheme = new MutationObserver(restoreDocumentUiTheme);
    documentTheme.observe(document.documentElement, {
      attributes: true, attributeFilter: ['data-ui-theme', 'data-ui-preset'],
    });
    function onResume() {
      if (!document.hidden) restoreDocumentUiTheme();
    }
    window.addEventListener('pageshow', restoreDocumentUiTheme);
    window.addEventListener('nooklie:android-resume', restoreDocumentUiTheme);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      documentTheme.disconnect();
      window.removeEventListener('pageshow', restoreDocumentUiTheme);
      window.removeEventListener('nooklie:android-resume', restoreDocumentUiTheme);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, []);
  const setVideoAutoplay = useContext(SetVideoAutoplay);
  const drawer = useRef<HTMLDialogElement>(null);
  const profileMenu = useRef<HTMLDetailsElement>(null);
  const [user, setUser] = useState<User | null>(null);
  const [unread, setUnread] = useState(0);
  const [staff, setStaff] = useState(false);
  const [teamWorkspace, setTeamWorkspace] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [plansPilot, setPlansPilot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastLoaded = useRef(0);
  const authenticated = useRef(false);
  const lastNotificationSummary = useRef<string | null>(null);
  useEffect(() => {
    profileMenu.current?.removeAttribute("open");
    closeDrawer(drawer.current);
    const controller = new AbortController();
    let notificationRequest = 0;
    async function load() {
      // This only retains navigation labels. Every protected endpoint still
      // validates the current session and permissions on the server.
      const authTransition = pathname === '/login' || pathname === '/logout' || pathname === '/cadastro';
      if (authTransition) lastLoaded.current = 0;
      if (!authTransition && Date.now() - lastLoaded.current < 60000) return;
      try {
        const response = pathname === '/feed'
          ? await fetchAuthSummary()
          : await fetch('/api/auth/me?summary=1', { cache: 'no-store', signal: controller.signal });
        if (controller.signal.aborted) return;
        const data = await response.json();
        if (controller.signal.aborted) return;
        authenticated.current = Boolean(response.ok && data.authenticated);
        setUser(authenticated.current ? data.user : null);
        setVideoAutoplay(response.ok && data.authenticated ? data.user?.video_autoplay !== false : true);
        if (response.ok && data.authenticated) {
          const [access] = await Promise.all([
            fetch("/api/admin/access", {
              cache: "no-store",
              signal: controller.signal,
            }),
            refreshNotifications(),
          ]);
          const permissions = access.ok ? await access.json() : null;
          if (!controller.signal.aborted) {
            setStaff(Boolean(permissions?.moderation_allowed));
            setTeamWorkspace(Boolean(permissions?.workspace_allowed));
            setAdmin(Boolean(permissions?.allowed));
            setPlansPilot(Boolean(permissions?.plans_pilot_allowed));
          }
          lastLoaded.current = Date.now();
        } else {
          if (!authTransition && response.status === 401) lastLoaded.current = Date.now();
          lastNotificationSummary.current = null;
          setUnread(0);
          setStaff(false);
          setTeamWorkspace(false);
          setAdmin(false);
          setPlansPilot(false);
        }
      } catch {
        /* Navigation remains available offline. */
      }
    }
    function closeProfile(event: MouseEvent) {
      if (
        profileMenu.current &&
        !profileMenu.current.contains(event.target as Node)
      )
        profileMenu.current.removeAttribute("open");
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") profileMenu.current?.removeAttribute("open");
    }
    async function refreshNotifications() {
      const revision = ++notificationRequest;
      try {
        const response = await fetch("/api/notifications?summary=1", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (controller.signal.aborted || revision !== notificationRequest || !data) return;
        const count = data.unread_count || 0;
        const summary = JSON.stringify([count, data.latest_unread ?? null]);
        const changed = lastNotificationSummary.current !== null && lastNotificationSummary.current !== summary;
        lastNotificationSummary.current = summary;
        setUnread(count);
        if (changed) window.dispatchEvent(new Event('nooklie:notification-count-changed'));
      } catch {
        /* A later navigation retries the badge update. */
      }
    }
    window.addEventListener(
      "nooklie:notifications-changed",
      refreshNotifications,
    );
    function checkVisibleNotifications() {
      if (!document.hidden && authenticated.current) void refreshNotifications();
    }
    const notificationTimer = window.setInterval(checkVisibleNotifications, 120_000 + Math.random() * 30_000);
    document.addEventListener("visibilitychange", checkVisibleNotifications);
    window.addEventListener("nooklie:android-resume", checkVisibleNotifications);
    window.addEventListener("online", checkVisibleNotifications);
    document.addEventListener("click", closeProfile);
    document.addEventListener("keydown", escape);
    window.addEventListener("pageshow", refreshNotifications);
    void load();
    if (pathname === "/notificacoes") void refreshNotifications();
    return () => {
      controller.abort();
      window.clearInterval(notificationTimer);
      document.removeEventListener("visibilitychange", checkVisibleNotifications);
      window.removeEventListener("nooklie:android-resume", checkVisibleNotifications);
      window.removeEventListener("online", checkVisibleNotifications);
      window.removeEventListener("pageshow", refreshNotifications);
      document.removeEventListener("click", closeProfile);
      document.removeEventListener("keydown", escape);
      window.removeEventListener(
        "nooklie:notifications-changed",
        refreshNotifications,
      );
    };
  }, [pathname, setVideoAutoplay]);
  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      lastLoaded.current = 0;
      authenticated.current = false;
      lastNotificationSummary.current = null;
      setUser(null);
      setPlansPilot(false);
      setVideoAutoplay(true);
      setUnread(0);
      profileMenu.current?.removeAttribute("open");
      router.replace("/");
      router.refresh();
    } catch {
      setError(t("Não foi possível sair. Tente novamente."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="site-shell" data-workspace={workspaceRoutes.has(pathname) ? "" : undefined} data-visual-shell={pathname === '/feed' || pathname.startsWith('/chat') || (pathname.startsWith('/perfil/') || pathname.startsWith('/configuracoes/perfil')) ? 'neon' : undefined}>
        <div className="site-shell-inner">
          <div className="flex items-center gap-1 sm:gap-3">
            <button
              type="button"
              className="shell-icon"
              aria-label={t("Abrir menu de navegação")}
              onClick={() => {
                const dialog = drawer.current;
                if (!dialog) return;
                if (typeof dialog.showModal === 'function') dialog.showModal();
                else {
                  dialog.setAttribute('open', '');
                  dialog.querySelector('button')?.focus();
                }
              }}
            >
              <Menu size={22} />
            </button>
          </div>
          <Link prefetch={false}
            href={user ? "/inicio" : "/"}
            aria-label={t("Nooklie — início")}
            className="site-shell-brand"
          >
            <HolidayLogo className="h-[34px] w-12 nooklie-brand-mark" />
          </Link>
          <div className="flex items-center gap-2">
            <Link prefetch={false}
              href="/notificacoes"
              className="shell-icon relative"
              aria-label={
                unread ? `${t("Notificações não lidas")}: ${unread}` : t("Notificações")
              }
            >
              <Bell size={21} />
              {unread > 0 && (
                <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-ui-action px-1 text-[10px] font-bold text-ui-on-action">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            {user ? (
              <details ref={profileMenu} className="relative">
                <summary
                  aria-label={t("Abrir menu do perfil")}
                  className="shell-avatar cursor-pointer list-none"
                >
                  {user.avatar_url ? (
                    <img
                      src={contentMediaUrl(user.avatar_url)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    user.username[0]?.toUpperCase()
                  )}
                </summary>
                <div className="profile-popover">
                  <p className="mb-2 truncate px-3 py-2 text-xs text-ui-accent">
                    @{user.username}
                  </p>
                  {[
                    ["/perfil", "Perfil"],
                    ["/minhas-historias", "Minhas histórias"],
                    ["/configuracoes", "Configurações"],
                    ["/preferencias", "Fandoms favoritos"],
                  ].map(([href, label]) => (
                    <Link prefetch={false}
                      href={href}
                      key={href}
                      className="block rounded-xl px-3 py-3 text-sm hover:bg-white/10"
                    >
                      {t(label)}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={logout}
                    disabled={busy}
                    className="w-full rounded-xl px-3 py-3 text-left text-sm text-ui-accent hover:bg-white/10 disabled:opacity-50"
                  >
                    {busy ? t("Saindo…") : t("Sair")}
                  </button>
                  {error && (
                    <p role="alert" className="p-3 text-xs text-red-200">
                      {error}
                    </p>
                  )}
                </div>
              </details>
            ) : (
              <Link prefetch={false}
                href="/login"
                className="rounded-full bg-ui-action px-4 py-2.5 text-sm font-bold text-ui-on-action"
              >
                {t("Entrar")}
              </Link>
            )}
          </div>
        </div>
      </header>
      <Suspense fallback={null}><NotificationsBackLink /></Suspense>
      {!pathname.startsWith("/editar-historia/") && !pathname.endsWith("/novo-capitulo") && <nav aria-label={t("Navegação principal")} className="site-navigation">
        {links.filter(([href]) => !feedHidden || href !== "/feed").map(([href, label, Icon]) => (
          <Link
            key={href} prefetch={false} data-motion-prefetch
            href={href}
            aria-label={t(label)}
            aria-current={pathname === href || (href === "/chat" && pathname.startsWith("/chat/")) ? "page" : undefined}
          >
            <Icon size={22} aria-hidden="true" />
            <span className="site-nav-label" aria-hidden="true">{t(label)}</span>
          </Link>
        ))}
      </nav>}
      {pathname.startsWith('/capitulo/') && <button type="button" className="nook-nav-reveal" aria-label={t("Mostrar navegação principal")}
        onClick={() => document.dispatchEvent(new Event('nooklie:show-navigation'))}><Menu size={20} aria-hidden="true" /></button>}
      <dialog
        ref={drawer}
        aria-labelledby="site-menu-title"
        className="site-drawer"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeDrawer(drawer.current);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && typeof e.currentTarget.close !== 'function') closeDrawer(e.currentTarget);
        }}
      >
        <div className="drawer-heading">
          <HolidayLogo className="drawer-logo nooklie-brand-mark" />
          <h2 id="site-menu-title">{t("Menu")}</h2>
          <button type="button" aria-label={t("Fechar menu")} className="shell-icon"
            onClick={() => closeDrawer(drawer.current)}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <Link prefetch={false} href={user ? "/perfil" : "/login"} className="drawer-account"
          onClick={() => closeDrawer(drawer.current)}>
          <span className="drawer-photo">
            {user?.avatar_url
              ? <img src={contentMediaUrl(user.avatar_url)} alt="" />
              : <UserRound size={23} aria-hidden="true" />}
          </span>
          <span className="drawer-account-text">
            <strong>{user?.display_name || user?.username || t("Entrar na conta")}<AccountBadge account={user} /></strong>
            {user && <span>@{user.username}</span>}
          </span>
        </Link>
        <div className="px-4"><LanguagePicker /></div>
        <nav aria-label={t("Mais áreas")} className="drawer-links">
          <Link prefetch={false} href="/configuracoes" onClick={() => closeDrawer(drawer.current)}
            aria-current={pathname === "/configuracoes" ? "page" : undefined}>
            <Settings size={19} aria-hidden="true" /> {t("Configurações")}
          </Link>
          <Link prefetch={false} href="/respostas-salvas" onClick={() => closeDrawer(drawer.current)}
            aria-current={pathname === "/respostas-salvas" ? "page" : undefined}>
            <Bookmark size={19} aria-hidden="true" /> {t("Respostas salvas")}
          </Link>
          {user && plansPilot && <Link prefetch={false} href="/planos" onClick={() => closeDrawer(drawer.current)}
            aria-current={pathname === "/planos" ? "page" : undefined}>
            <Sparkles size={19} aria-hidden="true" /> {t("Planos do Nooklie")}
          </Link>}
          <DrawerGroup label={t("Escrita")} icon={NotebookPen} items={writingLinks} onNavigate={() => closeDrawer(drawer.current)} />
          <DrawerGroup label={t("Comunidade")} icon={Users} items={communityLinks} onNavigate={() => closeDrawer(drawer.current)} />
          <DrawerGroup label={t("Ferramentas Nooklie")} icon={Sparkles} items={nooklieLinks} onNavigate={() => closeDrawer(drawer.current)} />
          <DrawerGroup label={t("Ajuda")} icon={HeartHandshake} items={helpLinks} onNavigate={() => closeDrawer(drawer.current)} />
          {(teamWorkspace || staff || admin) && <DrawerGroup label={t("Equipe")} icon={ShieldCheck}
            items={[
              ...(teamWorkspace ? [["/equipe/central", "Central da Equipe", Briefcase] as const] : []),
              ...(staff ? [["/moderacao", "Central de moderação", ShieldCheck] as const] : []),
              ...(admin ? [["/admin", "Administração da equipe", ShieldCheck] as const] : []),
            ]} onNavigate={() => closeDrawer(drawer.current)} />}
        </nav>
        {user && <div className="drawer-links drawer-bottom">
          <button type="button" disabled={busy} onClick={logout}>
            <LogOut size={19} aria-hidden="true" /> {busy ? t("Saindo…") : t("Sair da conta")}
          </button>
          {error && <p role="alert">{error}</p>}
        </div>}
      </dialog>
    </>
  );
}
