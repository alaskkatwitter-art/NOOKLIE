'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

export type TextReplacement = { from: string; to: string };

const preferenceKey = 'nooklie:chapter-symbol-replacements';
const editableBlocks = 'p,div,li,blockquote,h1,h2,h3,h4,h5,h6,td,th,pre';

export function replaceTypedSymbol(editor: HTMLElement, input: InputEvent, rules: TextReplacement[]) {
  if (input.isComposing || input.inputType !== 'insertText' || !input.data || !rules.length) return;
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!selection?.isCollapsed || !(node instanceof Text) || !editor.contains(node)) return;
  const end = selection.anchorOffset;
  const before = node.data.slice(0, end);
  const rule = rules.find(({ from, to }) => from && to && from !== to && before.endsWith(from));
  if (!rule) return;
  const start = end - rule.from.length;
  node.replaceData(start, rule.from.length, rule.to);
  selection.collapse(node, start + rule.to.length);
}

function findOccurrences(editor: HTMLElement, query: string): Range[] {
  if (!query) return [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const ranges: Range[] = [];
  let parts: { node: Text; start: number }[] = [];
  let text = '';
  let block: Element | null = null;

  function collect() {
    let offset = text.indexOf(query);
    let part = 0;
    while (offset >= 0) {
      const end = offset + query.length;
      while (part + 1 < parts.length && parts[part + 1].start <= offset) part++;
      const startPart = parts[part];
      while (part + 1 < parts.length && parts[part + 1].start < end) part++;
      const endPart = parts[part];
      const range = document.createRange();
      range.setStart(startPart.node, offset - startPart.start);
      range.setEnd(endPart.node, end - endPart.start);
      ranges.push(range);
      offset = text.indexOf(query, end);
    }
    text = '';
    parts = [];
  }

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element && node.matches('br,hr,img,video')) collect();
    if (!(node instanceof Text) || !node.data) continue;
    const container = node.parentElement?.closest(editableBlocks) ?? editor;
    if (block !== container) collect();
    block = container;
    parts.push({ node, start: text.length });
    text += node.data;
  }
  collect();
  return ranges;
}

export default function ChapterTextTools({ editor, onChange, onRulesChange }: {
  editor: RefObject<HTMLDivElement | null>;
  onChange: () => void;
  onRulesChange: (rules: TextReplacement[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [rules, setRules] = useState<TextReplacement[]>([]);
  const [notice, setNotice] = useState('');
  const activeMatch = useRef(-1);

  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(preferenceKey) ?? '[]');
      if (Array.isArray(data)) {
        const saved = data.slice(0, 8).filter((rule): rule is TextReplacement =>
          typeof rule?.from === 'string' && typeof rule?.to === 'string' &&
          rule.from.length <= 12 && rule.to.length <= 24);
        setRules(saved);
        onRulesChange(saved.filter(rule => rule.from && rule.to).sort((a, b) => b.from.length - a.from.length));
      }
    } catch {
      // The editor remains usable when browser storage is unavailable.
    }
  }, [onRulesChange]);

  function match(mode: 'next' | 'one' | 'all') {
    if (!editor.current || !query) return;
    const ranges = findOccurrences(editor.current, query);
    if (!ranges.length) {
      setNotice('Nenhuma ocorrência.');
      activeMatch.current = -1;
      return;
    }
    if (mode === 'next') {
      activeMatch.current = (activeMatch.current + 1) % ranges.length;
      const range = ranges[activeMatch.current];
      const selection = window.getSelection();
      editor.current.focus({ preventScroll: true });
      selection?.removeAllRanges();
      selection?.addRange(range);
      range.startContainer.parentElement?.scrollIntoView({ block: 'nearest' });
      setNotice('Ocorrência ' + (activeMatch.current + 1) + ' de ' + ranges.length + '.');
      return;
    }
    const targets = mode === 'all' ? ranges.reverse() : [ranges[Math.max(0, activeMatch.current) % ranges.length]];
    for (const range of targets) {
      range.deleteContents();
      if (replacement) range.insertNode(document.createTextNode(replacement));
    }
    if (mode === 'all') activeMatch.current = -1;
    else activeMatch.current = Math.max(-1, Math.min(activeMatch.current - 1, ranges.length - 2));
    onChange();
    setNotice(targets.length === 1 ? 'Uma ocorrência substituída.' : targets.length + ' ocorrências substituídas.');
  }

  return <details className="mx-5 my-2 rounded-xl border border-white/15 p-3">
    <summary className="cursor-pointer text-sm font-semibold text-ui-accent">Localizar, substituir e atalhos de símbolos</summary>
    <div className="mt-3 grid gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Localizar (diferencia maiúsculas)
          <input className="nook-input" value={query} maxLength={300} onChange={event => {
            setQuery(event.target.value);
            activeMatch.current = -1;
            setNotice('');
          }} />
        </label>
        <label className="grid gap-1 text-sm">Substituir por
          <input className="nook-input" value={replacement} maxLength={300} onChange={event => setReplacement(event.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="nook-choice" disabled={!query} onClick={() => match('next')}>Localizar próxima</button>
        <button type="button" className="nook-choice" disabled={!query} onClick={() => match('one')}>Substituir uma</button>
        <button type="button" className="nook-choice" disabled={!query} onClick={() => match('all')}>Substituir todas</button>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">Substituição automática ao digitar</legend>
        <p className="text-xs text-white/65">Configure os seus atalhos neste dispositivo. Por exemplo, digitar -- pode inserir um travessão.</p>
        {rules.map((rule, i) => <div key={i} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm">Ao digitar
            <input className="nook-input min-w-0" maxLength={12} value={rule.from} onChange={event =>
              setRules(current => current.map((item, index) => index === i ? { ...item, from: event.target.value } : item))} />
          </label>
          <label className="grid min-w-0 flex-1 gap-1 text-sm">Inserir
            <input className="nook-input min-w-0" maxLength={24} value={rule.to} onChange={event =>
              setRules(current => current.map((item, index) => index === i ? { ...item, to: event.target.value } : item))} />
          </label>
          <button type="button" className="nook-choice" onClick={() => setRules(current => current.filter((_, index) => index !== i))}>Retirar</button>
        </div>)}
        <div className="flex flex-wrap gap-2">
          {rules.length < 8 && <button type="button" className="nook-choice"
            onClick={() => setRules(current => [...current, { from: '', to: '' }])}>Adicionar atalho</button>}
          <button type="button" className="nook-choice" onClick={() => {
            const saved = rules.filter(rule => rule.from && rule.to && rule.from !== rule.to);
            if (new Set(saved.map(rule => rule.from)).size !== saved.length) {
              setNotice('Use uma sequência diferente em cada atalho.');
              return;
            }
            onRulesChange([...saved].sort((a, b) => b.from.length - a.from.length));
            try {
              localStorage.setItem(preferenceKey, JSON.stringify(saved));
              setNotice('Atalhos salvos neste dispositivo.');
            } catch {
              setNotice('Atalhos ativos neste capítulo. O navegador não permitiu salvá-los.');
            }
          }}>Salvar atalhos</button>
        </div>
      </fieldset>
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </div>
  </details>;
}
