'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react';
import { Archive, ArrowLeft, Cloud, Download, FileText, History, NotebookPen, Plus, Share2, Upload } from 'lucide-react';
import EditorialEditor from '@/components/EditorialEditor';
import type { DocumentDraft, DocumentMember, DocumentSummary, DocumentVersion, NookDocument } from '@/lib/database/d1-nookdocs';

const endpoint = '/api/nookdocs';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--ui-border)] px-3 text-sm font-semibold hover:bg-ui-accent/10 disabled:opacity-50';
const input = 'w-full rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3';

async function call(path = '', method = 'GET', payload?: object, signal?: AbortSignal) {
  const response = await fetch(endpoint + path, {
    method, cache: 'no-store', signal,
    ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || 'O NookDocs está indisponível.');
  return data;
}

function draftOf({ title, body, notes, word_goal, alignment }: DocumentDraft): DocumentDraft {
  return { title, body, notes, word_goal, alignment };
}

export default function Studio({ name }: { name: string }) {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [opened, setOpened] = useState<NookDocument | null>(null);
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [panel, setPanel] = useState<'history' | 'sharing' | 'notes' | null>(null);
  const [members, setMembers] = useState<DocumentMember[]>([]);
  const [archive, setArchive] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [autosave, setAutosave] = useState(true);
  const saveInProgress = useRef(false);
  const writable = opened?.access !== 'read' && !opened?.archived;
  const dirty = Boolean(opened && draft &&
    (draft.title !== opened.title || draft.body !== opened.body || draft.notes !== opened.notes || draft.word_goal !== opened.word_goal ||
      draft.alignment !== opened.alignment));

  useEffect(() => {
    const controller = new AbortController();
    void call('', 'GET', undefined, controller.signal)
      .then(result => setDocuments(result.documents))
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  function show(document: NookDocument, revisions: DocumentVersion[] = [], collaborators: DocumentMember[] = []) {
    setOpened(document);
    setDraft(draftOf(document));
    setVersions(revisions);
    setPanel(null);
    setMembers(collaborators);
  }

  function remember({ id, title, updated_at, archived, access }: NookDocument) {
    setDocuments(current => [{ id, title, updated_at, archived, access }, ...current.filter(entry => entry.id !== id)]);
  }

  async function open(id?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = id ? await call('?id=' + encodeURIComponent(id)) : await call('', 'POST');
      show(result.document, result.versions, result.members);
      if (!id) remember(result.document);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(archived?: boolean, background = false) {
    if (!opened || !draft || busy || saveInProgress.current) return;
    saveInProgress.current = true;
    if (!background) setBusy(true);
    setError('');
    try {
      const result = await call('', 'PATCH', {
        id: opened.id, revision: opened.revision, ...(archived === undefined ? draft : { archived }),
      });
      if (archived === undefined && dirty) {
        setVersions(current => [{ ...draftOf(opened), revision: opened.revision, saved_at: opened.updated_at }, ...current].slice(0, 50));
      }
      remember(result.document);
      setOpened(result.document);
      setDraft(current => current && (
        current.title === draft.title && current.body === draft.body && current.notes === draft.notes && current.word_goal === draft.word_goal &&
        current.alignment === draft.alignment
          ? draftOf(result.document) : current
      ));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      saveInProgress.current = false;
      setBusy(false);
    }
  }

  const saveInBackground = useEffectEvent(() => { void save(undefined,true); });
  useEffect(() => {
    if (!autosave || !dirty || busy || error || !draft?.title.trim() || !writable) return;
    const timer = window.setTimeout(() => saveInBackground(),1600);
    return () => window.clearTimeout(timer);
  },[autosave,dirty,busy,error,draft,opened,writable]);

  function close() {
    if (saveInProgress.current) return;
    if (dirty && !window.confirm('Voltar aos documentos e descartar as alterações desta sessão?')) return;
    setOpened(null);
    setDraft(null);
    setError('');
  }

  function download(format: 'md' | 'txt') {
    if (!draft) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([draft.body], { type: format==='md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' }));
    link.href = url;
    link.download = (draft.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'documento') + '.' + format;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importText(file?: File) {
    if (!file || !draft || !writable) return;
    if (file.size>200000 || !/\.(txt|md)$/i.test(file.name)) {
      setError('Escolha um arquivo .txt ou .md com até 50.000 caracteres.');
      return;
    }
    try {
      const body = await file.text();
      if (body.length>50000) throw Error('O texto ultrapassa 50.000 caracteres.');
      setError('');
      setDraft(current => current && { ...current, body });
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

  const words = draft?.body.trim().match(/\S+/g)?.length ?? 0;
  const visible = documents.filter(entry => Boolean(entry.archived) === archive &&
    entry.title.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')));
  const editing = Boolean(opened && draft);
  return (
    <main className={editing
      ? 'nookdocs-studio nookdocs-writing fixed inset-x-0 top-0 z-[100] flex h-dvh flex-col overflow-hidden bg-[var(--ui-bg)] text-[var(--ui-text)]'
      : 'nookdocs-studio min-h-screen bg-[var(--ui-bg)] text-[var(--ui-text)]'} onKeyDown={event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='s' && opened) {
        event.preventDefault();
        if (dirty && draft?.title.trim() && writable) void save();
      }
    }}>
      {!editing && <header className="border-b border-[var(--ui-border)] bg-[var(--ui-surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3 text-xl font-bold tracking-tight">
            <span className="relative grid size-11 place-items-center rounded-lg bg-ui-accent/15 text-ui-accent" aria-hidden="true">
              <Cloud size={36} className="absolute" /><FileText size={17} className="translate-y-1 bg-[var(--ui-surface)]" />
            </span>
            NookDocs
          </div>
          <Link href="/escrever" className={button} onClick={event => {
            if (saveInProgress.current || (dirty && !window.confirm('Sair do editor e descartar as alterações desta sessão?'))) event.preventDefault();
          }}>Voltar ao Nooklie</Link>
        </div>
      </header>}
      <div className={editing ? 'flex min-h-0 flex-1 flex-col' : 'mx-auto max-w-7xl px-4 py-10 sm:px-8'}>
        {error && <p role="alert" className="mb-5 rounded-lg border border-rose-500/55 p-3 text-sm">{error}</p>}
        {opened && draft ? <>
          <header className="flex shrink-0 items-center gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-2 sm:px-4">
            <button type="button" className={button} aria-label="Voltar aos documentos" onClick={close} disabled={busy}>
              <ArrowLeft size={18} aria-hidden="true" /><span className="hidden sm:inline">Documentos</span>
            </button>
            <input aria-label="Título do documento" value={draft.title} maxLength={160} disabled={busy || !writable}
              onChange={event => setDraft(current => current && { ...current, title: event.target.value })}
              className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-2 text-lg font-bold focus-visible:outline-ui-accent sm:text-xl" />
            {writable && <button type="button" className={button} onClick={() => void save()} disabled={busy || !dirty || !draft.title.trim()}>
              {busy ? 'Salvando…' : dirty ? 'Salvar' : 'Salvo'}
            </button>}
          </header>
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-[var(--ui-border)] px-2 py-1.5 sm:px-4 [&>*]:shrink-0">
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
            {opened.access==='owner' && writable && <button type="button" className={button} onClick={() => setPanel(panel === 'sharing' ? null : 'sharing')} aria-pressed={panel === 'sharing'}>
              <Share2 size={16} />Compartilhar</button>}
            {opened.access==='owner' && <button type="button" className={button} onClick={() => void save(!opened.archived)} disabled={busy || dirty}>
              <Archive size={16} />{opened.archived ? 'Desarquivar' : 'Arquivar'}
            </button>}
          </div>
          {panel === 'sharing' && <section className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
            <h2 className="font-semibold">Pessoas com acesso</h2>
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={shareForm}>
              <label className="grid gap-1 text-sm">@ da pessoa<input className={input} name="username" maxLength={31} required /></label>
              <label className="grid gap-1 text-sm">Permissão<select className={input} name="permission">
                <option value="read">Leitura</option><option value="edit">Edição</option>
              </select></label>
              <button className={button}>Conceder acesso</button>
            </form>
            <ul className="mt-3 grid gap-2">{members.map(member => <li key={member.username} className="flex flex-wrap items-center gap-3">
              <span>@{member.username} · {member.permission==='edit' ? 'Edição' : 'Leitura'}</span>
              <button type="button" className={button} onClick={() => void share(member.username,'remove')}>Remover acesso</button>
            </li>)}</ul>
          </section>}
          {panel === 'history' && <section className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
            <h2 className="font-semibold">Versões anteriores</h2>
            {versions.length ? <ul className="mt-2 grid gap-2">{versions.map(version => <li key={version.revision} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ui-border)] py-2">
              <span>{version.title} · {new Date(version.saved_at).toLocaleString('pt-BR')}</span>
              <button className={button} type="button" disabled={busy || !writable} onClick={() => {
                if (dirty && !window.confirm('Substituir a edição atual pela versão selecionada?')) return;
                setDraft(draftOf(version));
              }}>Restaurar como rascunho</button>
            </li>)}</ul> : <p className="mt-2 text-sm text-[var(--ui-muted)]">As versões anteriores aparecem depois da primeira edição salva.</p>}
          </section>}
          {panel === 'notes' && <aside className="grid max-h-[35dvh] shrink-0 gap-3 overflow-y-auto border-b border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
              {writable && <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={autosave} onChange={event => setAutosave(event.target.checked)} /> Salvar automaticamente
              </label>}
              <label className="grid gap-2 text-sm font-semibold">Meta de palavras
                <input className={input} type="number" min={0} max={1000000} value={draft.word_goal} disabled={busy || !writable}
                  onChange={event => setDraft({ ...draft, word_goal: Math.max(0, Math.min(1000000, Math.trunc(Number(event.target.value)))) })} />
              </label>
              {draft.word_goal > 0 && <><progress className="w-full accent-ui-action" aria-label="Progresso da meta"
                value={Math.min(words, draft.word_goal)} max={draft.word_goal} /><p className="text-sm">{words} de {draft.word_goal} palavras</p></>}
              <label className="grid gap-2 text-sm font-semibold">Notas de planejamento
                <textarea className={input} rows={4} maxLength={10000} value={draft.notes} disabled={busy || !writable}
                  onChange={event => setDraft({ ...draft, notes: event.target.value })} placeholder="Personagens, pesquisa e ideias para a próxima cena" />
              </label>
          </aside>}
          <EditorialEditor key={opened.id} label="Manuscrito" value={draft.body} readOnly={busy || !writable}
            expanded alignment={draft.alignment} onAlignmentChange={alignment => setDraft(current => current && { ...current, alignment })}
            onChange={body => setDraft(current => current && { ...current, body })} />
        </> : <>
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Olá, {name}! Vamos escrever o que hoje?</h1>
            <button type="button" className="nook-primary inline-flex items-center gap-2" disabled={busy} onClick={() => void open()}><Plus size={17} />Novo documento</button>
          </div>
          <div className="mb-5 flex flex-wrap gap-3">
            <input className={input + ' max-w-sm'} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por título" aria-label="Buscar por título" />
            <button type="button" className={button} aria-pressed={archive} onClick={() => setArchive(!archive)}>{archive ? 'Mostrar ativos' : 'Mostrar arquivados'}</button>
          </div>
          {loading ? <p role="status">Carregando documentos…</p> : visible.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map(entry => <li key={entry.id}>
              <button type="button" disabled={busy} onClick={() => void open(entry.id)}
                className="flex min-h-24 w-full items-center gap-4 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 text-left hover:border-ui-accent">
                <FileText className="shrink-0 text-ui-accent" size={24} aria-hidden="true" />
                <span className="min-w-0 break-words"><strong className="block">{entry.title}</strong>{entry.access!=='owner' && <span className="mr-2 text-xs text-ui-accent">Compartilhado</span>}
                  <time className="text-sm text-[var(--ui-muted)]" dateTime={entry.updated_at}>{new Date(entry.updated_at).toLocaleDateString('pt-BR')}</time>
                </span>
              </button>
            </li>)}
          </ul> : <p className="text-sm text-[var(--ui-muted)]">{query ? 'Nenhum documento corresponde à busca.' : archive ? 'Nenhum documento arquivado.' : 'Seus documentos vão aparecer aqui.'}</p>}
        </>}
      </div>
    </main>
  );
}
