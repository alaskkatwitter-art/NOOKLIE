import type { DocumentDraft, NookDocument } from '@/lib/database/d1-nookdocs';

export type RecoveryCopy = { key: string; revision: number; savedAt: number; draft: DocumentDraft };

export function sameDraft(a: DocumentDraft, b: DocumentDraft) {
  return a.title === b.title && a.body === b.body && a.notes === b.notes &&
    a.word_goal === b.word_goal && a.alignment === b.alignment;
}

export function prepareDraft(draft: DocumentDraft, document: NookDocument): DocumentDraft {
  return { ...draft, title: draft.title.trim() || document.title };
}

export function writeRecovery(key: string, revision: number, draft: DocumentDraft) {
  try {
    localStorage.setItem(key, JSON.stringify({ revision, draft, savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function removeRecovery(key: string) {
  try { localStorage.removeItem(key); }
  catch { /* The copy can still be recovered if storage is inaccessible here. */ }
}

export function readRecovery(prefix: string, document: NookDocument): RecoveryCopy[] {
  const copies: RecoveryCopy[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const copy = JSON.parse(localStorage.getItem(key) ?? 'null');
        const draft = copy?.draft;
        if (!Number.isSafeInteger(copy?.revision) || !Number.isFinite(copy.savedAt) ||
            !draft || typeof draft.title !== 'string' || typeof draft.body !== 'string' ||
            typeof draft.notes !== 'string' || !Number.isSafeInteger(draft.word_goal) ||
            (draft.alignment !== 'left' && draft.alignment !== 'justify')) continue;
        if (!sameDraft(prepareDraft(draft, document), document)) copies.push({ ...copy, key });
      } catch { /* A malformed entry should not block other copies. */ }
    }
  } catch { /* Storage may be disabled. */ }
  return copies.sort((a, b) => b.savedAt - a.savedAt);
}
