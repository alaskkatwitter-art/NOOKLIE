"use client";

import { BottomNavigation, BottomNavigationItem } from '@animate-ui/react/primitives/bottom-navigation';
import { renaissanceNavigation } from '@/lib/motion/renaissance';
import { SetVideoAutoplay } from '@/components/VideoAutoplayPreference';
import { useFeedHidden } from '@/lib/social/feed-visibility';
import { restoreDocumentUiTheme } from '@/lib/appearance/ui-themes';
import UiThemeControl from '@/components/UiThemeControl';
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
  NotebookPen,
  Newspaper,
  X,
  UserRound,
  Settings,
  Library,
  CalendarDays,
  HeartHandshake,
  Heart,
  ShieldCheck,
  Sparkles,
  FlaskConical,
  Briefcase,
  Users,
  LogOut,
  Search,
  Bookmark,
  ChevronDown,
  ArrowUpRight,
  Smartphone,
} from "lucide-react";

import { notificationReturnParam, notificationsPath } from '@/lib/notifications/presentation';

function NotificationsBackLink() {
  const search = useSearchParams();
  const pathname = usePathname();
  if (pathname === notificationsPath || search.get(notificationReturnParam) !== 'notificacoes') return null;
  return <Link prefetch={false} href={notificationsPath} aria-label="Voltar às notificações" className="inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-ui-accent hover:underline">
    <ArrowLeft size={16} aria-hidden="true" />{!renaissanceNavigation && ' Voltar às notificações'}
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
  ["/biblioteca", "Biblioteca", BookOpen],
  ["/escrever", "Escrever", NotebookPen],
] as const;
const drawerLinks = [
  ["/baixar", "Baixar o app para Android", Smartphone],
  ["/calendario", "Calendário e eventos", CalendarDays],
  ["/chat", "Mensagens", MessageCircle],
  ["/minhas-historias", "Minhas histórias e planejamento", NotebookPen],
  ["/conexoes", "Conexões e convites", Users],
  ["/nookdocs", "NookDocs", NotebookPen],
  ["/nookroom", "NookRoom", House],
  ["/entre-nooks", "Entre Nooks", HeartHandshake],
  ["/labs", "Nooklie Labs", FlaskConical],
  ["/nookview", "Nookview", Sparkles],
  ["/designers-e-servicos", "Designers e serviços", Briefcase],
  ["/noticias", "Jornal Nooklie", Newspaper],
  ["/fandoms", "Universos e favoritos", Sparkles],
  ["/equipe", "Equipe e oportunidades", Users],
] as const;

const feedLinks = [
  ["/feed", "Publicações", MessageCircle],
  ["/feed?buscar=1", "Buscar no feed", Search],
  ["/respostas-salvas", "Respostas salvas", Bookmark],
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
              <ItemIcon size={16} aria-hidden="true" />{text}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function SiteNavigation() {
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
    document.addEventListener('visibilitychange', onResume);
    return () => {
      documentTheme.disconnect();
      window.removeEventListener('pageshow', restoreDocumentUiTheme);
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastLoaded = useRef(0);
  useEffect(() => {
    profileMenu.current?.removeAttribute("open");
    closeDrawer(drawer.current);
    const controller = new AbortController();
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
        setUser(response.ok && data.authenticated ? data.user : null);
        setVideoAutoplay(response.ok && data.authenticated ? data.user?.video_autoplay !== false : true);
        if (response.ok && data.authenticated) {
          const [access, notifications] = await Promise.all([
            fetch("/api/admin/access", {
              cache: "no-store",
              signal: controller.signal,
            }),
            fetch("/api/notifications?summary=1", {
              cache: "no-store",
              signal: controller.signal,
            }),
          ]);
          const permissions = access.ok ? await access.json() : null;
          if (!controller.signal.aborted) {
            setStaff(Boolean(permissions?.moderation_allowed));
            setTeamWorkspace(Boolean(permissions?.workspace_allowed));
            setAdmin(Boolean(permissions?.allowed));
          }
          const result = notifications.ok ? await notifications.json() : null;
          if (!controller.signal.aborted) setUnread(result?.unread_count || 0);
          lastLoaded.current = Date.now();
        } else {
          if (!authTransition && response.status === 401) lastLoaded.current = Date.now();
          setUnread(0);
          setStaff(false);
          setTeamWorkspace(false);
          setAdmin(false);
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
      try {
        const response = await fetch("/api/notifications?summary=1", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted && data)
          setUnread(data.unread_count || 0);
      } catch {
        /* A later navigation retries the badge update. */
      }
    }
    window.addEventListener(
      "nooklie:notifications-changed",
      refreshNotifications,
    );
    document.addEventListener("click", closeProfile);
    document.addEventListener("keydown", escape);
    window.addEventListener("pageshow", refreshNotifications);
    void load();
    if (pathname === "/notificacoes") void refreshNotifications();
    return () => {
      controller.abort();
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
      setUser(null);
      setVideoAutoplay(true);
      setUnread(0);
      profileMenu.current?.removeAttribute("open");
      router.replace("/");
      router.refresh();
    } catch {
      setError("Não foi possível sair. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  const showNavigation = !pathname.startsWith('/editar-historia/') && !pathname.endsWith('/novo-capitulo');
  const navigationLinks = links.filter(([href]) => !feedHidden || href !== '/feed');
  const Navigation = renaissanceNavigation ? BottomNavigation : 'nav';
  return (
    <>
      <header className="site-shell" data-visual-shell={pathname === '/feed' || pathname.startsWith('/chat') || (pathname.startsWith('/perfil/') || pathname.startsWith('/configuracoes/perfil')) ? 'neon' : undefined}>
        <div className="site-shell-inner">
          <div className="flex items-center gap-1 sm:gap-3">
            <button
              type="button"
              className="shell-icon"
              aria-label="Abrir menu de navegação"
              aria-haspopup="dialog"
              aria-controls="site-menu"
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
            aria-label="Nooklie — início"
            className="site-shell-brand"
          >
            <HolidayLogo className="h-[34px] w-12 nooklie-brand-mark" />
            {pathname !== "/feed" && <span className="hidden font-black tracking-[.18em] font-nooklie-logo sm:block">
              NOOKLIE
            </span>}
          </Link>
          <div className="flex items-center gap-2">
            <Link prefetch={false}
              href="/notificacoes"
              className="shell-icon relative"
              aria-label={
                unread ? `Notificações: ${unread} não lidas` : "Notificações"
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
                  aria-label="Abrir menu do perfil"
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
                      {label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={logout}
                    disabled={busy}
                    className="w-full rounded-xl px-3 py-3 text-left text-sm text-ui-accent hover:bg-white/10 disabled:opacity-50"
                  >
                    {busy ? "Saindo…" : "Sair"}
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
                Entrar
              </Link>
            )}
          </div>
        </div>
      </header>
      <Suspense fallback={null}><NotificationsBackLink /></Suspense>
      {showNavigation && (
        <Navigation
          id="site-primary-navigation"
          aria-label="Navegação principal"
          className="site-navigation"
          {...(renaissanceNavigation ? { value: pathname } : {})}
        >
          {navigationLinks.map(([href, label, Icon]) => {
            const link = (
              <Link prefetch={false} data-motion-prefetch href={href} key={href}
                aria-current={pathname === href ? 'page' : undefined}>
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
            return renaissanceNavigation
              ? <BottomNavigationItem key={href} asChild value={href} tapScale={0.96}>{link}</BottomNavigationItem>
              : link;
          })}
        </Navigation>
      )}
      {(pathname.startsWith('/capitulo/') || (renaissanceNavigation && pathname.startsWith('/ler/'))) && <button type="button" className="nook-nav-reveal" aria-label="Mostrar navegação principal" aria-controls="site-primary-navigation"
        onClick={(event) => {
          document.dispatchEvent(new Event('nooklie:show-navigation'));
          if (renaissanceNavigation && event.detail === 0) {
            document.querySelector<HTMLElement>('#site-primary-navigation a')?.focus({ preventScroll: true });
          }
        }}><Menu size={20} aria-hidden="true" /></button>}
      <dialog
        id="site-menu"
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
        <div className="drawer-cover">
          <span className="drawer-wordmark font-nooklie-logo">NOOKLIE</span>
          <button
            type="button"
            aria-label="Fechar menu"
            className="shell-icon"
            onClick={() => closeDrawer(drawer.current)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="drawer-identity">
          <Link prefetch={false} href={user ? "/perfil" : "/login"} className="drawer-photo">
            {user?.avatar_url ? (
              <img src={contentMediaUrl(user.avatar_url)} alt="" />
            ) : (
              <UserRound size={27} />
            )}
          </Link>
          <h2 id="site-menu-title">
            {user?.display_name ||
              user?.username ||
              "Seu cantinho de histórias"}<AccountBadge account={user} />
          </h2>
          <p>
            {user ? "@" + user.username : "Entre para encontrar seu universo."}
          </p>
          <span className="drawer-tag">
            <BookOpen size={13} />
            {user?.bio?.slice(0, 100) || "Uma história de cada vez"}
          </span>
        </div>
        <nav aria-label="Mais áreas" className="drawer-links">
          <DrawerGroup label={feedHidden ? "Itens salvos" : "Feed e itens salvos"} icon={MessageCircle} items={feedHidden ? feedLinks.filter(([href]) => !href.startsWith("/feed")) : feedLinks} onNavigate={() => closeDrawer(drawer.current)} />
          {drawerLinks.map(([href, label, Icon]) => (
            <Link prefetch={false}
              href={href}
              key={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              <span>
                <Icon size={20} />
              </span>
              {label}
              <ArrowUpRight size={14} className="drawer-link-arrow" aria-hidden="true" />
            </Link>
          ))}
          {teamWorkspace && (
            <Link prefetch={false} href="/equipe/central" aria-current={pathname === "/equipe/central" ? "page" : undefined}>
              <span><Briefcase size={20} /></span>
              Central da Equipe
            </Link>
          )}
          {staff && (
            <Link prefetch={false} href="/moderacao">
              <span>
                <ShieldCheck size={20} />
              </span>
              Central de moderação
            </Link>
          )}
        </nav>
        <UiThemeControl/>
        <nav
          aria-label="Sua conta e ajuda"
          className="drawer-links drawer-bottom"
        >
          <Link prefetch={false} href="/perfil">
            <span>
              <UserRound size={20} />
            </span>
            Meu perfil
          </Link>
          <Link prefetch={false} href="/configuracoes">
            <span>
              <Settings size={20} />
            </span>
            Configurações
          </Link>
          <DrawerGroup label="Ajuda e comunidade" icon={HeartHandshake} items={helpLinks} onNavigate={() => closeDrawer(drawer.current)} />
          {admin && (
            <Link prefetch={false} href="/admin">
              <span>
                <ShieldCheck size={20} />
              </span>
              Administração da equipe
            </Link>
          )}
          {user && (
            <button type="button" disabled={busy} onClick={logout}>
              <span>
                <LogOut size={20} />
              </span>
              {busy ? "Saindo…" : "Sair da conta"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </nav>
      </dialog>
    </>
  );
}
