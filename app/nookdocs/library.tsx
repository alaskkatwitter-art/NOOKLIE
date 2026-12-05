'use client';

import Link from 'next/link';
import { useRef } from 'react';
import {
  Archive, ArrowDown, ArrowLeft, ArrowUp, Check, CloudDownload, FileText, FolderOpen,
  LayoutGrid, List, MoreVertical, NotebookPen, Plus, Search, Settings, Users, X,
} from 'lucide-react';
import type { DocumentCard } from '@/lib/database/d1-nookdocs';
import { nookdocsImage, writingFonts, type WritingFont } from '@/lib/nookdocs-format';

export type LibrarySection = 'documents' | 'offline' | 'shared' | 'archive' | 'settings';
export type LibrarySort = 'recent' | 'updated' | 'title';
const sections = [
  ['documents', 'Todos os documentos', FileText],
  ['offline', 'Documentos offline', CloudDownload],
  ['shared', 'Compartilhados comigo', Users],
  ['archive', 'Arquivados', Archive],
  ['settings', 'Configurações', Settings],
] as const;

export function NookDocsMark({ small = false }: { small?: boolean }) {
  return <span className={small ? 'nookdocs-mark nookdocs-mark-small' : 'nookdocs-mark'} aria-hidden="true">
    <svg viewBox="0 0 32 32" fill="none">
      <path d="M8.5 24V9a2 2 0 0 1 2-2h5.9l3.1 3.1H23a1.5 1.5 0 0 1 1.5 1.5V22a3 3 0 0 1-3 3h-12"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="m12.3 21 1-4.1 6.4-6.4 3.1 3.2-6.4 6.3-4.1 1Z" fill="currentColor" stroke="var(--docs-mark, #a34373)" strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M12 12.6h3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </span>;
}

type Props = {
  name: string;
  section: LibrarySection;
  onSection: (section: LibrarySection) => void;
  query: string;
  onQuery: (query: string) => void;
  sort: LibrarySort;
  onSort: (sort: LibrarySort) => void;
  reverse: boolean;
  onReverse: () => void;
  grid: boolean;
  onGrid: (grid: boolean) => void;
  font: WritingFont;
  onFont: (font: WritingFont) => void;
  autosave: boolean;
  onAutosave: (enabled: boolean) => void;
  documents: DocumentCard[];
  offlineIds: Set<string>;
  loading: boolean;
  busy: boolean;
  offlineBusy: boolean;
  onOpen: (id?: string) => void;
  onArchive: (entry: DocumentCard) => void;
  onOffline: (entry: DocumentCard, remove: boolean) => void;
  message: string;
  error: string;
};

export default function Library(props: Props) {
  const drawer = useRef<HTMLDialogElement>(null);
  const title = sections.find(([id]) => id === props.section)?.[1];

  function choose(section: LibrarySection) {
    drawer.current?.close();
    props.onSection(section);
  }

  return <>
    <header className="nookdocs-bar">
      <div className="nookdocs-bar-inner">
        <button type="button" className="nookdocs-icon" aria-label="Abrir menu do NookDocs" aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}><MoreVertical size={24} /></button>
        <button type="button" className="nookdocs-brand" onClick={() => choose('documents')} aria-label="Página inicial do NookDocs">
          <NookDocsMark /><span>NookDocs</span>
        </button>
        <label className="nookdocs-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={props.query} onChange={event => {
            if (props.section === 'settings') props.onSection('documents');
            props.onQuery(event.target.value);
          }} placeholder="Pesquisar documentos" aria-label="Pesquisar documentos" />
        </label>
        <button type="button" className="nookdocs-avatar" aria-label={'Configurações de ' + props.name}
          onClick={() => choose('settings')}>{[...props.name][0]?.toLocaleUpperCase('pt-BR')}</button>
      </div>
    </header>

    <dialog ref={drawer} className="nookdocs-drawer" aria-labelledby="nookdocs-menu-title" onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="nookdocs-drawer-inner">
        <div className="nookdocs-drawer-head">
          <NookDocsMark /><h2 id="nookdocs-menu-title">NookDocs</h2>
          <button className="nookdocs-icon" type="button" aria-label="Fechar menu" onClick={() => drawer.current?.close()}><X size={21} /></button>
        </div>
        <nav aria-label="Navegação do NookDocs">
          {sections.slice(0, 2).map(([id, label, Icon]) => <button key={id} type="button"
            aria-current={props.section === id ? 'page' : undefined} onClick={() => choose(id)}><Icon size={20} />{label}</button>)}
          <Link prefetch={false} href="/minhas-historias" onClick={() => drawer.current?.close()}>
            <NotebookPen size={20} />Planejamento das obras
          </Link>
          <Link prefetch={false} href="/labs/nookstudio" onClick={() => drawer.current?.close()}>
            <NotebookPen size={20} />NookStudio
          </Link>
          {sections.slice(2).map(([id, label, Icon]) => <button key={id} type="button"
            aria-current={props.section === id ? 'page' : undefined} onClick={() => choose(id)}><Icon size={20} />{label}</button>)}
        </nav>
        <Link href="/escrever" prefetch={false} className="nookdocs-return" onClick={() => drawer.current?.close()}>
          <ArrowLeft size={18} />Voltar ao Nooklie
        </Link>
      </div>
    </dialog>

    <div className="nookdocs-shelf">
      <div className="nookdocs-shelf-heading">
        <h1>{title}</h1>
        {props.section === 'offline' && <a href="/nookdocs-offline.html" className="nookdocs-offline-link">Abrir leitor offline</a>}
      </div>
      {props.error && <p role="alert" className="nookdocs-feedback">{props.error}</p>}
      {props.message && <p role="status" className="nookdocs-feedback">{props.message}</p>}
      {props.section === 'settings' ? <div className="nookdocs-settings">
        <label><span>Salvar automaticamente</span><input type="checkbox" checked={props.autosave}
          onChange={event => props.onAutosave(event.target.checked)} /></label>
        <label><span>Fonte do editor</span><select value={props.font} onChange={event => props.onFont(event.target.value as WritingFont)}>
          {Object.keys(writingFonts).map(font => <option key={font}>{font}</option>)}
        </select></label>
        <p>Preferências salvas neste dispositivo.</p>
      </div> : <>
        <div className="nookdocs-controls">
          <div className="nookdocs-order">
            <select aria-label="Ordenar documentos" value={props.sort} onChange={event => props.onSort(event.target.value as LibrarySort)}>
              <option value="recent">Última abertura</option>
              <option value="updated">Última edição</option>
              <option value="title">Título</option>
            </select>
            <button type="button" className="nookdocs-icon" aria-label="Inverter ordem" aria-pressed={props.reverse} onClick={props.onReverse}>
              {props.reverse ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
            </button>
          </div>
          <div className="nookdocs-view" role="group" aria-label="Visualização dos documentos">
            <button type="button" className="nookdocs-icon" aria-label="Lista" aria-pressed={!props.grid} onClick={() => props.onGrid(false)}><List size={20} /></button>
            <button type="button" className="nookdocs-icon" aria-label="Grade" aria-pressed={props.grid} onClick={() => props.onGrid(true)}><LayoutGrid size={19} /></button>
          </div>
        </div>

        {props.loading && !props.documents.length ? <>
          <p role="status" className="sr-only">Carregando documentos…</p>
          <ul aria-hidden="true" className={props.grid ? 'nookdocs-cards' : 'nookdocs-cards nookdocs-list'}>
            {[1, 2, 3].map(item => <li key={item} className="nookdocs-card">
              <div className="nookdocs-card-open"><span className="nook-skeleton h-4 w-3/5 rounded" /></div>
              <div className="nookdocs-paper"><div className="nook-skeleton mb-3 h-2 w-4/5 rounded" /><div className="nook-skeleton h-2 w-3/5 rounded" /></div>
            </li>)}
          </ul>
        </> : props.documents.length ?
          <ul className={props.grid ? 'nookdocs-cards' : 'nookdocs-cards nookdocs-list'}>
            {props.documents.map(entry => {
              const saved = props.offlineIds.has(entry.id);
              const offline = props.section === 'offline';
              const preview = entry.preview.split('\n').map(line => line.replace(nookdocsImage, '◫ $1')).join('\n').trim();
              const label = <><NookDocsMark small /><span className="nookdocs-card-name">{entry.title}</span></>;
              return <li key={entry.id} className="nookdocs-card">
                {offline ? <a className="nookdocs-card-open" href={'/nookdocs-offline.html?id=' + encodeURIComponent(entry.id)}>{label}</a> :
                  <button className="nookdocs-card-open" type="button" disabled={props.busy} onClick={() => props.onOpen(entry.id)}>{label}</button>}
                <details className="nookdocs-card-menu">
                  <summary aria-label={'Opções de ' + entry.title}><MoreVertical size={20} /></summary>
                  <div>
                    {entry.access === 'owner' && <button type="button" disabled={props.offlineBusy} onClick={event => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      props.onOffline(entry, offline);
                    }}>{offline ? 'Remover cópia offline' : saved ? 'Atualizar cópia offline' : 'Salvar para ler offline'}</button>}
                    {offline ? <button type="button" disabled={props.busy} onClick={() => props.onOpen(entry.id)}>Abrir editor online</button> :
                      entry.access === 'owner' ? <button type="button" disabled={props.busy} onClick={event => {
                        event.currentTarget.closest('details')?.removeAttribute('open');
                        props.onArchive(entry);
                      }}>{entry.archived ? 'Desarquivar' : 'Arquivar documento'}</button> :
                        <span>{entry.access === 'edit' ? 'Compartilhado para edição' : 'Compartilhado para leitura'}</span>}
                  </div>
                </details>
                <div className="nookdocs-paper" aria-hidden="true">
                  {preview && <p>{preview}</p>}
                  {saved && <span className="nookdocs-saved"><Check size={13} /></span>}
                </div>
                <div className="nookdocs-card-info">
                  <time dateTime={entry.updated_at}>{new Date(entry.updated_at).toLocaleDateString('pt-BR')}</time>
                  {saved && <CloudDownload size={14} aria-label="Salvo offline" />}
                  {entry.access !== 'owner' && <Users size={14} aria-label="Compartilhado" />}
                </div>
              </li>;
            })}
          </ul> : <div className="nookdocs-empty">
            <FolderOpen size={32} aria-hidden="true" />
            <p>{props.query ? 'Nenhum documento corresponde à busca.' :
              props.section === 'offline' ? 'Use o menu de um documento para salvar uma cópia de texto neste dispositivo.' :
              props.section === 'archive' ? 'Nenhum documento arquivado.' :
              props.section === 'shared' ? 'Nenhum documento compartilhado com você.' : 'Seus documentos vão aparecer aqui.'}</p>
          </div>}
      </>}
    </div>
    {props.section === 'documents' && <button className="nookdocs-create" type="button" aria-label="Novo documento" title="Novo documento"
      disabled={props.busy} onClick={() => props.onOpen()}><Plus size={30} /></button>}
  </>;
}
