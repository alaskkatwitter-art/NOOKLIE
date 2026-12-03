'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, BookOpen, FlaskConical, Gem, Lightbulb, Mail, NotebookPen } from 'lucide-react';
import { collectibles, experiments, labPaths, suggestionStatuses, type Collection, type Experiment, type HiddenStory, type LabState, type Suggestion, type SuggestionStatus } from '@/lib/community/nooklie-labs';
import { contentMediaUrl } from '@/lib/security/content-media';
import { LabNotice, LoadState, useAction, useLabs } from './data';
import Letters from './Letters';
import Studio from './Studio';

const icons = { hidden: BookOpen, letters: Mail, collection: Gem, studio: NotebookPen };
const publishedStatuses = ['review','planned','building','implemented'] as const;

function Home() {
  const {version,busy,run,notice} = useAction();
  const {data,error} = useLabs<LabState>('view=state',version);
  const [showReviews,setShowReviews] = useState(false);
  const reviews = useLabs<{reviews: {experiment: Experiment; rating: number; body: string; updated_at: string}[]}>(
    showReviews && data?.staff ? 'view=feedback' : '',version);
  if (!data) return <LoadState error={error} />;
  return <>
    <Link className="lab-panel lab-suggestion-link" href="/labs/sugestoes"><Lightbulb size={20} aria-hidden="true" />
      <span><strong>Central de Sugestões</strong><small>Envie uma ideia, vote e acompanhe as decisões da equipe.</small></span></Link>
    <LabNotice notice={notice} />
    <div className="lab-grid">
      {Object.entries(experiments).map(([id, experiment]) => {
        const item = data.experiments.find(row => row.experiment === id);
        if (!item) return null;
        const Icon = icons[item.experiment];
        return <article className="lab-panel lab-experiment" key={id}>
          <Icon size={22} aria-hidden="true" />
          <h2>{experiment.title}</h2>
          <p>{experiment.description}</p>
          {!item.released && <small>{data.pilot ? 'Teste da equipe' : 'Teste pausado'}</small>}
          <div className="lab-actions">
            <button type="button" disabled={busy || (!data.pilot && !item.released)} aria-pressed={Boolean(item.enabled)}
              onClick={() => void run({action:'choose',experiment:id,enabled:!item.enabled},item.enabled ? 'Experimento desativado.' : 'Experimento ativado.')}>
              {item.enabled ? 'Desativar' : 'Ativar teste'}
            </button>
            {Boolean(item.enabled) && <Link className="lab-primary" href={'/labs/' + labPaths[item.experiment]}>Abrir</Link>}
          </div>
          {Boolean(item.enabled) && <details>
            <summary>Avaliar experimento</summary>
            <form key={item.rating + ':' + (item.feedback ?? '')} onSubmit={event => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void run({action:'feedback',experiment:id,rating:Number(form.get('rating')),body:form.get('body')},'Avaliação salva.');
            }}>
              <label>Nota<select name="rating" defaultValue={item.rating ?? 5}>{[5,4,3,2,1].map(value => <option key={value}>{value}</option>)}</select></label>
              <label>Comentários<textarea name="body" maxLength={1000} defaultValue={item.feedback ?? ''} /></label>
              <button disabled={busy}>Salvar avaliação</button>
            </form>
          </details>}
          {data.owner && <label className="lab-check"><input type="checkbox" checked={Boolean(item.released)} disabled={busy}
            onChange={event => void run({action:'release',experiment:id,enabled:event.target.checked},'Disponibilidade atualizada.')} />
            Permitir adesão da comunidade
          </label>}
        </article>;
      })}
    </div>
    {data.staff && <details className="lab-panel" onToggle={event => setShowReviews(event.currentTarget.open)}>
      <summary>Avaliações dos testes</summary>
      {showReviews && (reviews.data ? reviews.data.reviews.length ? <ul className="lab-list">
        {reviews.data.reviews.map((review,index) => <li key={review.updated_at + index}><strong>{experiments[review.experiment].title} · {review.rating}/5</strong>
          {review.body && <p>{review.body}</p>}</li>)}</ul> : <p>Ainda não há avaliações.</p> : <LoadState error={reviews.error} />)}
    </details>}
  </>;
}

function Suggestions() {
  const {version,busy,run,notice} = useAction();
  const [scope,setScope] = useState('public');
  const [page,setPage] = useState(0);
  const [status,setStatus] = useState('');
  const {data,error} = useLabs<{suggestions:Suggestion[];more:boolean;staff:boolean}>(
    new URLSearchParams({view:'suggestions',scope,page:String(page),status}).toString(),version);
  const [formOpen,setFormOpen] = useState(false);
  if (error?.status === 401) return <LoadState error={error} />;
  const publicStatuses = scope === 'public' ? publishedStatuses : Object.keys(suggestionStatuses) as SuggestionStatus[];
  return <>
    <div className="lab-actions" role="group" aria-label="Filtrar sugestões">
      {[['public','Da comunidade'],['mine','Minhas sugestões'],...(data?.staff || scope === 'queue' ? [['queue','Triagem']] : [])].map(([id,label]) =>
        <button key={id} type="button" aria-pressed={scope === id} onClick={() => {setPage(0);setStatus('');setScope(id);}}>{label}</button>)}
      <button type="button" className="lab-primary" aria-expanded={formOpen} onClick={() => setFormOpen(!formOpen)}>Enviar uma ideia</button>
    </div>
    {formOpen && <form className="lab-panel" onSubmit={async event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (await run({action:'suggest',title:fields.get('title'),body:fields.get('body')},'Sugestão enviada para triagem.')) {
        setFormOpen(false); setScope('mine'); setPage(0); setStatus('');
      }
    }}>
      <label>Título<input name="title" required minLength={3} maxLength={100} /></label>
      <label>Descreva sua ideia<textarea name="body" required minLength={10} maxLength={1500} rows={5} /></label>
      <button className="lab-primary" disabled={busy}>Enviar sugestão</button>
    </form>}
    <LabNotice notice={notice} />
    <label className="lab-filter">Status<select value={status} onChange={event => {setStatus(event.target.value);setPage(0);}}>
      <option value="">{scope === 'queue' ? 'Fila de triagem' : 'Todos os status'}</option>
      {publicStatuses.map(value => <option value={value} key={value}>{suggestionStatuses[value]}</option>)}
    </select></label>
    {data ? <>
      {data.suggestions.length ? <ul className="lab-list">
        {data.suggestions.map(item => <li className="lab-panel" key={item.id}>
          <small>{suggestionStatuses[item.status]}</small><h2>{item.title}</h2><p className="lab-pre">{item.body}</p>
          <div className="lab-actions">
            {scope === 'public' && <button type="button" aria-pressed={Boolean(item.voted)} disabled={busy}
              onClick={() => void run({action:'vote',id:item.id,enabled:!item.voted},item.voted ? 'Voto retirado.' : 'Voto registrado.')}>
              {item.voted ? 'Retirar voto' : 'Votar'} · {item.votes}
            </button>}
            {data.staff && scope !== 'mine' && <label>Atualizar status<select value={item.status} disabled={busy}
              onChange={event => void run({action:'classify',id:item.id,status:event.target.value},'Status atualizado.')}>
              {Object.entries(suggestionStatuses).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>}
          </div>
        </li>)}
      </ul> : <p className="lab-panel">Nenhuma sugestão nesta seção.</p>}
      {(page > 0 || data.more) && <nav className="lab-actions" aria-label="Páginas de sugestões">
        <button type="button" disabled={page === 0} onClick={() => setPage(page-1)}>Anterior</button>
        <button type="button" disabled={!data.more} onClick={() => setPage(page+1)}>Próxima</button>
      </nav>}
    </> : <LoadState error={error} />}
  </>;
}

function HiddenStories() {
  const [version,setVersion] = useState(0);
  const {data,error} = useLabs<{stories:HiddenStory[]}>('view=hidden',version);
  if (!data) return <LoadState error={error} />;
  return <>
    <button type="button" onClick={() => setVersion(n => n+1)}>Descobrir outras obras</button>
    {data.stories.length ? <div className="lab-stories">
      {data.stories.map(story => <Link href={'/historia/' + story.id} className="lab-story" key={story.id}>
        {story.cover_url ? /* eslint-disable-next-line @next/next/no-img-element */
          <img src={contentMediaUrl(story.cover_url)} alt="" loading="lazy" /> : <span className="lab-cover"><BookOpen aria-hidden="true" /></span>}
        <strong>{story.title}</strong><small>@{story.username} · {story.rating}</small>
      </Link>)}
    </div> : <p className="lab-panel">Ainda não encontramos obras para mostrar nesta seleção.</p>}
  </>;
}

function CollectionShelf() {
  const {version,busy,run,notice} = useAction();
  const {data,error} = useLabs<Collection>('view=collection',version);
  if (!data) return <LoadState error={error} />;
  return <>
    <LabNotice notice={notice} />
    <div className="lab-grid">{Object.entries(collectibles).map(([id,item]) => {
      const owned = ['linen','cloud','classic'].includes(id) || data.owned.includes(id);
      const kind = id === 'ring' ? 'frame' : id === 'sky' ? 'background' : null;
      return <article key={id} className="lab-panel lab-collectible">
        <span aria-hidden="true">{item.symbol}</span><small>{item.kind}</small><h2>{item.name}</h2>
        {!owned ? <p>{item.goal}</p> : kind ? <button type="button" disabled={busy} aria-pressed={data[kind]}
          onClick={() => void run({action:'appearance',kind,enabled:!data[kind]},'Perfil atualizado.')}>
          {data[kind] ? 'Retirar do perfil' : 'Usar no perfil'}
        </button> : <Link href="/labs/correio">Usar no Correio Literário</Link>}
      </article>;
    })}</div>
    <section className="lab-panel">
      <h2>Meus adesivos</h2>
      {data.stickers.length ? <ul className="lab-sticker-list">{data.stickers.map(sticker => <li key={sticker.id}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={contentMediaUrl(sticker.image_url)} alt="Adesivo salvo" loading="lazy" />
      </li>)}</ul> : <p>Os adesivos que você salvar no Nooklie aparecem aqui.</p>}
    </section>
  </>;
}

export default function Labs({section,document}: {section:'home' | 'suggestions' | Experiment;document?:string}) {
  const title = section === 'home' ? 'Nooklie Labs' : section === 'suggestions' ? 'Central de Sugestões' : experiments[section].title;
  const about = section === 'home' ? 'Ative os experimentos que quiser testar e conte para a equipe como foi.' :
    section === 'suggestions' ? 'Proponha melhorias e acompanhe o que está sendo analisado, planejado e desenvolvido.' : experiments[section].description;
  const Icon = section === 'home' ? FlaskConical : section === 'suggestions' ? Lightbulb : icons[section];
  return <main className="labs-page">
    {section !== 'home' && <nav className="lab-return" aria-label="Navegação da seção">
      <Link href="/labs"><ArrowLeft size={16} aria-hidden="true" /> Nooklie Labs</Link>
      {section === 'studio' && <Link href="/nookdocs">NookDocs</Link>}
      {section === 'letters' && <Link href="/entre-nooks">Entre Nooks</Link>}
      {section === 'hidden' && <Link href="/explorar">Explorar</Link>}
    </nav>}
    <header className="lab-hero"><Icon size={25} aria-hidden="true" /><h1>{title}</h1><p>{about}</p></header>
    {section === 'home' && <Home />}
    {section === 'suggestions' && <Suggestions />}
    {section === 'hidden' && <HiddenStories />}
    {section === 'collection' && <CollectionShelf />}
    {section === 'letters' && <Letters />}
    {section === 'studio' && <Studio initialDocument={document} />}
  </main>;
}
