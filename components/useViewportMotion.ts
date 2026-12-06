'use client';

import { useEffect, useRef, useState } from 'react';
import { observeMotion, observeViewport } from './viewport-observer';

export function useViewportMotion<T extends HTMLElement>() {
  const element = useRef<T>(null);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = element.current;
    if (!target) return;

    let visible = false;
    let motion = false;
    const stopMotion = observeMotion(allowed => {
      motion = allowed;
      setVisible(visible && !document.hidden);
      setPlaying(visible && motion);
    });
    const stopViewport = observeViewport(target, '0px', intersects => {
      visible = intersects;
      setVisible(intersects && !document.hidden);
      setPlaying(visible && motion);
    });
    return () => {
      stopViewport();
      stopMotion();
    };
  }, []);

  return { element, playing, visible };
}
