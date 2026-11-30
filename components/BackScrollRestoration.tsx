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

    function remember() {
      if (restoring || renderedPath.current !== window.location.pathname) return;
      const state = window.history.state ?? {};
      if (state.nookScroll?.top === window.scrollY && state.nookScroll?.left === window.scrollX) return;
      window.history.replaceState({ ...state, nookScroll: { top: window.scrollY, left: window.scrollX } }, '');
      lastWrite = performance.now();
    }

    function onScroll() {
      if (performance.now() - lastWrite > 150) remember();
    }

    function cancel() {
      cancelAnimationFrame(frame);
      restoring = false;
    }

    function restore(event: PopStateEvent) {
      cancel();
      const top = event.state?.__vinext_scrollY ?? event.state?.nookScroll?.top;
      const left = event.state?.__vinext_scrollX ?? event.state?.nookScroll?.left ?? 0;
      if (typeof top !== 'number' || !Number.isFinite(top) || top < 0) return;
      restoring = true;
      const { href, pathname: destination } = window.location;
      const deadline = performance.now() + 8000;
      let readyFrames = 0;
      function waitForContent() {
        if (window.location.href !== href) return cancel();
        const root = document.scrollingElement;
        const ready = renderedPath.current === destination && root &&
          !document.querySelector('main[data-scroll-pending]') &&
          root.scrollHeight - root.clientHeight >= top - 1;
        readyFrames = ready ? readyFrames + 1 : 0;
        if (readyFrames >= 2 || performance.now() >= deadline) {
          window.scrollTo({ top, left, behavior: 'instant' });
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
