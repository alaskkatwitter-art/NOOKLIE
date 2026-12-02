'use client';

import { useEffect, useMemo, useState } from 'react';
import { portugueseSpelling } from '@/lib/nookdocs-spelling';

type Dictionary = Awaited<ReturnType<typeof portugueseSpelling>>;

export default function NookDocsSpelling({ value, onReplace }: {
  value: string;
  onReplace: (start: number, word: string, replacement: string) => void;
}) {
  const [dictionary,setDictionary] = useState<Dictionary>();
  const [error,setError] = useState('');
  const [ignored,setIgnored] = useState<Set<string>>(new Set());
  const [selected,setSelected] = useState<string>();
  const [snapshot,setSnapshot] = useState(value);
  useEffect(() => {
    let active = true;
    void portugueseSpelling().then(result => { if (active) setDictionary(result); })
      .catch(() => { if (active) setError('O dicionário está indisponível. Você pode usar o corretor do navegador no manuscrito.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setSnapshot(value), 350);
    return () => window.clearTimeout(timer);
  }, [value]);

  const flagged = useMemo(() => {
    if (!dictionary) return [];
    const seen = new Set<string>();
    const words: { word: string; start: number }[] = [];
    const tokens = /!?\[[^\]\n]*\]\([^\s)]+\)|(?:https?:\/\/|www\.)\S+|@[\w_]+|\p{L}[\p{L}\p{M}'’\-]*/gu;
    for (const match of snapshot.matchAll(tokens)) {
      const word = match[0];
      if (!/^\p{L}[\p{L}\p{M}'’\-]+$/u.test(word) || word.length > 64 || seen.has(word)) continue;
      seen.add(word);
      if (ignored.has(word.toLocaleLowerCase('pt-BR')) || dictionary.spell(word)) continue;
      words.push({ word, start: match.index });
      if (words.length === 16) break;
    }
    return words;
  }, [dictionary, ignored, snapshot]);

  const active = flagged.find(item => item.word === selected);
  const options = useMemo(() => active && dictionary ? dictionary.suggest(active.word).slice(0,5) : [], [active,dictionary]);
  return <section className="max-h-[28dvh] shrink-0 space-y-2 overflow-y-auto border-b border-[var(--ui-border)] p-3" aria-label="Sugestões de correção">
    {error ? <p role="status" className="text-sm">{error}</p> : !dictionary
      ? <p role="status" className="text-sm">Carregando dicionário de português brasileiro…</p>
      : flagged.length ? <>
        <div className="flex flex-wrap gap-2" aria-label="Palavras para revisar">
          {flagged.map(({word}) => <button key={word} type="button" aria-pressed={selected === word} onClick={() => setSelected(word)}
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
