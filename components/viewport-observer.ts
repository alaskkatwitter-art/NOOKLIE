'use client';

import { motionPreference } from '@/lib/motion/system';

type Listener = (visible: boolean) => void;

const pools = new Map<string, { observer: IntersectionObserver; targets: Map<Element, Listener> }>();

export function observeViewport(element: Element, margin: string, listener: Listener): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    listener(true);
    return () => {};
  }

  let pool = pools.get(margin);
  if (!pool) {
    const targets = new Map<Element, Listener>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) targets.get(entry.target)?.(entry.isIntersecting);
    }, { rootMargin: margin });
    pool = { observer, targets };
    pools.set(margin, pool);
  }
  const { observer, targets } = pool;
  targets.set(element, listener);
  observer.observe(element);
  return () => {
    observer.unobserve(element);
    targets.delete(element);
    if (!targets.size) {
      observer.disconnect();
      pools.delete(margin);
    }
  };
}

const activityListeners = new Set<Listener>();
function updateActivity() {
  const visible = !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && motionPreference().decorative;
  document.documentElement.toggleAttribute('data-nook-background', document.hidden);
  for (const listener of activityListeners) listener(visible);
}

export function observeMotion(listener: Listener): () => void {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  if (!activityListeners.size) {
    document.addEventListener('visibilitychange', updateActivity);
    window.addEventListener('nooklie:motion-settings', updateActivity);
    preference.addEventListener('change', updateActivity);
  }
  activityListeners.add(listener);
  listener(!document.hidden && !preference.matches && motionPreference().decorative);
  return () => {
    activityListeners.delete(listener);
    if (!activityListeners.size) {
      document.removeEventListener('visibilitychange', updateActivity);
      window.removeEventListener('nooklie:motion-settings', updateActivity);
      preference.removeEventListener('change', updateActivity);
    }
  };
}
