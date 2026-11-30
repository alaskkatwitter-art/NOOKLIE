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
    const cancel = () => cancelAnimationFrame(frame);

    function restore(event: PopStateEvent) {
      cancel();
      // Vinext saves the position per history entry. Data fetched on the client
      // can take longer to arrive than the router's initial scroll restore.
      const top = event.state?.__vinext_scrollY;
      if (typeof top !== 'number' || !Number.isFinite(top) || top <= 0) return;

      const { href, pathname: destination } = window.location;
      const deadline = performance.now() + 6000;
      let readyFrames = 0;
      function waitForContent() {
        if (window.location.href !== href || performance.now() >= deadline) return;
        const root = document.scrollingElement;
        if (renderedPath.current === destination && root &&
            !document.querySelector('main[data-scroll-pending]') &&
            root.scrollHeight - root.clientHeight >= top - 1) {
          if (++readyFrames >= 2) {
            window.scrollTo({ top, left: event.state.__vinext_scrollX || 0, behavior: 'instant' });
            return;
          }
        } else {
          readyFrames = 0;
        }
        frame = requestAnimationFrame(waitForContent);
      }
      frame = requestAnimationFrame(waitForContent);
    }

    window.addEventListener('popstate', restore);
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    window.addEventListener('pointerdown', cancel, { passive: true });
    window.addEventListener('keydown', cancel);
    return () => {
      cancel();
      window.removeEventListener('popstate', restore);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancel);
    };
  }, []);

  return null;
}
