import { portugueseSpelling } from './nookdocs-spelling';

type Request =
  | { id: number; type: 'scan'; text: string; ignored: string[] }
  | { id: number; type: 'suggest'; word: string };

const worker = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage: (message: unknown) => void;
};

worker.onmessage = async ({ data }) => {
  try {
    const dictionary = await portugueseSpelling();
    if (data.type === 'suggest') {
      worker.postMessage({ id: data.id, type: 'suggest', options: dictionary.suggest(data.word).slice(0, 5) });
      return;
    }
    const ignored = new Set(data.ignored);
    const seen = new Set<string>();
    const flagged: { word: string; start: number }[] = [];
    const tokens = /!?\[[^\]\n]*\]\([^\s)]+\)|(?:https?:\/\/|www\.)\S+|@[\w_]+|\p{L}[\p{L}\p{M}'’\-]*/gu;
    for (const match of data.text.matchAll(tokens)) {
      const word = match[0];
      if (!/^\p{L}[\p{L}\p{M}'’\-]+$/u.test(word) || word.length > 64 || seen.has(word)) continue;
      seen.add(word);
      if (ignored.has(word.toLocaleLowerCase('pt-BR')) || dictionary.spell(word)) continue;
      flagged.push({ word, start: match.index });
      if (flagged.length === 16) break;
    }
    worker.postMessage({ id: data.id, type: 'scan', flagged });
  } catch {
    worker.postMessage({ id: data.id, type: 'error' });
  }
};
