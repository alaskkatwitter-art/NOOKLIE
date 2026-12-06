'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export default function BackScrollRestoration() {
  const pathname = usePathname();
  const renderedPath = useRef(pathname);

  useEffect(() => {
    renderedPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let frame = 0;
    let restoring = false;
    let lastWrite = 0;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';

    function savePosition(includeAnchor: boolean) {
      if (restoring || renderedPath.current !== window.location.pathname) return;
      const state = window.history.state ?? {};
      const isFeed = renderedPath.current === '/feed';
      const samePosition = state.nookScroll?.top === window.scrollY && state.nookScroll?.left === window.scrollX;
      if (samePosition && (!includeAnchor || !isFeed || state.nookScroll.anchor)) return;
      const feedRow = includeAnchor && isFeed
        ? document.elementFromPoint(window.innerWidth / 2, 120)?.closest<HTMLElement>('[data-feed-row]') : null;
      const anchor = feedRow ? { row: feedRow.dataset.feedRow, screenTop: feedRow.getBoundingClientRect().top } : undefined;
      window.history.replaceState({ ...state, nookScroll: { top: window.scrollY, left: window.scrollX, anchor } }, '');
      lastWrite = performance.now();
    }

    function remember() {
      savePosition(true);
    }

    function onScroll() {
      if (performance.now() - lastWrite > 350) savePosition(false);
    }

    function cancel() {
      cancelAnimationFrame(frame);
      restoring = false;
    }

    function restore(event: PopStateEvent) {
      cancel();
      const top = event.state?.__vinext_scrollY ?? event.state?.nookScroll?.top;
      const anchor = event.state?.nookScroll?.anchor;
      const left = event.state?.__vinext_scrollX ?? event.state?.nookScroll?.left ?? 0;
      if (typeof top !== 'number' || !Number.isFinite(top) || top < 0) return;
      restoring = true;
      const { href, pathname: destination } = window.location;
      const deadline = performance.now() + 8000;
      let readyFrames = 0;
      function waitForContent() {
        if (window.location.href !== href) return cancel();
        const root = document.scrollingElement;
        const item = destination === '/feed' && typeof anchor?.row === 'string'
          ? document.querySelector('[data-feed-row="' + CSS.escape(anchor.row) + '"]') : null;
        const ready = renderedPath.current === destination && root &&
          !document.querySelector('main[data-scroll-pending]') &&
          (item || root.scrollHeight - root.clientHeight >= top - 1);
        readyFrames = ready ? readyFrames + 1 : 0;
        if (readyFrames >= 2 || performance.now() >= deadline) {
          const anchoredTop = item && Number.isFinite(anchor.screenTop)
            ? window.scrollY + item.getBoundingClientRect().top - anchor.screenTop : top;
          window.scrollTo({ top: anchoredTop, left, behavior: 'instant' });
          return cancel();
        }
        frame = requestAnimationFrame(waitForContent);
      }
      frame = requestAnimationFrame(waitForContent);
    }

    window.addEventListener('popstate', restore);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', remember);
    window.addEventListener('pagehide', remember);
    window.addEventListener('click', remember, true);
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    window.addEventListener('pointerdown', cancel, { passive: true });
    return () => {
      cancel();
      window.history.scrollRestoration = previous;
      window.removeEventListener('popstate', restore);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', remember);
      window.removeEventListener('pagehide', remember);
      window.removeEventListener('click', remember, true);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('pointerdown', cancel);
    };
  }, []);

  return null;
}
