'use client';

import { Bookmark, BookOpen, Check, Search } from 'lucide-react';
import { useState } from 'react';
import { normalized, type ToolId } from './plan-data';

const stories = [
  { id: 'mapa', title: 'O mapa de Avelar', tag: 'Fantasia', count: 12, progress: 4, complete: false, ai: false },
  { id: 'mare', title: 'Depois da maré', tag: 'Romance', count: 8, progress: 0, complete: true, ai: false },
  { id: 'sabado', title: 'A biblioteca de sábado', tag: 'Romance', count: 5, progress: 2, complete: true, ai: true },
  { id: 'noite', title: 'Quando a noite acende', tag: 'Mistério', count: 21, progress: 0, complete: false, ai: false },
];

const notes = [
  { source: 'O mapa de Avelar · capítulo 1', line: 'Talvez o mapa também saiba mentir.', note: 'Lembrar da ponte e do mapa da Lia.' },
  { source: 'Depois da maré · capítulo 3', line: 'O mar voltava sempre de algum lugar.', note: 'Uma das minhas cenas favoritas.' },
  { source: 'A biblioteca de sábado · capítulo 2', line: 'Guardava as tardes entre as páginas.', note: 'Trecho sobre livros e memória.' },
];

function StoryList({ rows }: { rows: typeof stories }) {
  if (!rows.length) return <p role="status">Nenhuma história corresponde à seleção.</p>;
  return <ul className="plans-list">{rows.map(story => <li key={story.id}>
    <BookOpen size={19} aria-hidden="true" />
    <div><strong>{story.title}</strong><small>{story.tag} · {story.count} capítulos</small></div>
    <span className="plans-tag">{story.complete ? 'Concluída' : 'Em andamento'}</span>
  </li>)}</ul>;
}

export default function CloudTools({ tool }: { tool: ToolId }) {
  const [query, setQuery] = useState('');
  const [complete, setComplete] = useState(false);
  const [excludeAi, setExcludeAi] = useState(false);
  const [additional, setAdditional] = useState(false);
  const [saved, setSaved] = useState<{ query: string; complete: boolean; excludeAi: boolean }>();
  const [shelf, setShelf] = useState('retomar');
  const [noteQuery, setNoteQuery] = useState('');
  const [storyId, setStoryId] = useState(stories[0].id);
  const [cadence, setCadence] = useState('three');
  const [alertConfig, setAlertConfig] = useState({ storyId: stories[0].id, cadence: 'three' });
  const [received, setReceived] = useState(false);
  const [updates, setUpdates] = useState(0);
  const [finished, setFinished] = useState(false);
  const catalog = additional ? [...stories, { id: 'vidro', title: 'As flores de vidro', tag: 'Romance', count: 7, progress: 0, complete: true, ai: false }] : stories;
  const matches = (story: typeof stories[number], filters: { query: string; complete: boolean; excludeAi: boolean }) =>
    normalized(story.title + ' ' + story.tag).includes(normalized(filters.query)) &&
      (!filters.complete || story.complete) && (!filters.excludeAi || !story.ai);
  const alertStory = stories.find(story => story.id === alertConfig.storyId)!;
  const noticeDue = alertConfig.cadence === 'three' ? updates >= 3 : finished;

  if (tool === 'radar') return <>
    <p>Salve uma busca e veja o que acontece quando uma história nova corresponde aos filtros.</p>
    <div className="plans-fields">
      <label>Assunto, gênero ou título<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ex.: romance" maxLength={80} /></label>
      <label className="plans-check"><input type="checkbox" checked={complete} onChange={event => setComplete(event.target.checked)} /> Só concluídas</label>
      <label className="plans-check"><input type="checkbox" checked={excludeAi} onChange={event => setExcludeAi(event.target.checked)} /> Ocultar histórias sinalizadas por IA</label>
    </div>
    <div className="plans-actions">
      <button className="plans-button" type="button" onClick={() => setSaved({ query, complete, excludeAi })}><Bookmark size={16} aria-hidden="true" /> Salvar busca</button>
      <button className="plans-button" type="button" disabled={additional} onClick={() => setAdditional(true)}>Simular obra nova</button>
    </div>
    {saved && <p className="plans-notice" role="status">Busca salva: {saved.query || 'todas as histórias'}. {additional && (matches(catalog[catalog.length - 1], saved) ? 'O radar encontrou uma nova obra.' : 'A nova obra ficou fora da busca salva.')}</p>}
    <StoryList rows={catalog.filter(story => matches(story, { query, complete, excludeAi }))} />
  </>;

  if (tool === 'shelves') return <>
    <p>Troque a regra e veja a própria estante selecionar as histórias.</p>
    <label className="plans-field">Regra da estante<select value={shelf} onChange={event => setShelf(event.target.value)}>
      <option value="retomar">Retomar leituras iniciadas</option>
      <option value="short">Concluídas curtas, até 10 capítulos</option>
      <option value="unread">Concluídas que ainda não comecei</option>
    </select></label>
    <StoryList rows={catalog.filter(story => shelf === 'retomar' ? story.progress > 0 && story.progress < story.count : story.complete &&
      (shelf === 'short' ? story.count <= 10 : story.progress === 0))} />
  </>;

  if (tool === 'journal') {
    const shown = notes.filter(note => normalized(`${note.source} ${note.line} ${note.note}`).includes(normalized(noteQuery)));
    return <>
      <p>Busque em grifos e notas de várias histórias de uma vez.</p>
      <label className="plans-field">Buscar em grifos e notas<input type="search" value={noteQuery} onChange={event => setNoteQuery(event.target.value)} placeholder="Ex.: ponte" maxLength={80} /></label>
      <ul className="plans-list">{shown.map(note => <li key={note.source}>
        <Search size={17} aria-hidden="true" /><div><strong>{note.source}</strong><blockquote>“{note.line}”</blockquote><small>{note.note}</small></div>
      </li>)}</ul>
      {!shown.length && <p role="status">Nenhum trecho encontrado.</p>}
    </>;
  }

  if (tool !== 'alerts') return null;
  return <>
    <p>Escolha o que deve gerar um aviso para uma obra e simule a próxima atualização.</p>
    <div className="plans-fields">
      <label>Obra<select value={storyId} onChange={event => setStoryId(event.target.value)}>{stories.filter(story => !story.complete).map(story =>
        <option key={story.id} value={story.id}>{story.title}</option>)}</select></label>
      <label>Quando avisar<select value={cadence} onChange={event => setCadence(event.target.value)}>
        <option value="three">A cada três capítulos</option><option value="complete">Quando for concluída</option>
      </select></label>
    </div>
    <div className="plans-actions">
      <button type="button" className="plans-button" onClick={() => {
        setAlertConfig({ storyId, cadence }); setUpdates(0); setFinished(false); setReceived(true);
      }}><Check size={16} aria-hidden="true" /> Salvar preferência</button>
      <button type="button" className="plans-button" disabled={!received || updates >= 3} onClick={() => setUpdates(value => value + 1)}>Simular capítulo novo</button>
      <button type="button" className="plans-button" disabled={!received || finished} onClick={() => setFinished(true)}>Simular conclusão</button>
    </div>
    {received && <p className="plans-notice" role="status">{noticeDue ? `Aviso de teste gerado para ${alertStory.title}.` : `${updates} capítulos novos desde a última leitura. Aguardando a condição escolhida.`}</p>}
  </>;
}
