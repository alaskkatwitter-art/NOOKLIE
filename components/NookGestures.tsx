'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { duration, easing, motionAllowed } from '@/lib/motion/system';

type Drag = {
  target: HTMLElement;
  mode: 'open-drawer' | 'close-drawer' | 'sheet' | 'profile' | 'stories' | 'reveal';
  id: number;
  x: number;
  y: number;
  at: number;
  offset: number;
  defaultEntered?: boolean;
};

const editing = 'input, textarea, select, [contenteditable], video, .chapter-content, .nookdocs-writing';
const nonSwipeControl = 'button, a, summary, [role="slider"]';

export default function NookGestures() {
  const path = usePathname();

  useEffect(() => {
    const reader = path.startsWith('/capitulo/') || path.startsWith('/ler/');
    document.body.toggleAttribute('data-nook-reader', reader);
    document.body.removeAttribute('data-nook-nav-visible');
    let drag: Drag | undefined;
    let settle: Animation | undefined;
    let raf = 0;
    let navTimer = 0;
    let navStartY = 0;
    let suppressClick = false;
    const mobile = matchMedia('(max-width: 700px)');

    function hideNavigation() {
      document.body.removeAttribute('data-nook-nav-visible');
    }

    function revealNavigation() {
      document.body.setAttribute('data-nook-nav-visible', '');
      navStartY = window.scrollY;
      window.clearTimeout(navTimer);
      navTimer = window.setTimeout(hideNavigation, 4500);
    }

    function down(event: PointerEvent) {
      suppressClick = false;
      if (!event.isPrimary || event.pointerType !== 'touch' || !mobile.matches || !(event.target instanceof Element)) return;
      if (event.target.closest(editing) || window.getSelection()?.type === 'Range') return;
      settle?.cancel();
      const { clientX: x, clientY: y, pointerId: id } = event;
      const init = { x, y, id, at: performance.now(), offset: 0 };
      const sheet = event.target.closest<HTMLElement>('.nook-sheet-handle')?.closest<HTMLElement>('dialog[open]');
      const activeDrawer = event.target.closest<HTMLElement>('.site-drawer[open]');
      const track = event.target.closest<HTMLElement>('[data-motion-gesture]');
      const reveal = event.target.closest<HTMLElement>('.nook-nav-reveal');
      const drawer = document.querySelector<HTMLDialogElement>('.site-drawer');
      if (sheet) drag = { ...init, target: sheet, mode: 'sheet' };
      else if (activeDrawer && x >= 23 && x <= activeDrawer.offsetWidth - 15) drag = { ...init, target: activeDrawer, mode: 'close-drawer' };
      else if (track && (!event.target.closest(nonSwipeControl) || event.target.closest('[data-story-step]'))) {
        drag = { ...init, target: track, mode: track.dataset.motionGesture === 'profile' ? 'profile' : 'stories' };
      } else if (reader && reveal) {
        drag = { ...init, target: reveal, mode: 'reveal' };
      } else if (drawer && !drawer.open && !document.querySelector('dialog[open]') && x >= 24 && x <= 59 &&
          (!event.target.closest(nonSwipeControl) || event.target.closest('[aria-label="Abrir menu de navegação"]'))) {
        drag = { ...init, target: drawer, mode: 'open-drawer' };
      }
    }

    function move(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      const vertical = drag.mode === 'sheet' || drag.mode === 'reveal';
      const delta = vertical ? dy : dx;
      const cross = vertical ? dx : dy;
      if (!drag.offset && Math.abs(cross) > 14 && Math.abs(cross) > Math.abs(delta)) {
        end(event, true);
        return;
      }
      if (Math.abs(delta) < 9 && !drag.offset) return;
      const current = drag;
      const limited = Math.min(Math.abs(delta), current.target.offsetWidth || innerWidth);
      current.offset = Math.sign(delta) * limited;
      if (current.mode === 'reveal' || !motionAllowed()) return;
      if (current.mode === 'open-drawer' && dx > 0 && !current.defaultEntered) {
        current.target.setAttribute('data-nook-dragging', '');
        (current.target as HTMLDialogElement).showModal();
        current.defaultEntered = true;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => render(current));
    }

    function translation(current: Drag) {
      const { mode, target, offset } = current;
      if (mode === 'open-drawer') return `${Math.min(0, Math.max(0, offset) - target.offsetWidth)}px 0`;
      if (mode === 'close-drawer') return `${Math.min(0, offset)}px 0`;
      if (mode === 'sheet') return `0 ${Math.max(0, offset)}px`;
      return `${Math.max(-70, Math.min(70, offset * .4))}px 0`;
    }

    function render(current: Drag) {
      if (current.mode === 'open-drawer' && !current.defaultEntered) return;
      current.target.setAttribute('data-nook-dragging', '');
      current.target.style.translate = translation(current);
    }

    function dismiss(dialog: HTMLDialogElement) {
      if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    }

    function end(event: PointerEvent, cancelled = false) {
      if (!drag || event.pointerId !== drag.id) return;
      const current = drag;
      drag = undefined;
      cancelAnimationFrame(raf);
      const { target, offset, mode } = current;
      const elapsed = Math.max(1, performance.now() - current.at);
      const commit = !cancelled && (Math.abs(offset) >= 65 || (Math.abs(offset) >= 30 && Math.abs(offset) / elapsed >= .45));
      if (commit) suppressClick = true;
      target.removeAttribute('data-nook-dragging');
      target.style.removeProperty('translate');
      if (mode === 'reveal') {
        if (commit && offset < 0) revealNavigation();
        return;
      }
      if (mode === 'profile' || mode === 'stories') {
        if (commit) target.dispatchEvent(new CustomEvent('nooklie:swipe', { detail: offset < 0 ? 'next' : 'previous' }));
      }
      const dialog = target instanceof HTMLDialogElement ? target : undefined;
      if (mode === 'open-drawer') {
        if (!current.defaultEntered && commit && offset > 0) dialog?.showModal();
        else if (!current.defaultEntered) return;
      }
      const close = (mode === 'sheet' && commit && offset > 0) ||
        (mode === 'close-drawer' && commit && offset < 0) ||
        (mode === 'open-drawer' && (!commit || offset <= 0));
      if (offset && motionAllowed() && target.animate) {
        const destination = close ? mode === 'sheet' ? '0 100%' : '-100% 0' : '0 0';
        settle = target.animate([{ translate: translation(current) }, { translate: destination }],
          { duration: close ? duration.tab : duration.panel, easing: close ? easing.exit : easing.enter });
        if (close && dialog) settle.onfinish = () => dismiss(dialog);
      } else if (close && dialog) {
        dismiss(dialog);
      }
    }

    function click(event: MouseEvent) {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }

    function cancel(event: PointerEvent) { end(event, true); }
    function up(event: PointerEvent) { end(event); }
    function scroll() {
      if (reader && Math.abs(window.scrollY - navStartY) > 45 && document.body.hasAttribute('data-nook-nav-visible')) hideNavigation();
    }

    document.addEventListener('click', click, true);
    document.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerup', up, { passive: true });
    document.addEventListener('pointercancel', cancel, { passive: true });
    window.addEventListener('scroll', scroll, { passive: true });
    document.addEventListener('nooklie:show-navigation', revealNavigation);
    return () => {
      cancelAnimationFrame(raf);
      settle?.cancel();
      if (drag) {
        drag.target.style.removeProperty('translate');
        drag.target.removeAttribute('data-nook-dragging');
      }
      window.clearTimeout(navTimer);
      document.removeEventListener('click', click, true);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', cancel);
      window.removeEventListener('scroll', scroll);
      document.removeEventListener('nooklie:show-navigation', revealNavigation);
    };
  }, [path]);
  return null;
}
