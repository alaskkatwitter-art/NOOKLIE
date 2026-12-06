'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { observeViewport } from './viewport-observer';

const rowMeasurements = new Map<Element, (height: number) => void>();
let rowObserver: ResizeObserver | undefined;

function observeRowHeight(element: HTMLElement, onHeight: (height: number) => void) {
  rowObserver ??= new ResizeObserver(entries => {
    for (const entry of entries) {
      const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      if (height > 0) rowMeasurements.get(entry.target)?.(height);
    }
  });
  rowMeasurements.set(element, onHeight);
  rowObserver.observe(element, { box: 'border-box' });
  return () => {
    rowObserver?.unobserve(element);
    rowMeasurements.delete(element);
  };
}

export default function ViewportRow({ children, estimate, initiallyMounted, rowKey }: {
  children: ReactNode;
  estimate: number;
  rowKey: string;
  initiallyMounted: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(initiallyMounted);
  const [focused, setFocused] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const mounted = near || focused || interacted;

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    return observeViewport(element, '900px 0px', setNear);
  }, []);

  useEffect(() => {
    const element = row.current;
    if (!mounted || !element || typeof ResizeObserver === 'undefined') return;
    return observeRowHeight(element, measured => {
      element.style.setProperty('--nook-row-height', `${measured}px`);
    });
  }, [mounted]);

  return <div ref={row} className="feed-viewport-row" data-mounted={mounted} data-feed-row={rowKey}
    role="listitem" style={mounted ? undefined : { minHeight: `var(--nook-row-height, ${estimate}px)` }}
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
