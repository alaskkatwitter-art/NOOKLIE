'use client';

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { observeViewport } from './viewport-observer';

export default function ViewportRow({ children, estimate, initiallyMounted, rowKey }: {
  children: ReactNode;
  estimate: number;
  rowKey: string;
  initiallyMounted: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const [near, setNear] = useState(initiallyMounted);
  const [focused, setFocused] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const mounted = near || focused || interacted;

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    return observeViewport(element, '900px 0px', setNear);
  }, []);

  useLayoutEffect(() => {
    if (!mounted || !row.current) return;
    const element = row.current;
    height.current = element.offsetHeight;
    const observer = new ResizeObserver(entries => {
      const measured = entries[0]?.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight;
      if (measured > 0) height.current = measured;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [mounted]);

  return <div ref={row} className="feed-viewport-row" data-mounted={mounted} data-feed-row={rowKey}
    role="listitem" style={mounted ? undefined : { minHeight: height.current || estimate }}
    tabIndex={mounted && !focused ? undefined : 0}
    aria-label={mounted ? undefined : 'Publicação'}
    onFocus={() => setFocused(true)}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}
    onClickCapture={event => {
      // Keep expanded threads, menus and reply drafts alive after someone interacts.
      if (event.target instanceof Element && event.target.closest('button, summary, input, textarea, video')) {
        setInteracted(true);
      }
    }}>
    {mounted ? children : null}
  </div>;
}
