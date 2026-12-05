'use client';

import { useEffect, useState, type RefObject } from 'react';

export type ChapterHighlight = { id: string; start: number; quote: string };
type Passage = Omit<ChapterHighlight, 'id'>;

function passageRange(root: HTMLElement, { start, quote }: Passage) {
  if ((root.textContent ?? '').slice(start, start + quote.length) !== quote) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const end = start + quote.length;
  const range = document.createRange();
  let position = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    const next = position + length;
    if (start >= position && start < next) range.setStart(node, start - position);
    if (end > position && end <= next) {
      range.setEnd(node, end - position);
      return range;
    }
    position = next;
  }
  return null;
}

export default function ChapterHighlights({ chapterId, body, bodyRef, initial, onComment }: {
  chapterId: string;
  body: string;
  bodyRef: RefObject<HTMLElement | null>;
  initial: ChapterHighlight[] | null;
  onComment: (passage: Passage) => void;
}) {
  const [saved, setSaved] = useState<ChapterHighlight[] | null>(null);
  const highlights = saved ?? initial ?? [];
  const [selection, setSelection] = useState<Passage | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function trackSelection() {
      const root = bodyRef.current;
      const selected = window.getSelection();
      if (!root || !selected || selected.isCollapsed || !selected.rangeCount) {
        // Keep the last selected passage while focus moves into the toolbar.
        return;
      }
      const range = selected.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return;
      const before = document.createRange();
      before.selectNodeContents(root);
      before.setEnd(range.startContainer, range.startOffset);
      const text = range.toString();
      const quote = text.trim();
      if (!quote || quote.length > 1000) {
        setSelection(null);
        return;
      }
      setSelection({ start: before.toString().length + text.length - text.trimStart().length, quote });
      setError('');
    }
    const root = bodyRef.current;
    if (!root) return;
    let lastTap: { time: number; x: number; y: number } | undefined;

    function protectClipboard(event: Event) {
      const selected = window.getSelection();
      if (selected?.rangeCount && !selected.isCollapsed && selected.getRangeAt(0).intersectsNode(root!)) {
        event.preventDefault();
      }
    }

    function openPassage(target: EventTarget | null) {
      if (!(target instanceof HTMLElement) || target.closest('a, button, img')) return;
      const block = target.closest('p, li, blockquote, h1, h2, h3, pre');
      const passage = block && root!.contains(block) ? block : target;
      const before = document.createRange();
      before.selectNodeContents(root!);
      if (passage !== root) before.setEndBefore(passage);
      else before.collapse(true);
      const text = passage.textContent ?? '';
      const quote = text.trimStart().slice(0, 1000).trimEnd();
      if (!quote) return;
      window.getSelection()?.removeAllRanges();
      setError('');
      setSelection({ start: before.toString().length + text.length - text.trimStart().length, quote });
    }

    function doubleClick(event: MouseEvent) {
      event.preventDefault();
      openPassage(event.target);
    }

    function touchTap(event: PointerEvent) {
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      const next = { time: performance.now(), x: event.clientX, y: event.clientY };
      if (lastTap && next.time - lastTap.time < 350 && Math.hypot(next.x - lastTap.x, next.y - lastTap.y) < 32) {
        lastTap = undefined;
        openPassage(event.target);
      } else {
        lastTap = next;
      }
    }

    function suppressMenu(event: Event) {
      if (window.getSelection()?.toString().trim()) event.preventDefault();
    }

    root.addEventListener('dblclick', doubleClick);
    root.addEventListener('pointerup', touchTap);
    root.addEventListener('contextmenu', suppressMenu);
    document.addEventListener('copy', protectClipboard, true);
    document.addEventListener('cut', protectClipboard, true);
    document.addEventListener('dragstart', protectClipboard, true);
    document.addEventListener('selectionchange', trackSelection);
    return () => {
      root.removeEventListener('dblclick', doubleClick);
      root.removeEventListener('pointerup', touchTap);
      root.removeEventListener('contextmenu', suppressMenu);
      document.removeEventListener('copy', protectClipboard, true);
      document.removeEventListener('cut', protectClipboard, true);
      document.removeEventListener('dragstart', protectClipboard, true);
      document.removeEventListener('selectionchange', trackSelection);
    };
  }, [body, bodyRef]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root || typeof Highlight === 'undefined' || !CSS.highlights) return;
    const ranges = highlights.map(passage => passageRange(root, passage)).filter(range => range !== null);
    CSS.highlights.set('nooklie-passage', new Highlight(...ranges));
    return () => { CSS.highlights.delete('nooklie-passage'); };
  }, [body, bodyRef, highlights]);

  async function change(action: 'highlight' | 'remove-highlight', passage: Passage | ChapterHighlight) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/chapters/${chapterId}/reader-tools`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...passage }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Não foi possível atualizar o grifo.');
      if (action === 'highlight') {
        setSaved([...highlights, data.highlight]);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
      } else if ('id' in passage) {
        setSaved(highlights.filter(item => item.id !== passage.id));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function goTo(passage: Passage) {
    const range = bodyRef.current && passageRange(bodyRef.current, passage);
    const element = range?.startContainer.parentElement;
    if (element) element.scrollIntoView({ block: 'center' });
    else setError('Este trecho pode ter mudado em uma edição do capítulo.');
  }

  return <>
    <style>{'::highlight(nooklie-passage) { background-color: var(--ui-action); color: var(--ui-on-action); }'}</style>
    {highlights.length > 0 && <details className="my-4 rounded-xl border border-[var(--ui-border)] p-4">
      <summary className="cursor-pointer font-semibold">Meus grifos · {highlights.length}</summary>
      <ul className="mt-2 space-y-2">{highlights.map(passage => <li key={passage.id} className="flex items-center justify-between gap-2">
        <button type="button" className="min-h-11 text-left text-sm text-ui-accent underline" onClick={() => goTo(passage)}>“{passage.quote}”</button>
        <button type="button" disabled={busy} onClick={() => void change('remove-highlight', passage)} className="nook-choice shrink-0">Remover</button>
      </li>)}</ul>
    </details>}
    {selection && <aside aria-label="Ações do trecho selecionado"
      className="fixed bottom-[max(5rem,env(safe-area-inset-bottom))] left-1/2 z-[70] w-[min(92vw,36rem)] -translate-x-1/2 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3 text-[var(--ui-text)] shadow-xl">
      <p className="mb-2 line-clamp-2 text-sm">“{selection.quote}”</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="nook-primary" disabled={busy} onClick={() => void change('highlight', selection)}>Grifar</button>
        <button type="button" className="nook-choice" onClick={() => { onComment(selection); setSelection(null); }}>Comentar trecho</button>
        <button type="button" className="nook-choice" onClick={() => { setSelection(null); setError(''); }}>Fechar</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
    </aside>}
    {!selection && error && <p role="alert" className="mt-2 text-sm">{error}</p>}
  </>;
}
