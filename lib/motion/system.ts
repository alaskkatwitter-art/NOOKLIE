export const duration = { press: 150, tab: 175, panel: 230, page: 260, spring: 310, reward: 350 };
export const easing = {
  drawer: 'cubic-bezier(.22,.61,.36,1)',
  enter: 'cubic-bezier(.2,.8,.2,1)',
  exit: 'cubic-bezier(.4,0,.65,.45)',
  spring: 'cubic-bezier(.2,1.45,.35,1)',
};

export const motionSettings = 'nooklie:motion-settings';

export function motionPreference() {
  try {
    const value = JSON.parse(localStorage.getItem(motionSettings) || '{}');
    return { decorative: value.decorative !== false, haptics: value.haptics === true };
  } catch {
    return { decorative: true, haptics: false };
  }
}

export function motionAllowed() {
  return !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function feedback(kind: 'action' | 'reward' = 'action') {
  if (document.hidden || !motionPreference().haptics) return;
  const bridge = (window as Window & { nooklieMotion?: { postMessage: (value: string) => void } }).nooklieMotion;
  bridge?.postMessage(kind === 'reward' ? 'confirm' : 'tap');
}
