'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { renaissanceNavigation } from '@/lib/motion/renaissance';
import { duration, easing, motionAllowed, motionPreference } from '@/lib/motion/system';

const mainTabs = new Set(['/', '/inicio', '/feed', '/explorar', '/biblioteca', '/escrever', '/notificacoes', '/chat']);
const prefetched = new Map<string, number>();

export default function NookMotion() {
  const path = usePathname();
  const router = useRouter();
  const previous = useRef(path);
  const backwards = useRef(false);
  const running = useRef<Animation | undefined>(undefined);
  const cover = useRef<{ destination: string; key: string; rect: DOMRect; expires: number }>(undefined);

  useEffect(() => {
    function sync() {
      const root = document.documentElement;
      root.toggleAttribute('data-nook-background', document.hidden);
      root.toggleAttribute('data-nook-quiet', !motionPreference().decorative);
      if (!motionAllowed()) running.current?.cancel();
    }

    function back() {
      backwards.current = location.pathname !== previous.current;
      running.current?.cancel();
    }

    function capture(event: MouseEvent) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      running.current?.cancel();
      cover.current = undefined;
      if (!motionAllowed() || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      const marker = link?.querySelector<HTMLElement>('[data-motion-cover]');
      const key = marker?.dataset.motionCover;
      if (link && marker && key && link.origin === location.origin && link.pathname.startsWith('/historia/')) {
        cover.current = { destination: link.pathname, key, rect: marker.getBoundingClientRect(), expires: performance.now() + 1800 };
      }
    }

    function prefetch(event: Event) {
      if (document.hidden || !(event.target instanceof Element)) return;
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      if (connection?.saveData || connection?.effectiveType?.endsWith('2g')) return;
      const link = event.target.closest<HTMLAnchorElement>('a[data-motion-prefetch][href]');
      if (!link || link.origin !== location.origin || link.pathname === location.pathname) return;
      const href = link.pathname + link.search;
      const now = Date.now();
      if (now - (prefetched.get(href) ?? 0) < 45_000) return;
      if (prefetched.size >= 8) prefetched.delete(prefetched.keys().next().value!);
      prefetched.set(href, now);
      router.prefetch(href);
    }

    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    sync();
    preference.addEventListener('change', sync);
    window.addEventListener('popstate', back);
    window.addEventListener('nooklie:motion-settings', sync);
    document.addEventListener('visibilitychange', sync);
    document.addEventListener('click', capture, true);
    document.addEventListener('pointerover', prefetch, { passive: true });
    document.addEventListener('focusin', prefetch);
    document.addEventListener('pointerdown', prefetch, { passive: true });
    return () => {
      preference.removeEventListener('change', sync);
      window.removeEventListener('popstate', back);
      window.removeEventListener('nooklie:motion-settings', sync);
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('click', capture, true);
      document.removeEventListener('pointerover', prefetch);
      document.removeEventListener('focusin', prefetch);
      document.removeEventListener('pointerdown', prefetch);
      running.current?.cancel();
    };
  }, [router]);

  useLayoutEffect(() => {
    if (previous.current === path) return;
    const tab = mainTabs.has(path) && mainTabs.has(previous.current);
    const sign = backwards.current ? -1 : 1;
    const source = cover.current;
    previous.current = path;
    backwards.current = false;
    cover.current = undefined;
    running.current?.cancel();
    if (!motionAllowed()) return;
    if (renaissanceNavigation && /^\/(?:capitulo|ler|nookdocs|editar-historia)(?:\/|$)|\/novo-capitulo$/.test(path)) return;
    const main = document.querySelector<HTMLElement>('main');
    if (!main?.animate) return;
    const matching = source && source.destination === path && source.expires >= performance.now()
      ? main.querySelector<HTMLElement>('[data-motion-cover="' + CSS.escape(source.key) + '"]') : null;
    if (matching && source) {
      const target = matching.getBoundingClientRect();
      if (target.width && target.height && source.rect.width && source.rect.height) {
        running.current = matching.animate([
          { transformOrigin: 'top left', transform: `translate(${source.rect.x - target.x}px, ${source.rect.y - target.y}px) scale(${source.rect.width / target.width}, ${source.rect.height / target.height})` },
          { transformOrigin: 'top left', transform: 'none' },
        ], { duration: duration.spring, easing: easing.enter });
        return;
      }
    }
    running.current = main.animate([
      { translate: tab ? '0 3px' : `${sign * (renaissanceNavigation ? 8 : 22)}px 0`, opacity: tab ? 0.91 : 0.92 },
      { translate: '0 0', opacity: 1 },
    ], { duration: tab ? duration.tab : duration.page, easing: easing.enter });
  }, [path]);

  return null;
}
