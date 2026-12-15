import { askNookCare } from '../../public/nookcare/dialog.mjs';

type Attempt = { id: string; token?: string; reviewed?: boolean; submitted?: boolean };
const attempts = new Map<string, Attempt>();

function canAnalyze(url: string, method: string) {
  return method === 'POST' && /^\/api\/(nook-comments|nook-posts(?:\/(attachments|reposts|nookreads|comments))?)$/.test(url)
    || method === 'PATCH' && /^\/api\/nook-posts\/(?:comments\/)?[a-f0-9-]+$/i.test(url);
}

function restoreFocus(editor: HTMLTextAreaElement | HTMLInputElement | null, selection: [number | null, number | null, 'forward' | 'backward' | 'none' | null]) {
  if (!editor) return;
  let tries = 0;
  const focus = () => {
    if (!editor.isConnected) return;
    if (editor.disabled && ++tries < 12) { requestAnimationFrame(focus); return; }
    editor.focus({ preventScroll: true });
    if (selection[0] !== null && selection[1] !== null) {
      editor.setSelectionRange(selection[0],selection[1],selection[2] ?? undefined);
    }
  };
  requestAnimationFrame(focus);
}

function notice(text: string) {
  return Response.json({ error: text, nookCare: 'notice' }, { status: 409 });
}

export async function nookCareFetch(url: string, options: RequestInit = {}, field?: HTMLTextAreaElement | null) {
  if (!canAnalyze(url.split('?')[0], options.method ?? 'GET')) return fetch(url,options);
  const active = document.activeElement;
  const editor = field ?? (active instanceof HTMLTextAreaElement ? active
    : active?.closest('form,dialog,.nook-composer,article')?.querySelector('textarea') ?? null);
  const selection: [number | null, number | null, 'forward' | 'backward' | 'none' | null] =
    [editor?.selectionStart ?? null,editor?.selectionEnd ?? null,editor?.selectionDirection ?? null];
  const fields = options.body instanceof FormData ? Array.from(options.body.entries()).map(
    ([name, value]) => [name, typeof value === 'string' ? value : [value.name,value.size,value.type,value.lastModified]],
  ) : options.body;
  // Store a short-lived fingerprint in memory. No draft text is persisted.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([url,options.method,fields])));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
  let attempt = attempts.get(key);
  if (!attempt) {
    attempt = { id: crypto.randomUUID() };
    attempts.set(key,attempt);
    const current = attempt;
    window.setTimeout(() => { if (attempts.get(key) === current) attempts.delete(key); },15 * 60 * 1000);
    if (attempts.size > 32) attempts.delete(attempts.keys().next().value!);
  }
  const headers = new Headers(options.headers);
  const send = (token?: string) => {
    headers.set('x-nookcare-attempt', attempt.id);
    if (token) headers.set('x-nookcare-confirm',token);
    return fetch(url,{ ...options,headers });
  };
  const readPending = async (response: Response) => {
    if (response.status !== 202) return response;
    const data = await response.clone().json().catch(() => null);
    return data?.message ? notice(data.message) : response;
  };
  const approved = attempt.token && !attempt.reviewed ? attempt.token : undefined;
  const response = await send(approved);
  if (response.status !== 409) {
    if (response.ok && response.status !== 202) attempts.delete(key);
    return readPending(response);
  }
  const data = await response.clone().json().catch(() => null);
  if (data?.nookCare !== 'confirm' || ![1,2,3].includes(data.level) || typeof data.token !== 'string') return response;

  const same = attempt.token === data.token;
  const reviewed = same && attempt.reviewed;
  const confirmed = reviewed && data.level < 3 ? true : await askNookCare(data.level, Boolean(reviewed));
  attempt.token = data.token;
  attempt.reviewed = !confirmed;
  if (!confirmed) {
    restoreFocus(editor,selection);
    void fetch('/api/nookcare/revised',{ method: 'POST',keepalive:true }).catch(() => undefined);
    return notice('Você pode revisar seu texto e tentar publicar novamente.');
  }
  const sent = await send(data.token);
  if (sent.ok && sent.status !== 202) attempts.delete(key);
  return readPending(sent);
}
