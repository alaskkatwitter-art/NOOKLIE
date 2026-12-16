'use client';

import { Archive, BookOpen, CheckCircle2, Download, FileCheck2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Chapter, ToolId } from './plan-data';

type Feedback = { reader: string; answer: string; done: boolean };
type Round = { name: string; question: string; chapters: Chapter[]; feedback: Feedback[] };

function saveDownload(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export default function CosmoTools({ tool, chapters }: { tool: ToolId; chapters: Chapter[] }) {
  const [roundName, setRoundName] = useState('Primeira leitura');
  const [question, setQuestion] = useState('Em que momento a história prendeu sua atenção?');
  const [scope, setScope] = useState('all');
  const [round, setRound] = useState<Round>();
  const [reader, setReader] = useState('Beta de teste');
  const [answer, setAnswer] = useState('');
  const [approval, setApproval] = useState({ revision: '', reviewed: false, authorized: false });
  const [title, setTitle] = useState('O mapa de Avelar');
  const [author, setAuthor] = useState('Lia Almeida');
  const [credits, setCredits] = useState('Preparação e revisão • Equipe editorial');
  const [dedication, setDedication] = useState('');
  const [font, setFont] = useState<'serif' | 'sans-serif'>('serif');
  const [cover, setCover] = useState<File>();
  const [coverUrl, setCoverUrl] = useState('');
  const [synopsis, setSynopsis] = useState('Lia encontra um mapa que muda quando a maré sobe.');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const revision = JSON.stringify(chapters.map(({ title, text }) => [title, text]));
  const reviewed = revision === approval.revision && approval.reviewed;
  const authorized = reviewed && approval.authorized;
  const finishedChapters = chapters.filter(chapter => chapter.text.trim());
  const exportable = Boolean(title.trim() && author.trim() && finishedChapters.length);

  useEffect(() => {
    if (!cover) { setCoverUrl(''); return; }
    const url = URL.createObjectURL(cover);
    setCoverUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  function freezeRound() {
    const scopeChapters = scope === 'first' ? chapters.slice(0, 1) : chapters;
    setRound({ name: roundName.trim(), question: question.trim(), chapters: scopeChapters.map(chapter => ({ ...chapter })), feedback: [] });
    setAnswer('');
  }

  function bookForExport() {
    return {
      id: crypto.randomUUID(),
      title: title.trim(),
      author: author.trim(),
      chapters: finishedChapters.map(chapter => ({
        title: chapter.title,
        html: chapter.text.split(/\n\s*\n/).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`).join(''),
      })),
    };
  }

  async function exportEdition(asZip: boolean) {
    if (!exportable || busy) return;
    setBusy(true);
    setFailure('');
    try {
      const { createBookEpub } = await import('@/lib/books/download');
      const epub = await createBookEpub(bookForExport(), { credits, dedication, font, cover });
      if (!asZip) {
        saveDownload(epub, 'prova-nooklie.epub');
        return;
      }
      const { zipSync, strToU8 } = await import('fflate');
      const manifest = [title.trim(), author.trim(), '', synopsis.trim(), '', credits.trim(), '', 'Capítulos', ...finishedChapters.map(chapter => '- ' + chapter.title)].join('\n');
      const report = [
        'Relatório da prévia editorial',
        reviewed ? 'Revisão registrada para esta versão.' : 'Revisão pendente para esta versão.',
        authorized ? 'Aprovação da autoria registrada.' : 'Aprovação da autoria pendente.',
        round && `Rodada ${round.name}. ${round.feedback.filter(item => item.done).length} de ${round.feedback.length} devolutivas resolvidas.`,
      ].filter(Boolean).join('\n');
      const entries: Record<string, Uint8Array> = {
        'prova-nooklie.epub': new Uint8Array(await epub.arrayBuffer()),
        'ficha-editorial.txt': strToU8(manifest),
        'relatorio-de-revisao.txt': strToU8(report),
        'original.txt': strToU8(finishedChapters.map(chapter => `${chapter.title}\n\n${chapter.text}`).join('\n\n')),
      };
      if (cover) entries['capa.' + cover.type.split('/')[1]] = new Uint8Array(await cover.arrayBuffer());
      saveDownload(new Blob([new Uint8Array(zipSync(entries))], { type: 'application/zip' }), 'pacote-editorial-nooklie.zip');
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Não foi possível preparar o arquivo.');
    } finally {
      setBusy(false);
    }
  }

  if (tool === 'beta') return <>
    <p>Congele os capítulos para uma rodada de teste. As edições feitas depois no Sky não alteram a cópia da rodada.</p>
    <form className="plans-fields" onSubmit={event => { event.preventDefault(); if (roundName.trim() && question.trim()) freezeRound(); }}>
      <label>Nome da rodada<input required value={roundName} maxLength={80} onChange={event => setRoundName(event.target.value)} /></label>
      <label>Capítulos<select value={scope} onChange={event => setScope(event.target.value)}>
        <option value="all">Todos os capítulos</option><option value="first">Primeiro capítulo</option>
      </select></label>
      <label>Pergunta para a beta<input required value={question} maxLength={160} onChange={event => setQuestion(event.target.value)} /></label>
      <button type="submit" className="plans-button">{round ? 'Criar outra rodada de teste' : 'Congelar versão para a rodada'}</button>
    </form>
    {round && <div className="plans-proof">
      <h4>{round.name}</h4><p>{round.question}</p>
      {round.chapters.map((chapter, index) => <details key={index}><summary>{chapter.title}</summary><p>{chapter.text || 'Capítulo sem texto'}</p></details>)}
      <form className="plans-fields" onSubmit={event => {
        event.preventDefault();
        if (!reader.trim() || !answer.trim() || round.feedback.length >= 30) return;
        setRound({ ...round, feedback: [...round.feedback, { reader: reader.trim(), answer: answer.trim(), done: false }] });
        setAnswer('');
      }}>
        <label>Leitora de exemplo<input required value={reader} maxLength={80} onChange={event => setReader(event.target.value)} /></label>
        <label>Resposta de exemplo<input required value={answer} maxLength={400} onChange={event => setAnswer(event.target.value)} /></label>
        <button className="plans-button" type="submit">Registrar devolutiva</button>
      </form>
      <ul className="plans-list">{round.feedback.map((item, index) => <li key={index}>
        <div><strong>{item.reader}</strong><small>{item.answer}</small></div>
        <label className="plans-check"><input type="checkbox" checked={item.done} onChange={event => setRound({
          ...round, feedback: round.feedback.map((feedback, position) => position === index ? { ...feedback, done: event.target.checked } : feedback),
        })} /> Resolvida</label>
      </li>)}</ul>
    </div>}
  </>;

  if (tool === 'approval') return <>
    <p>Simule a revisão e a aprovação da autoria para o texto atual. Alterar o manuscrito pede nova revisão.</p>
    {approval.revision && approval.revision !== revision && <p className="plans-notice" role="status">O manuscrito mudou. Revise novamente esta versão.</p>}
    <ul className="plans-list">
      <li><FileCheck2 size={18} aria-hidden="true" /><div><strong>Revisão do texto</strong><small>{reviewed ? 'Concluída' : 'Pendente'}</small></div>
        <button type="button" className="plans-button" disabled={reviewed || !finishedChapters.length}
          onClick={() => setApproval({ revision, reviewed: true, authorized: false })}>Registrar revisão</button></li>
      <li><CheckCircle2 size={18} aria-hidden="true" /><div><strong>Aprovação da autoria</strong><small>{authorized ? 'Aprovada' : 'Pendente'}</small></div>
        <button type="button" className="plans-button" disabled={!reviewed || authorized}
          onClick={() => setApproval({ revision, reviewed: true, authorized: true })}>Aprovar esta versão</button></li>
    </ul>
    {authorized && <p className="plans-notice" role="status">Versão aprovada na simulação.</p>}
  </>;

  if (tool === 'edition') return <>
    <p>Monte uma folha de rosto, confira a prévia e baixe um EPUB de prova com os capítulos que têm texto.</p>
    <div className="plans-fields">
      <label>Título da edição<input value={title} maxLength={160} onChange={event => setTitle(event.target.value)} /></label>
      <label>Autoria<input value={author} maxLength={100} onChange={event => setAuthor(event.target.value)} /></label>
      <label>Créditos<input value={credits} maxLength={180} onChange={event => setCredits(event.target.value)} /></label>
      <label>Dedicatória<input value={dedication} maxLength={240} onChange={event => setDedication(event.target.value)} /></label>
      <label>Tipografia<select value={font} onChange={event => setFont(event.target.value === 'serif' ? 'serif' : 'sans-serif')}>
        <option value="serif">Com serifa</option><option value="sans-serif">Sem serifa</option>
      </select></label>
    </div>
    <div className="plans-actions">
      <label className="plans-button"><Upload size={17} aria-hidden="true" /> Escolher capa de teste
        <input type="file" aria-label="Escolher capa de teste" className="plans-visually-hidden" accept="image/png,image/jpeg,image/webp"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (file.size > 3 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
              setFailure('Use PNG, JPG ou WebP com até 3 MB.');
              return;
            }
            setFailure(''); setCover(file);
          }} />
      </label>
      {cover && <button type="button" className="plans-button" onClick={() => setCover(undefined)}>Remover capa</button>}
      <button type="button" className="plans-button plans-button--primary" disabled={!exportable || busy}
        onClick={() => void exportEdition(false)}><Download size={17} aria-hidden="true" /> {busy ? 'Preparando…' : 'Baixar prova em EPUB'}</button>
    </div>
    {failure && <p role="alert" className="plans-notice">{failure}</p>}
    <div className="plans-proof plans-book" style={{ fontFamily: font }}>
      {coverUrl && <img src={coverUrl} alt="Capa em teste" width={130} height={195} />}
      <BookOpen size={22} aria-hidden="true" />
      <h4>{title || 'Título da edição'}</h4><p>{author}</p><p>{credits}</p>
      {dedication && <p><em>{dedication}</em></p>}
      <ol>{finishedChapters.map((chapter, index) => <li key={index}>{chapter.title}</li>)}</ol>
    </div>
  </>;

  if (tool !== 'handoff') return null;
  return <>
    <p>Baixe um pacote com o original, a prova, a ficha editorial e o estado atual da revisão.</p>
    <label className="plans-field">Sinopse da ficha editorial<textarea rows={3} maxLength={600} value={synopsis} onChange={event => setSynopsis(event.target.value)} /></label>
    <ul className="plans-list">
      <li><BookOpen size={17} aria-hidden="true" /><div><strong>{title || 'Título da edição'}</strong><small>{finishedChapters.length} capítulos com texto · {cover ? 'Capa incluída' : 'Sem capa anexada'}</small></div></li>
      <li><FileCheck2 size={17} aria-hidden="true" /><div><strong>Relatório editorial</strong><small>{authorized ? 'Aprovação registrada' : 'Aprovação pendente'}</small></div></li>
    </ul>
    <button type="button" className="plans-button plans-button--primary" disabled={!exportable || busy}
      onClick={() => void exportEdition(true)}><Archive size={17} aria-hidden="true" /> {busy ? 'Preparando…' : 'Baixar pacote editorial'}</button>
    {failure && <p role="alert" className="plans-notice">{failure}</p>}
  </>;
}
