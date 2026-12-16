'use client';

import { CheckCircle2, CircleAlert, FileUp, Replace, Upload } from 'lucide-react';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { normalized, sampleManuscript, splitManuscript, type Chapter, type ToolId } from './plan-data';

const maxTextLength = 80_000;
const cohortData = {
  'Últimos 7 dias': [120, 86, 59, 42],
  'Últimos 30 dias': [380, 291, 212, 165],
};

export default function SkyTools({ tool, chapters, setChapters }: {
  tool: ToolId;
  chapters: Chapter[];
  setChapters: Dispatch<SetStateAction<Chapter[]>>;
}) {
  const [manuscript, setManuscript] = useState(sampleManuscript);
  const [preview, setPreview] = useState<Chapter[]>([]);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [importing, setImporting] = useState(false);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [preferred, setPreferred] = useState('Avelar');
  const [variant, setVariant] = useState('Avellar');
  const [rules, setRules] = useState([{ preferred: 'Avelar', variant: 'Avellar' }]);
  const [cohort, setCohort] = useState<keyof typeof cohortData>('Últimos 7 dias');
  const [view, setView] = useState('readers');
  const activeChapterIndex = Math.min(chapterIndex, chapters.length - 1);
  const lookup = find.trim();
  const occurrences = (chapter: Chapter) => lookup ? chapter.text.split(lookup).length - 1 : 0;
  const total = chapters.reduce((sum, chapter) => sum + occurrences(chapter), 0);

  async function readFile(file: File) {
    setFailure('');
    setMessage('');
    setImporting(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Selecione um arquivo de até 5 MB.');
      let value = '';
      if (/\.docx$/i.test(file.name)) {
        const { importChapter } = await import('@/lib/books/import-chapter');
        const draft = await importChapter(file, 0);
        const template = document.createElement('template');
        template.innerHTML = draft.html;
        value = Array.from(template.content.childNodes).map(node => node.textContent ?? '').join('\n\n');
      } else if (/\.(txt|md)$/i.test(file.name)) {
        value = await file.text();
      } else {
        throw new Error('Escolha um arquivo DOCX, TXT ou MD.');
      }
      if (!value.trim() || value.length > maxTextLength) throw new Error('O teste aceita até 80 mil caracteres de texto.');
      setManuscript(value);
      setPreview([]);
      setMessage('Texto carregado. Gere a prévia para conferir a divisão.');
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Não foi possível abrir o arquivo.');
    } finally {
      setImporting(false);
    }
  }

  function prepareImport() {
    const proposed = splitManuscript(manuscript);
    setMessage('');
    setFailure('');
    if (!proposed.length || proposed.length > 50) {
      setPreview([]);
      setFailure('O teste aceita de 1 a 50 capítulos por arquivo.');
      return;
    }
    setPreview(proposed);
  }

  function replaceOccurrences(index?: number) {
    if (!total) return;
    const revised = chapters.map((chapter, position) =>
      index === undefined || index === position ? { ...chapter, text: chapter.text.split(lookup).join(replacement) } : chapter);
    if (revised.some(chapter => chapter.text.length > maxTextLength)) {
      setMessage('A substituição deixaria um capítulo com mais de 80 mil caracteres.');
      return;
    }
    setChapters(revised);
    setMessage(index === undefined ? 'Alterações aplicadas aos capítulos da prévia.' : 'Alterações aplicadas a este capítulo da prévia.');
  }

  if (tool === 'import') return <>
    <p>Use o manuscrito de exemplo ou abra um DOCX, TXT ou MD. Os títulos “Capítulo 1”, “Prólogo” e “Epílogo” marcam as divisões.</p>
    <div className="plans-actions">
      <label className="plans-button"><Upload size={16} aria-hidden="true" /> Abrir manuscrito
        <input className="plans-visually-hidden" type="file" aria-label="Abrir manuscrito" accept=".docx,.txt,.md" disabled={importing}
          onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file); event.target.value = ''; }} />
      </label>
      <button type="button" className="plans-button" onClick={() => { setManuscript(sampleManuscript); setPreview([]); setFailure(''); setMessage(''); }}>Carregar exemplo</button>
    </div>
    <label className="plans-field">Texto do manuscrito<textarea rows={8} value={manuscript} maxLength={maxTextLength}
      onChange={event => { setManuscript(event.target.value); setPreview([]); }} /></label>
    <div className="plans-actions">
      <button type="button" className="plans-button plans-button--primary" disabled={importing} onClick={prepareImport}>
        <FileUp size={16} aria-hidden="true" /> {importing ? 'Abrindo…' : 'Prévia da divisão'}
      </button>
      {!!preview.length && <button type="button" className="plans-button" onClick={() => {
        setChapters(preview); setChapterIndex(0); setPreview([]); setMessage('Os capítulos já estão disponíveis nas outras ferramentas do teste.');
      }}>Usar estes capítulos no teste</button>}
    </div>
    {failure && <p role="alert" className="plans-notice">{failure}</p>}
    {message && <p role="status" className="plans-notice">{message}</p>}
    {!!preview.length && <ul className="plans-list">{preview.map((chapter, index) =>
      <li key={index}><div><strong>{chapter.title}</strong><small>{chapter.text ? chapter.text.slice(0, 100) : 'Capítulo vazio'}</small></div></li>)}</ul>}
  </>;

  if (tool === 'review') return <>
    <p>Ajuste o texto de um capítulo ou corrija uma palavra em toda a obra da prévia.</p>
    <label className="plans-field">Capítulo<select value={activeChapterIndex} onChange={event => setChapterIndex(Number(event.target.value))}>
      {chapters.map((chapter, index) => <option key={index} value={index}>{chapter.title}</option>)}
    </select></label>
    <label className="plans-field">Texto do capítulo<textarea value={chapters[activeChapterIndex]?.text ?? ''} rows={5} maxLength={maxTextLength}
      onChange={event => setChapters(current => current.map((chapter, index) => index === activeChapterIndex ? { ...chapter, text: event.target.value } : chapter))} /></label>
    <div className="plans-fields">
      <label>Localizar<input value={find} maxLength={100} onChange={event => { setFind(event.target.value); setMessage(''); }} placeholder="Ex.: Avellar" /></label>
      <label>Substituir por<input value={replacement} maxLength={100} onChange={event => setReplacement(event.target.value)} placeholder="Ex.: Avelar" /></label>
    </div>
    {lookup && <p role="status">{total} {total === 1 ? 'ocorrência' : 'ocorrências'} na obra. {chapters.map(chapter => occurrences(chapter) ? `${chapter.title} (${occurrences(chapter)})` : '').filter(Boolean).join(' · ')}</p>}
    <div className="plans-actions">
      <button className="plans-button" type="button" disabled={!occurrences(chapters[activeChapterIndex])} onClick={() => replaceOccurrences(activeChapterIndex)}><Replace size={16} aria-hidden="true" /> Substituir neste capítulo</button>
      <button className="plans-button" type="button" disabled={!total} onClick={() => replaceOccurrences()}>Substituir em toda a obra</button>
    </div>
    {message && <p className="plans-notice" role="status">{message}</p>}
  </>;

  if (tool === 'style') {
    const deviations = rules.flatMap(rule => chapters.filter(chapter => normalized(chapter.text).includes(normalized(rule.variant)))
      .map(chapter => ({ ...rule, chapter: chapter.title })));
    return <>
      <p>Cadastre grafias preferidas e encontre inconsistências no texto em edição.</p>
      <form className="plans-fields" onSubmit={event => {
        event.preventDefault();
        if (!preferred.trim() || !variant.trim() || normalized(preferred) === normalized(variant)) return;
        setRules(current => [...current.filter(rule => normalized(rule.variant) !== normalized(variant)), { preferred: preferred.trim(), variant: variant.trim() }].slice(-30));
      }}>
        <label>Grafia preferida<input required value={preferred} onChange={event => setPreferred(event.target.value)} maxLength={80} /></label>
        <label>Grafia a sinalizar<input required value={variant} onChange={event => setVariant(event.target.value)} maxLength={80} /></label>
        <button type="submit" className="plans-button">Salvar regra</button>
      </form>
      <div className="plans-inline-list">{rules.map(rule => <button className="plans-tag" type="button" key={rule.variant}
        aria-label={`Remover regra ${rule.variant}`} onClick={() => setRules(current => current.filter(item => item.variant !== rule.variant))}>
        {rule.variant} → {rule.preferred} ×</button>)}</div>
      <ul className="plans-list">{deviations.map((item, index) => <li key={index}><CircleAlert size={17} aria-hidden="true" />
        <div><strong>{item.variant} → {item.preferred}</strong><small>{item.chapter}</small></div></li>)}</ul>
      {!deviations.length && <p role="status">As regras cadastradas não encontraram divergências.</p>}
    </>;
  }

  if (tool === 'release') {
    const issues = chapters.flatMap((chapter, index) => [
      !chapter.text.trim() ? `${chapter.title} está vazio.` : '',
      chapters.slice(0, index).some(other => normalized(other.title) === normalized(chapter.title)) ? `${chapter.title} aparece mais de uma vez.` : '',
      chapter.date && chapters.slice(0, index).some(other => other.date === chapter.date) ? `${chapter.title} está no mesmo dia de outro capítulo.` : '',
    ]).filter(Boolean);
    return <>
      <p>Simule a agenda e confira o que precisa de revisão antes de publicar.</p>
      <div className="plans-list">{chapters.map((chapter, index) => <label className="plans-release-row" key={index}>{chapter.title}
        <input aria-label={`Data de ${chapter.title}`} type="date" value={chapter.date} onChange={event => setChapters(current => current.map((item, position) =>
          position === index ? { ...item, date: event.target.value } : item))} /></label>)}</div>
      {issues.length ? <ul className="plans-list">{issues.map((issue, index) => <li key={index}><CircleAlert size={17} aria-hidden="true" />{issue}</li>)}</ul>
        : <p className="plans-notice"><CheckCircle2 size={17} aria-hidden="true" /> Conferência concluída. A agenda da prévia está pronta.</p>}
    </>;
  }

  if (tool !== 'analytics') return null;
  const counts = cohortData[cohort];
  return <>
    <p>Veja a passagem entre capítulos com dados fictícios de uma mesma obra.</p>
    <div className="plans-fields">
      <label>Período<select value={cohort} onChange={event => setCohort(event.target.value as keyof typeof cohortData)}>
        {Object.keys(cohortData).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Exibir<select value={view} onChange={event => setView(event.target.value)}><option value="readers">Leitoras</option><option value="percent">Percentual do início</option></select></label>
    </div>
    <ul className="plans-metrics">{counts.map((count, index) => <li key={index}>
      <div><strong>Capítulo {index + 1}</strong><span>{view === 'readers' ? count : Math.round(count / counts[0] * 100) + '%'}</span></div>
      <progress aria-label={`Leitoras que chegaram ao capítulo ${index + 1}`} value={count} max={counts[0]} />
    </li>)}</ul>
  </>;
}
