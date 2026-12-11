'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlignJustify, SpellCheck, Bold, Eye, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Maximize2, Minus, Quote, Search, X } from 'lucide-react';
import EditorialDocument from './EditorialDocument';
import { nookdocsImage, writingFonts, type WritingFont } from '@/lib/nookdocs-format';

const NookDocsSpelling = lazy(() => import('./NookDocsSpelling'));

const tools = [
  { label: 'Negrito', icon: Bold, before: '**', after: '**', sample: 'texto' },
  { label: 'Itálico', icon: Italic, before: '*', after: '*', sample: 'texto' },
  { label: 'Título de seção', icon: Heading2, before: '## ', sample: 'Título', block: true },
  { label: 'Subtítulo', icon: Heading3, before: '### ', sample: 'Subtítulo', block: true },
  { label: 'Lista', icon: List, before: '- ', sample: 'Item', block: true },
  { label: 'Lista numerada', icon: ListOrdered, before: '1. ', sample: 'Item', block: true },
  { label: 'Citação', icon: Quote, before: '> ', sample: 'Citação', block: true },
  { label: 'Link', icon: Link2, before: '[', after: '](https://)', sample: 'Texto do link' },
  { label: 'Separador', icon: Minus, before: '---', sample: '', block: true },
];

const toolStyle = 'inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg px-2 text-sm hover:bg-ui-accent/10 aria-pressed:bg-ui-accent/15';
const fieldStyle = 'min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-bg)] p-2';


export default function EditorialEditor({ label, value, onChange, readOnly = false, maxLength = 50000,
  expanded = false, alignment = 'left', onAlignmentChange, font, onFontChange, uploadImage, showImages = false, spelling = false, distractionFree = false, onComment, selectedExcerpt }: {
  spelling?: boolean;
  distractionFree?: boolean;
  onComment?: (excerpt: string, start: number) => void;
  selectedExcerpt?: { start: number; end: number } | null;
  label: string; value: string; onChange: (text: string) => void; readOnly?: boolean; maxLength?: number;
  font?: WritingFont; onFontChange?: (font: WritingFont) => void;
  uploadImage?: (file: File) => Promise<string>; showImages?: boolean;
  expanded?: boolean; alignment?: 'left' | 'justify'; onAlignmentChange?: (value: 'left' | 'justify') => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [spellOpen, setSpellOpen] = useState(false);
  const [preview, setPreview] = useState(readOnly);
  useEffect(() => {
    if (!selectedExcerpt || preview) return;
    const field = input.current;
    field?.focus();
    field?.setSelectionRange(selectedExcerpt.start,selectedExcerpt.end);
  }, [preview,selectedExcerpt]);
  const [focus, setFocus] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const [imageStatus, setImageStatus] = useState('');
  const imageInput = useRef<HTMLInputElement>(null);
  const imageSelection = useRef(0);
  const words = value.trim().match(/\S+/g)?.length ?? 0;
  const headings = [...value.matchAll(/^#{2,3} (.+)$/gm)].slice(0,100);

  function goToHeading(position: number, length: number) {
    const element = input.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(position, position + length);
  }

  function nextMatch() {
    const element = input.current;
    if (!element || !query) return;
    const start = value.indexOf(query, element.selectionEnd);
    const position = start < 0 ? value.indexOf(query) : start;
    setStatus(position === -1 ? 'Nenhuma ocorrência.' : 'Ocorrência selecionada.');
    if (position !== -1) {
      element.focus();
      element.setSelectionRange(position, position + query.length);
    }
  }

  function replaceMatches() {
    if (!query) return;
    const chunks = value.split(query);
    if (chunks.length === 1) { setStatus('Nenhuma ocorrência.'); return; }
    const next = chunks.join(replacement);
    if (next.length > maxLength) { setStatus('O resultado ultrapassa o limite do documento.'); return; }
    onChange(next);
    setStatus(`${chunks.length - 1} ocorrência(s) substituída(s).`);
  }

  function insert(tool: typeof tools[number]) {
    const element = input.current;
    if (!element) return;
    const { selectionStart: start, selectionEnd: end } = element;
    const leading = tool.block && start > 0 && value[start - 1] !== '\n' ? '\n' : '';
    const trailing = tool.block && value[end] !== '\n' ? '\n' : '';
    const content = value.slice(start, end) || tool.sample;
    const prefix = leading + tool.before;
    const next = value.slice(0, start) + prefix + content + (tool.after ?? '') + trailing + value.slice(end);
    if (next.length > maxLength) return;
    onChange(next);
    element.focus();
    requestAnimationFrame(() => element.setSelectionRange(start + prefix.length, start + prefix.length + content.length));
  }

  async function insertImage(file: File) {
    if (!uploadImage || !input.current) return;
    const position = imageSelection.current;
    const name = file.name.replace(/[\[\]\r\n]/g, '').replace(/\.[^.]+$/, '').slice(0, 100) || 'Imagem';
    setUploading(true);
    setImageStatus('');
    try {
      const url = await uploadImage(file);
      const marker = '![' + name + '](' + url + ')';
      const element = input.current;
      if (!element || !nookdocsImage.test(marker)) return;
      const current = element.value;
      const prefix = position > 0 && current[position - 1] !== '\n' ? '\n' : '';
      const suffix = current[position] === '\n' ? '' : '\n';
      const inserted = prefix + marker + suffix;
      if (current.length + inserted.length > maxLength) throw Error('A imagem ultrapassa o limite do documento.');
      onChange(current.slice(0, position) + inserted + current.slice(position));
      setImageStatus('Imagem adicionada. Abra a prévia para visualizar.');
      element.focus();
      requestAnimationFrame(() => element.setSelectionRange(position + inserted.length, position + inserted.length));
    } catch (failure) {
      setImageStatus((failure as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return <section aria-label={label} onKeyDown={event => { if (event.key === 'Escape' && focus) setFocus(false); }}
    className={focus
      ? 'fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-[var(--ui-bg)] p-4 text-[var(--ui-text)] sm:p-8'
      : expanded
        ? 'flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--ui-surface)] text-[var(--ui-text)]'
        : 'overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] text-[var(--ui-text)]'}>
    <div hidden={distractionFree} className={distractionFree ? 'hidden' : 'flex shrink-0 flex-wrap items-center justify-between gap-2 border-[var(--ui-border)] p-2 ' +
        (expanded ? 'order-1 border-t sm:order-none sm:border-t-0 sm:border-b' : 'border-b')}>
      {!expanded && <strong className="px-2 text-sm">{label}</strong>}
      <div className={expanded ? 'flex min-w-0 items-center gap-1 overflow-x-auto [&>button]:shrink-0' : 'flex flex-wrap items-center gap-1'} aria-label="Ferramentas do editor" role="group">
        {onFontChange && <select aria-label="Fonte do texto" title="Fonte do texto"
          className={fieldStyle + ' min-h-10 max-w-36 shrink-0 text-sm'} value={font}
          onChange={event => onFontChange(event.target.value as WritingFont)}>
          {Object.keys(writingFonts).map(name => <option key={name} value={name}>{name === 'Padrão' ? 'Fonte padrão' : name}</option>)}
        </select>}
        {uploadImage && !preview && !readOnly && <button type="button" className={toolStyle}
          disabled={uploading} title="Adicionar imagem" aria-label="Adicionar imagem"
          onMouseDown={event => event.preventDefault()} onClick={() => {
            imageSelection.current = input.current?.selectionEnd ?? value.length;
            imageInput.current?.click();
          }}><ImagePlus size={17} aria-hidden="true" /></button>}
        {!readOnly && !uploading && !preview && tools.map(tool => <button className={toolStyle} key={tool.label} type="button"
          title={tool.label} aria-label={tool.label} onMouseDown={event => event.preventDefault()} onClick={() => insert(tool)}>
          <tool.icon size={17} aria-hidden="true" />
        </button>)}
        {!readOnly && onAlignmentChange && <button type="button" className={toolStyle} title="Justificar texto"
          aria-label="Justificar texto" aria-pressed={alignment === 'justify'}
          onClick={() => onAlignmentChange(alignment === 'justify' ? 'left' : 'justify')}>
          <AlignJustify size={17} aria-hidden="true" />
        </button>}
        {!preview && <button type="button" className={toolStyle} title="Localizar e substituir" aria-label="Localizar e substituir"
          aria-pressed={search} onClick={() => { setStatus(''); setSearch(!search); }}><Search size={17} aria-hidden="true" /></button>}
        <button type="button" className={toolStyle} aria-pressed={preview} disabled={uploading} onClick={() => setPreview(!preview)}>
          <Eye size={17} aria-hidden="true" />{preview ? 'Texto' : 'Prévia'}
        </button>
        {!expanded && <button type="button" className={toolStyle} aria-label={focus ? 'Fechar modo foco' : 'Modo foco'}
          title={focus ? 'Fechar modo foco' : 'Modo foco'} aria-pressed={focus} onClick={() => setFocus(!focus)}>
          {focus ? <X size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
        </button>}
      </div>
    </div>
    {uploadImage && <input type="file" ref={imageInput} hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) void insertImage(file);
    }} />}
    {(uploading || imageStatus) && <p role="status" className="shrink-0 px-4 py-1 text-xs text-[var(--ui-muted)]">
      {uploading ? 'Enviando imagem…' : imageStatus}
    </p>}
    {!distractionFree && !preview && headings.length > 0 && <label className="flex items-center gap-2 border-b border-[var(--ui-border)] p-2 text-sm">
      Estrutura
      <select className={fieldStyle + ' max-w-full'} value="" onChange={event => {
        const heading = headings[Number(event.target.value)];
        if (heading && event.target.value) goToHeading(heading.index,heading[0].length);
      }}><option value="">Ir para uma seção</option>
        {headings.map((heading,index) => <option key={heading.index} value={index}>{heading[1]}</option>)}
      </select>
    </label>}
    {!distractionFree && search && !preview && <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ui-border)] p-2 text-sm">
      <input className={fieldStyle} aria-label="Localizar" placeholder="Localizar" value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); nextMatch(); } }} />
      <button className={toolStyle} type="button" onClick={nextMatch} disabled={!query}>Próxima ocorrência</button>
      {!readOnly && <><input className={fieldStyle} aria-label="Substituir por" placeholder="Substituir por" value={replacement}
        onChange={event => setReplacement(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
        <button className={toolStyle} type="button" onClick={replaceMatches} disabled={!query}>Substituir tudo</button></>}
      {status && <span role="status" className="text-[var(--ui-muted)]">{status}</span>}
    </div>}
    {!distractionFree && spelling && !readOnly && !preview && <div className="flex flex-wrap border-b border-[var(--ui-border)]">
      <button className={toolStyle} type="button" aria-pressed={spellOpen} onClick={() => setSpellOpen(current => !current)}>
        <SpellCheck size={16} aria-hidden="true" /> Sugestões de correção
      </button>
    </div>}
    {!distractionFree && spelling && !readOnly && !preview && spellOpen && <Suspense fallback={<p className="p-3 text-sm">Abrindo corretor…</p>}>
      <NookDocsSpelling value={value} onReplace={(start,word,replacement) => {
        if (value.slice(start,start+word.length) !== word) return;
        const next = value.slice(0,start) + replacement + value.slice(start+word.length);
        if (next.length > maxLength) return;
        onChange(next);
        requestAnimationFrame(() => {
          input.current?.focus();
          input.current?.setSelectionRange(start,start+replacement.length);
        });
      }} />
    </Suspense>}
    {!distractionFree && onComment && !preview && <button className={toolStyle + ' self-start'} type="button" onMouseDown={event => event.preventDefault()}
      onClick={() => { const field = input.current; if (field) onComment(field.value.slice(field.selectionStart,field.selectionEnd),field.selectionStart); }}>
      Comentar seleção
    </button>}
    {preview ? <div style={{ textAlign: alignment, fontFamily: font ? writingFonts[font] : undefined }} className={expanded
      ? 'min-h-0 w-full flex-1 overflow-y-auto px-4 py-5 sm:px-10 lg:px-16'
      : 'mx-auto min-h-72 w-full max-w-3xl flex-1 p-5 sm:p-8'}>{value
      ? <EditorialDocument text={value} images={showImages} /> : <p className="text-[var(--ui-muted)]">O documento está vazio.</p>}</div>
      : <textarea ref={input} aria-label={label} value={value} readOnly={readOnly || uploading} maxLength={maxLength}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (readOnly || uploading || !(event.metaKey || event.ctrlKey)) return;
          const tool = ({ b: tools[0], i: tools[1] })[event.key.toLowerCase()];
          if (!tool) return;
          event.preventDefault();
          insert(tool);
        }}
        style={{ textAlign: alignment, fontFamily: font ? writingFonts[font] : undefined }}
        className={expanded
          ? 'block min-h-0 w-full flex-1 resize-none bg-transparent px-4 py-5 text-base leading-8 outline-none sm:px-10 sm:text-lg lg:px-16'
          : 'block min-h-72 w-full flex-1 resize-y bg-transparent p-4 leading-7 sm:p-6'} lang="pt-BR" spellCheck={!readOnly} />}
    <p className={'shrink-0 border-t border-[var(--ui-border)] px-4 py-2 text-xs text-[var(--ui-muted)] ' + (expanded ? 'order-2 sm:order-none' : '')}>{words.toLocaleString('pt-BR')} palavras · {value.length.toLocaleString('pt-BR')} caracteres</p>
  </section>;
}
