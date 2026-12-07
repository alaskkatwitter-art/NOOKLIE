import { chapterKinds } from './metadata';

type Entry = { id: string; chapter_number: number; entry_kind?: string | null };

export function readingLabels(entries: readonly Entry[]) {
  let number = 0;
  return new Map(entries.map(entry => {
    const kind = entry.entry_kind;
    return [entry.id, kind === 'prologue' || kind === 'epilogue' || kind === 'extra'
      ? { label: chapterKinds[kind], badge: chapterKinds[kind] }
      : { label: `Capítulo ${++number}`, badge: String(number) }];
  }));
}

export function chapterPlainText(body: string) {
  if (!/<[a-z][^>]*>/i.test(body)) return body;
  const separated = body.replace(/<(?:img|iframe)\b[^>]*>/gi, ' ').replace(/<\/?(?:br|p|div|li|h[1-6]|blockquote|hr)\b[^>]*>/gi, ' ');
  if (typeof DOMParser !== 'undefined') {
    return new DOMParser().parseFromString(separated, 'text/html').body.textContent ?? '';
  }
  return separated.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/gi, ' ');
}

export function countChapterWords(body: string) {
  return chapterPlainText(body).match(/[\p{L}\p{N}]+(?:['’\u2010-\u2011-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
