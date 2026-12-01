'use client';

import { useEffect, useRef, useState } from 'react';

export function useNearViewport<T extends Element>(rootMargin: string) {
  const element = useRef<T>(null);
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const target = element.current;
    if (!target) return;

    function activate() {
      setNearViewport(true);
    }

    if (typeof IntersectionObserver === 'undefined') {
      activate();
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        activate();
        observer.disconnect();
      }
    }, { rootMargin });
    observer.observe(target);
    return () => observer.disconnect();
  }, [rootMargin]);

  return { element, nearViewport };
}
