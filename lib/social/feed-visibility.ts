'use client';

import { useSyncExternalStore } from 'react';

const key = 'nooklie:hide-feed';
const change = 'nooklie:feed-visibility';

function read() {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(change, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(change, callback);
  };
}

export function useFeedHidden() {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function setFeedHidden(hidden: boolean) {
  localStorage.setItem(key, hidden ? '1' : '0');
  window.dispatchEvent(new Event(change));
}
