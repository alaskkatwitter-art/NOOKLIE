'use client';

import { useEffect, useRef, useState } from 'react';

type Flagged = { word: string; start: number };
type Result =
  | { id: number; type: 'scan'; flagged: Flagged[] }
  | { id: number; type: 'suggest'; options: string[] }
  | { id: number; type: 'error' };

export default function NookDocsSpelling({ value, onReplace }: {
  value: string;
  onReplace: (start: number, word: string, replacement: string) => void;
}) {
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string>();
  const [snapshot, setSnapshot] = useState('');
  const [flagged, setFlagged] = useState<Flagged[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const worker = useRef<Worker | null>(null);
  const scan = useRef({ id: 0, value: '' });
  const suggestion = useRef(0);

  useEffect(() => {
    function unavailable() {
      setError('O dicionário está indisponível. Você pode usar o corretor do navegador no manuscrito.');
    }
    let thread: Worker;
    try {
      thread = new Worker('/spelling/worker.mjs', { type: 'module' });
    } catch {
      unavailable();
      return;
    }
    worker.current = thread;
    thread.onerror = unavailable;
    thread.onmessage = ({ data }: MessageEvent<Result>) => {
      if (data.type === 'error') unavailable();
      else if (data.type === 'scan' && scan.current.id === data.id) {
        setSnapshot(scan.current.value);
        setFlagged(data.flagged);
        setReady(true);
      } else if (data.type === 'suggest' && suggestion.current === data.id) {
        setOptions(data.options);
      }
    };
    return () => {
      worker.current = null;
      thread.terminate();
    };
  }, []);

  useEffect(() => {
    const id = scan.current.id + 1;
    scan.current = { id, value };
    const timer = window.setTimeout(() => {
      worker.current?.postMessage({ id, type: 'scan', text: value, ignored: [...ignored] });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [value, ignored]);

  const active = flagged.find(item => item.word === selected);
  function select(word: string) {
    setSelected(word);
    setOptions([]);
    worker.current?.postMessage({ id: ++suggestion.current, type: 'suggest', word });
  }
  return <section className="max-h-[28dvh] shrink-0 space-y-2 overflow-y-auto border-b border-[var(--ui-border)] p-3" aria-label="Sugestões de correção">
    {error ? <p role="status" className="text-sm">{error}</p> : !ready
      ? <p role="status" className="text-sm">Carregando dicionário de português brasileiro…</p>
      : flagged.length ? <>
        <div className="flex flex-wrap gap-2" aria-label="Palavras para revisar">
          {flagged.map(({word}) => <button key={word} type="button" aria-pressed={selected === word} onClick={() => select(word)}
            className="min-h-9 rounded border border-[var(--ui-border)] px-2 text-sm underline decoration-wavy decoration-[var(--ui-accent)] underline-offset-4 aria-pressed:bg-ui-accent/20">{word}</button>)}
        </div>
        {active && <div className="flex flex-wrap items-center gap-2">
          {options.map(replacement => <button type="button" className="rounded border border-[var(--ui-border)] px-2 py-1 text-sm" key={replacement}
            disabled={value !== snapshot} onClick={() => { onReplace(active.start,active.word,replacement); setSelected(undefined); }}>
            Corrigir para {replacement}
          </button>)}
          <button type="button" className="rounded border border-[var(--ui-border)] px-2 py-1 text-sm" onClick={() => {
            setIgnored(current => new Set([...current,active.word.toLocaleLowerCase('pt-BR')]));
            setSelected(undefined);
          }}>Ignorar palavra</button>
        </div>}
      </> : <p role="status" className="text-sm">Nenhuma palavra sinalizada.</p>}
  </section>;
}
