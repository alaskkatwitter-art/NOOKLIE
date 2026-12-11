'use client';

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react';
import { Archive, ArrowLeft, Download, History, MessageSquare, MoreVertical, NotebookPen, Share2, Upload } from 'lucide-react';
import EditorialEditor from '@/components/EditorialEditor';
import type { DocumentCard, DocumentDraft, DocumentMember, DocumentVersion, NookDocument } from '@/lib/database/d1-nookdocs';
import { writingFonts, type WritingFont } from '@/lib/nookdocs-format';
import Library, { type LibrarySection, type LibrarySort } from './library';
import { offlineDocuments, type OfflineDocument } from './offline';
import { prepareDraft, readRecovery, removeRecovery, sameDraft, writeRecovery, type RecoveryCopy } from './recovery';

const endpoint = '/api/nookdocs';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--ui-border)] px-3 text-sm font-semibold hover:bg-ui-accent/10 disabled:opacity-50';
const input = 'w-full rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3';

class NookDocsError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function call(path = '', method = 'GET', payload?: object, signal?: AbortSignal) {
  const response = await fetch(endpoint + path, {
    method, cache: 'no-store', signal,
    ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new NookDocsError(data.error || 'O NookDocs está indisponível.', response.status);
  return data;
}

function draftOf({ title, body, notes, word_goal, alignment }: DocumentDraft): DocumentDraft {
  return { title, body, notes, word_goal, alignment };
}

type Preferences = { font: WritingFont; grid: boolean; sort: LibrarySort; reverse: boolean };
const defaults: Preferences = { font: 'Padrão', grid: true, sort: 'recent', reverse: false };

function loadLocal<T>(key: string, fallback: T): T {
  try { return JSON.parse(window.localStorage.getItem(key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}

function saveLocal(key: string, value: object) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Preferences remain available for this session. */ }
}

type Annotation = { id: string; excerpt: string; body: string; username: string; created_at: string; revision: number; start_offset: number };

export default function Studio({ name, accountId, initialDocument }: { name: string; accountId: string; initialDocument?: string }) {
  const storage = 'nookdocs:' + accountId;
  const [documents, setDocuments] = useState<DocumentCard[]>([]);
  const [opened, setOpened] = useState<NookDocument | null>(null);
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [panel, setPanel] = useState<'history' | 'sharing' | 'notes' | 'comments' | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [excerpt, setExcerpt] = useState('');
  const [excerptStart, setExcerptStart] = useState(0);
  const [selectedExcerpt, setSelectedExcerpt] = useState<{start: number; end: number} | null>(null);
  const [feedback, setFeedback] = useState('');
  const [members, setMembers] = useState<DocumentMember[]>([]);
  const [section, setSection] = useState<LibrarySection>('documents');
  const [copies, setCopies] = useState<OfflineDocument[]>([]);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [recent, setRecent] = useState<Record<string, number>>({});
  const [preferences, setPreferences] = useState(defaults);
  const { font, sort, reverse, grid } = preferences;
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'retry' | 'blocked' | 'conflict'>('idle');
  const [saveError, setSaveError] = useState('');
  const [onDevice, setOnDevice] = useState(false);
  const [recoveryCopies, setRecoveryCopies] = useState<RecoveryCopy[]>([]);
  const [focusMode, setFocusMode] = useState(false);
  const [connected, setConnected] = useState(true);
  const saveInProgress = useRef<Promise<boolean> | null>(null);
  const draftRef = useRef<DocumentDraft | null>(null);
  const documentRef = useRef<NookDocument | null>(null);
  const recoveryKey = useRef('');
  const retryCount = useRef(0);
  const retryDraft = useRef<{ snapshot: DocumentDraft; source: DocumentDraft } | null>(null);
  const pendingSince = useRef(0);
  const writable = opened?.access !== 'read' && !opened?.archived;
  const dirty = Boolean(opened && draft && !sameDraft(draft, opened));
  const recoveryPrefix = (id: string) => storage + ':recovery:' + id + ':';

  function edit(patch: Partial<DocumentDraft>) {
    const current = draftRef.current;
    const document = documentRef.current;
    if (!current || !document || document.archived || document.access === 'read') return;
    const next = { ...current, ...patch };
    draftRef.current = next;
    setDraft(next);
    if (sameDraft(next, document) && !saveInProgress.current && !retryDraft.current) {
      removeRecovery(recoveryKey.current);
      pendingSince.current = 0;
      setOnDevice(false);
    } else {
      if (!pendingSince.current) pendingSince.current = Date.now();
      setOnDevice(writeRecovery(recoveryKey.current, document.revision, next));
    }
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const saved = { ...defaults, ...loadLocal(storage + ':preferences', defaults) };
      if (!Object.hasOwn(writingFonts, saved.font)) saved.font = defaults.font;
      setPreferences(saved);
      setRecent(loadLocal(storage + ':recent', {}));
    });
    return () => { active = false; };
  }, [storage]);

  useEffect(() => {
    let active = true;
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.getRegistration().then(registration => {
        if (registration) return offlineDocuments('list', accountId);
      }).then(entries => { if (active && entries) setCopies(entries); }).catch(() => {});
    }
    return () => { active = false; };
  }, [accountId]);

  function prefer(patch: Partial<Preferences>) {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    saveLocal(storage + ':preferences', next);
  }

  function selectSection(next: LibrarySection) {
    setSection(next);
    setMessage('');
    setError('');
    if (next === 'offline') {
      setOfflineBusy(true);
      void offlineDocuments('list', accountId).then(setCopies)
        .catch(failure => setError(failure.message)).finally(() => setOfflineBusy(false));
    }
  }

  async function changeOffline(entry: DocumentCard, remove: boolean) {
    if (offlineBusy) return;
    setOfflineBusy(true);
    setError('');
    setMessage('');
    try {
      setCopies(await offlineDocuments(remove ? 'remove' : 'save', accountId, entry.id));
      setMessage(remove ? 'Cópia removida deste dispositivo.' : 'Cópia de texto disponível para leitura offline.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setOfflineBusy(false);
    }
  }

  async function archiveFromLibrary(entry: DocumentCard) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await call('', 'PATCH', { id: entry.id, revision: entry.revision, archived: !entry.archived });
      remember(result.document);
      setMessage(entry.archived ? 'Documento desarquivado.' : 'Documento arquivado.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void call('', 'GET', undefined, controller.signal)
      .then(result => setDocuments(result.documents))
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!dirty || onDevice) return;
    function beforeUnload(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, onDevice]);

  function show(document: NookDocument, revisions: DocumentVersion[] = [], collaborators: DocumentMember[] = []) {
    documentRef.current = document;
    draftRef.current = draftOf(document);
    recoveryKey.current = recoveryPrefix(document.id) + crypto.randomUUID();
    retryCount.current = 0;
    retryDraft.current = null;
    pendingSince.current = 0;
    setOpened(document);
    setDraft(draftRef.current);
    setOnDevice(false);
    setSaveState('idle');
    setSaveError('');
    setFocusMode(false);
    setRecoveryCopies(readRecovery(recoveryPrefix(document.id), document));
    setVersions(revisions);
    setPanel(null);
    setMembers(collaborators);
    setAnnotations([]);
    setExcerpt('');
    setSelectedExcerpt(null);
    setFeedback('');
  }

  function remember({ id, title, updated_at, archived, access, revision, body }: NookDocument) {
    setDocuments(current => [{ id, title, updated_at, archived, access, revision, preview: body.slice(0, 750) }, ...current.filter(entry => entry.id !== id)]);
  }

  async function open(id?: string, preserved = false) {
    if (busy || saveInProgress.current) return;
    if (dirty && !onDevice && !preserved && !window.confirm('Esta edição ainda está apenas nesta tela. Deseja sair mesmo assim?')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = id ? await call('?id=' + encodeURIComponent(id)) : await call('', 'POST');
      show(result.document, result.versions, result.members);
      remember(result.document);
      const openedRecently = { ...recent, [result.document.id]: Date.now() };
      setRecent(openedRecently);
      saveLocal(storage + ':recent', openedRecently);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const openLinkedDocument = useEffectEvent((id: string) => { void open(id); });
  useEffect(() => {
    if (initialDocument) openLinkedDocument(initialDocument);
  }, [initialDocument]);

  const openedId = opened?.id;
  useEffect(() => {
    if (panel !== 'comments' || !openedId) return;
    const controller = new AbortController();
    void call('/comments?id=' + encodeURIComponent(openedId), 'GET', undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setAnnotations(result.comments); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [openedId, panel]);

  function startComment(selection: string, start: number) {
    if (!selection.trim() || selection.length > 500) {
      setError('Selecione um trecho de até 500 caracteres para comentar.');
      return;
    }
    setError('');
    setExcerpt(selection);
    setExcerptStart(Array.from((draft?.body ?? '').slice(0,start)).length);
    setPanel('comments');
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!opened || !excerpt || busy || saveInProgress.current || dirty) return;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      const result = await call('/comments', 'POST', {
        id: opened.id, revision: opened.revision, start: excerptStart, excerpt, body: new FormData(form).get('body'),
      });
      setAnnotations(current => [result.comment, ...current]);
      setExcerpt('');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function save(archived?: boolean): Promise<boolean> {
    if (saveInProgress.current) return saveInProgress.current;
    const document = documentRef.current;
    const current = draftRef.current;
    if (!document || !current || busy) return Promise.resolve(false);
    if (archived === undefined && (document.archived || document.access === 'read')) return Promise.resolve(false);
    const retry = archived === undefined ? retryDraft.current : null;
    const source = retry?.source ?? current;
    const snapshot = retry?.snapshot ?? prepareDraft(current, document);
    const key = recoveryKey.current;
    setSaveState('saving');
    setSaveError('');
    const request = (async () => {
      try {
        const { document: saved } = await call('', 'PATCH', {
          id: document.id, revision: document.revision,
          ...(archived === undefined ? { ...snapshot, retry: true } : { archived }),
        }, AbortSignal.timeout(12000)) as { document?: NookDocument };
        if (!saved || saved.id !== document.id) throw Error('O servidor não confirmou o salvamento.');
        if (archived === undefined && saved.revision === document.revision + 1 && !sameDraft(saved, document)) {
          setVersions(history => [{ ...draftOf(document), revision: document.revision, saved_at: document.updated_at }, ...history].slice(0, 50));
        }
        remember(saved);
        documentRef.current = saved;
        setOpened(saved);
        retryCount.current = 0;
        retryDraft.current = null;
        pendingSince.current = 0;
        const latest = draftRef.current;
        if (latest && (sameDraft(latest, source) || sameDraft(latest, saved))) {
          draftRef.current = draftOf(saved);
          setDraft(draftRef.current);
          removeRecovery(key);
          setOnDevice(false);
        } else if (latest) {
          pendingSince.current = Date.now();
          setOnDevice(writeRecovery(key, saved.revision, latest));
        }
        setSaveState('idle');
        return true;
      } catch (failure) {
        const status = failure instanceof NookDocsError ? failure.status : 0;
        const transient = status === 0 || status === 408 || status === 429 || status >= 500;
        retryCount.current++;
        retryDraft.current = archived === undefined && transient ? { source, snapshot } : null;
        setSaveState(status === 409 ? 'conflict' : transient ? 'retry' : 'blocked');
        setSaveError((failure as Error).message);
        return false;
      } finally {
        saveInProgress.current = null;
      }
    })();
    saveInProgress.current = request;
    return request;
  }

  const saveInBackground = useEffectEvent(() => {
    if (dirty && writable && !busy && navigator.onLine && (saveState === 'idle' || saveState === 'retry')) void save();
  });
  useEffect(() => {
    if (!dirty || !writable || busy || !connected || (saveState !== 'idle' && saveState !== 'retry')) return;
    const delay = saveState === 'retry'
      ? Math.min(30000, 2000 * 2 ** Math.min(retryCount.current, 4))
      : Math.max(0, Math.min(1200, 5000 - (Date.now() - pendingSince.current)));
    const timer = window.setTimeout(() => saveInBackground(), delay);
    return () => window.clearTimeout(timer);
  }, [dirty, writable, busy, connected, saveState, draft, opened]);

  useEffect(() => {
    function online() { setConnected(true); saveInBackground(); }
    function offline() { setConnected(false); }
    function visibility() { if (document.visibilityState === 'hidden') saveInBackground(); }
    const initial = window.setTimeout(() => setConnected(navigator.onLine), 0);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  async function close() {
    if (busy) return;
    if (dirty && !saveInProgress.current && connected && saveState !== 'conflict') await save();
    if (saveInProgress.current) await saveInProgress.current;
    const current = draftRef.current;
    const document = documentRef.current;
    if (current && document && !sameDraft(current, document) &&
        !writeRecovery(recoveryKey.current, document.revision, current)) {
      setSaveError('Não foi possível guardar a edição neste dispositivo. Baixe uma cópia antes de sair.');
      return;
    }
    documentRef.current = null;
    draftRef.current = null;
    setOpened(null);
    setDraft(null);
    setError('');
  }

  function download(format: 'md' | 'txt', copy = draft) {
    if (!copy) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([copy.body], { type: format==='md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' }));
    link.href = url;
    link.download = (copy.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'documento') + '.' + format;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function preserveBeforeReplacing() {
    const current = draftRef.current;
    const document = documentRef.current;
    if (!current || !document || sameDraft(current, document)) return true;
    const prefix = recoveryPrefix(document.id);
    if (!writeRecovery(prefix + crypto.randomUUID(), document.revision, current)) {
      setSaveError('Não foi possível guardar a edição atual nesta sessão. Baixe uma cópia antes de substituí-la.');
      return false;
    }
    setRecoveryCopies(readRecovery(prefix, document).filter(copy => copy.key !== recoveryKey.current));
    return true;
  }

  async function importText(file?: File) {
    if (!file || !draft || !writable) return;
    if (file.size>200000 || !/\.(txt|md)$/i.test(file.name)) {
      setError('Escolha um arquivo .txt ou .md com até 50.000 caracteres.');
      return;
    }
    try {
      const bodyBeforeImport = draftRef.current?.body;
      const body = await file.text();
      if (body.length>50000) throw Error('O texto ultrapassa 50.000 caracteres.');
      setError('');
      if (documentRef.current?.id !== opened?.id) return;
      if (draftRef.current?.body !== bodyBeforeImport && !window.confirm('O manuscrito foi alterado enquanto o arquivo era aberto. Deseja substituí-lo?')) return;
      if (preserveBeforeReplacing()) edit({ body });
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  async function share(username: string, permission: string) {
    if (!opened || opened.access!=='owner' || busy || !writable) return false;
    setError('');
    try {
      const result = await call('/sharing','POST',{ id:opened.id,username,permission });
      setMembers(result.members);
      setFeedback(permission === 'remove' ? 'Acesso removido.' : 'Documento enviado para @' + username.replace(/^@/,'') + '.');
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    }
  }

  async function shareForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await share(String(data.get('username') ?? ''),String(data.get('permission') ?? ''))) form.reset();
  }

  async function uploadImage(file: File) {
    if (!opened || !writable) throw Error('Você não pode adicionar imagens a este documento.');
    if (file.size > 5 * 1024 * 1024) throw Error('A imagem pode ter até 5 MB.');
    const response = await fetch(endpoint + '/images/' + encodeURIComponent(opened.id), {
      method: 'POST', headers: { 'Content-Type': file.type }, body: file,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) throw Error(result.error || 'Não foi possível adicionar a imagem.');
    return String(result.url);
  }

  const words = draft?.body.trim().match(/\S+/g)?.length ?? 0;
  const byId = new Map(documents.map(entry => [entry.id, entry]));
  const offlineIds = new Set(copies.map(entry => entry.id));
  const entries: DocumentCard[] = section === 'offline'
    ? copies.map(copy => ({ ...byId.get(copy.id), ...copy, access: 'owner', preview: byId.get(copy.id)?.preview ?? '', archived: 0, revision: 0 }))
    : documents.filter(entry => section === 'archive' ? Boolean(entry.archived) :
      !entry.archived && (section !== 'shared' || entry.access !== 'owner'));
  const visible = entries.filter(entry => entry.title.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')))
    .sort((a, b) => {
      const order = sort === 'title' ? a.title.localeCompare(b.title, 'pt-BR') :
        (sort === 'recent' && (recent[b.id] ?? 0) - (recent[a.id] ?? 0)) || b.updated_at.localeCompare(a.updated_at);
      return reverse ? -order : order;
    });
  const editing = Boolean(opened && draft);
  const statusLabel = saveState === 'saving' ? 'Salvando no Nooklie…' :
    !dirty ? 'Salvo no Nooklie' :
    saveState === 'conflict' ? 'Existe uma versão mais recente no Nooklie' :
    !connected || saveState === 'retry' || saveState === 'blocked' ?
      onDevice ? 'Cópia neste dispositivo · sincronização pendente' : 'Alterações pendentes nesta tela' :
      'Alterações pendentes';

  return (
    <main className={editing
      ? 'nookdocs-studio nookdocs-writing fixed inset-x-0 top-0 z-[100] flex h-dvh flex-col overflow-hidden bg-[var(--ui-bg)] text-[var(--ui-text)]'
      : 'nookdocs-studio min-h-screen bg-[var(--ui-bg)] text-[var(--ui-text)]'} onKeyDown={event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='s' && opened) {
        event.preventDefault();
        if (dirty && writable && saveState !== 'conflict') void save();
      }
    }}>
      {opened && draft ? <div className="flex min-h-0 flex-1 flex-col">
        {(error || saveError) && <div className="shrink-0 border-b border-[var(--ui-border)] p-2 text-sm">
          <p role="alert">{saveError || error}</p>
          {dirty && <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => download('md')}>Baixar minha edição</button>
            {saveState === 'conflict' && <button type="button" className={button} disabled={busy} onClick={() => {
              if (!onDevice && !writeRecovery(recoveryKey.current, opened.revision, draft)) return;
              void open(opened.id, true);
            }}>Abrir versão do Nooklie</button>}
          </div>}
        </div>}
          <header className="flex shrink-0 items-center gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-2 sm:px-4">
            <button type="button" className={button} aria-label="Voltar aos documentos" onClick={() => void close()} disabled={busy}>
              <ArrowLeft size={18} aria-hidden="true" /><span className="hidden sm:inline">Documentos</span>
            </button>
            <input aria-label="Título do documento" value={draft.title} maxLength={160} disabled={busy || !writable}
              onChange={event => edit({ title: event.target.value })}
              className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-2 text-lg font-bold focus-visible:outline-ui-accent sm:text-xl" />
            {writable && <button type="button" className={button} onClick={() => void save()}
              disabled={busy || !dirty || !connected || saveState === 'saving' || saveState === 'conflict'}>Salvar agora</button>}
            {!focusMode && !opened.archived && <button type="button" className={button} onClick={() => setPanel(panel === 'comments' ? null : 'comments')}
              aria-label="Comentários por trecho" aria-pressed={panel === 'comments'}><MessageSquare size={17} /></button>}
            {!focusMode && opened.access === 'owner' && writable && <button type="button" className={button} aria-pressed={panel === 'sharing'}
              aria-label="Compartilhar ou enviar para revisão" onClick={() => setPanel(panel === 'sharing' ? null : 'sharing')}>
              <Share2 size={16} /><span className="hidden sm:inline">Compartilhar</span>
            </button>}
            <details className="nookdocs-writing-options">
              <summary className={button} aria-label="Opções do documento"><MoreVertical size={19} /></summary>
              <div className="nookdocs-writing-menu" onClick={event => {
                if (event.target instanceof Element && event.target.closest('button')) event.currentTarget.closest('details')?.removeAttribute('open');
              }}>
                <button type="button" className={button} aria-pressed={focusMode} onClick={() => {
                  setFocusMode(!focusMode);
                  setPanel(null);
                }}>{focusMode ? 'Sair do modo foco' : 'Modo foco'}</button>
                <button type="button" className={button} aria-pressed={panel === 'notes'}
                  onClick={() => setPanel(panel === 'notes' ? null : 'notes')}><NotebookPen size={16} />Notas e meta</button>
                <button type="button" className={button} onClick={() => download('md')}><Download size={16} />Markdown</button>
                <button type="button" className={button} onClick={() => download('txt')}><Download size={16} />Texto</button>
                {writable && <label className={button + ' cursor-pointer'}><Upload size={16} />Importar
                  <input type="file" accept=".txt,.md" className="sr-only" disabled={busy || !writable} onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!draft.body.trim() || window.confirm('Substituir o manuscrito pelo texto importado?')) void importText(file);
                  }} />
                </label>}
                {opened.access!=='read' && <button type="button" className={button} onClick={() => setPanel(panel === 'history' ? null : 'history')} aria-pressed={panel === 'history'}><History size={16} />Histórico</button>}
                {opened.access==='owner' && <button type="button" className={button} onClick={() => void save(!opened.archived)} disabled={busy || dirty || saveState === 'saving'}>
                  <Archive size={16} />{opened.archived ? 'Desarquivar' : 'Arquivar'}
                </button>}
              </div>
            </details>
          </header>
          {writable && <p role="status" className="shrink-0 border-b border-[var(--ui-border)] px-3 py-1 text-xs text-[var(--ui-muted)]">
            {statusLabel}
          </p>}
          {recoveryCopies.length > 0 && <details className="max-h-[25dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] px-3 py-2 text-sm">
            <summary className="cursor-pointer font-semibold">Cópias recuperáveis neste dispositivo ({recoveryCopies.length})</summary>
            {recoveryCopies.map(copy => <div key={copy.key} className="mt-2 flex flex-wrap items-center gap-2">
              <span>{copy.draft.title || opened.title} · {new Date(copy.savedAt).toLocaleString('pt-BR')}</span>
              <button type="button" className={button} onClick={() => download('md', copy.draft)}>Baixar cópia</button>
              {writable && <button type="button" className={button} disabled={busy || saveState === 'saving' || saveState === 'conflict'}
                onClick={() => {
                  if ((dirty || copy.revision !== opened.revision) &&
                    !window.confirm('Usar esta cópia como a próxima versão? O NookDocs vai sincronizá-la como uma edição.')) return;
                  if (preserveBeforeReplacing()) edit(copy.draft);
                }}>Recuperar edição</button>}
              <button type="button" className={button} onClick={() => {
                if (!window.confirm('Excluir esta cópia deste dispositivo?')) return;
                removeRecovery(copy.key);
                setRecoveryCopies(current => current.filter(entry => entry.key !== copy.key));
              }}>Excluir cópia</button>
            </div>)}
          </details>}
          {panel === 'sharing' && <section className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
            <h2 className="font-semibold">Compartilhar ou enviar para leitura beta</h2>
            <p className="text-sm text-[var(--ui-muted)]">Com edição, a pessoa pode revisar o manuscrito e comentar trechos.</p>
            {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={shareForm}>
              <label className="grid gap-1 text-sm">@ da pessoa<input className={input} name="username" maxLength={31} required /></label>
              <label className="grid gap-1 text-sm">Permissão<select className={input} name="permission">
                <option value="edit">Revisão · editar e comentar</option><option value="read">Somente leitura</option>
              </select></label>
              <button className={button}>Enviar documento</button>
              <button type="button" className={button} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(new URL('/nookdocs?documento=' + opened.id, location.origin).href);
                  setFeedback('Link copiado. O documento abre para quem tem permissão.');
                } catch { setError('Não foi possível copiar o link.'); }
              }}>Copiar link</button>
            </form>
            <ul className="mt-3 grid gap-2">{members.map(member => <li key={member.username} className="flex flex-wrap items-center gap-3">
              <span>@{member.username} · {member.permission==='edit' ? 'Edição' : 'Leitura'}</span>
              <button type="button" className={button} onClick={() => void share(member.username,'remove')}>Remover acesso</button>
            </li>)}</ul>
          </section>}
          {panel === 'comments' && <section className="max-h-[37dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
            <h2 className="font-semibold">Comentários por trecho</h2>
            {excerpt ? <form className="my-3 grid gap-2" onSubmit={submitComment}>
              <blockquote className="border-l-2 border-ui-accent pl-3 text-sm break-words">{excerpt}</blockquote>
              <textarea className={input} name="body" maxLength={2000} required aria-label="Comentário" rows={2} />
              {dirty && <p className="text-sm">O comentário poderá ser enviado assim que a sincronização terminar.</p>}
              <div className="flex gap-2"><button className={button} disabled={busy || dirty}>Enviar comentário</button>
                <button type="button" className={button} onClick={() => setExcerpt('')}>Cancelar</button></div>
            </form> : writable && <p className="text-sm text-[var(--ui-muted)]">Selecione um trecho e toque em Comentar seleção.</p>}
            {annotations.map(comment => <article className="mt-3 border-t border-[var(--ui-border)] pt-2" key={comment.id}>
              <p className="text-xs text-[var(--ui-muted)]">@{comment.username} · versão {comment.revision}</p>
              <blockquote className="mt-1 border-l-2 border-ui-accent pl-3 text-sm break-words">{comment.excerpt}</blockquote>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
              {writable && <button type="button" className="mt-1 text-sm text-ui-accent hover:underline" onClick={() => {
                const originalStart = Array.from(draft.body).slice(0,comment.start_offset).join('').length;
                const start = draft.body.slice(originalStart,originalStart + comment.excerpt.length) === comment.excerpt
                  ? originalStart : draft.body.indexOf(comment.excerpt);
                if (start < 0) { setError('O trecho foi alterado desde que o comentário foi feito.'); return; }
                setError('');
                setSelectedExcerpt({ start, end: start + comment.excerpt.length });
              }}>Ir ao trecho</button>}
            </article>)}
          </section>}
          {panel === 'history' && <section className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
            <h2 className="font-semibold">Versões anteriores</h2>
            {versions.length ? <ul className="mt-2 grid gap-2">{versions.map(version => <li key={version.revision} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ui-border)] py-2">
              <span>{version.title} · {new Date(version.saved_at).toLocaleString('pt-BR')}</span>
              <div className="flex flex-wrap gap-2">
                <button className={button} type="button" onClick={() => download('md', version)}>Baixar versão</button>
                <button className={button} type="button" disabled={busy || !writable} onClick={() => {
                  if (!window.confirm('Restaurar esta versão no editor? Ela será sincronizada como uma nova edição.')) return;
                  if (preserveBeforeReplacing()) edit(draftOf(version));
                }}>Restaurar versão</button>
              </div>
            </li>)}</ul> : <p className="mt-2 text-sm text-[var(--ui-muted)]">As versões anteriores aparecem depois da primeira edição salva.</p>}
          </section>}
          {panel === 'notes' && <aside className="grid max-h-[35dvh] shrink-0 gap-3 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
              <label className="grid gap-2 text-sm font-semibold">Meta de palavras
                <input className={input} type="number" min={0} max={1000000} value={draft.word_goal} disabled={busy || !writable}
                  onChange={event => edit({ word_goal: Math.max(0, Math.min(1000000, Math.trunc(Number(event.target.value)))) })} />
              </label>
              {draft.word_goal > 0 && <><progress className="w-full accent-ui-action" aria-label="Progresso da meta"
                value={Math.min(words, draft.word_goal)} max={draft.word_goal} /><p className="text-sm">{words} de {draft.word_goal} palavras</p></>}
              <label className="grid gap-2 text-sm font-semibold">Notas de planejamento
                <textarea className={input} rows={4} maxLength={10000} value={draft.notes} disabled={busy || !writable}
                  onChange={event => edit({ notes: event.target.value })} placeholder="Personagens, pesquisa e ideias para a próxima cena" />
              </label>
          </aside>}
          <EditorialEditor key={opened.id} label="Manuscrito" value={draft.body} readOnly={busy || !writable}
            expanded alignment={draft.alignment} onAlignmentChange={alignment => edit({ alignment })}
            font={font} onFontChange={font => prefer({ font })} distractionFree={focusMode} uploadImage={writable ? uploadImage : undefined} showImages spelling selectedExcerpt={selectedExcerpt} onComment={writable ? startComment : undefined}
            onChange={body => edit({ body })} />
        </div> : <Library name={name} section={section} onSection={selectSection} query={query} onQuery={setQuery}
          sort={sort} onSort={sort => prefer({ sort })} reverse={reverse} onReverse={() => prefer({ reverse: !reverse })}
          grid={grid} onGrid={grid => prefer({ grid })} font={font} onFont={font => prefer({ font })}
          documents={visible} offlineIds={offlineIds} loading={section === 'offline' ? offlineBusy && !copies.length : loading}
          busy={busy} offlineBusy={offlineBusy} onOpen={id => void open(id)} onArchive={entry => void archiveFromLibrary(entry)}
          onOffline={(entry, remove) => void changeOffline(entry, remove)} message={message} error={error} />}
    </main>
  );
}
