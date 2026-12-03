'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CalendarDays, Fingerprint, Image, Network, Plus } from 'lucide-react';
import { cardKinds, type CardKind, type StudioCard, type StudioDocument } from '@/lib/community/nooklie-labs';
import { LabNotice, LoadState, mutate, useAction, useLabs } from './data';

const icons = { character: Fingerprint, relationship: Network, event: CalendarDays, inspiration: Image };
const date = new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeZone:'UTC'});

function FamilyTree({cards}: {cards:StudioCard[]}) {
  const people = new Map(cards.filter(card => card.kind === 'character').map(card => [card.id,card.title]));
  const parents = cards.filter(card => card.relationship === 'parent' && card.source_id && card.target_id);
  const children = new Map<string,string[]>();
  const descendants = new Set<string>();
  for (const edge of parents) {
    const source = edge.source_id!;
    const target = edge.target_id!;
    children.set(source,[...(children.get(source) ?? []),target]);
    descendants.add(target);
  }
  const shown = new Set<string>();
  function family(id: string) {
    if (shown.has(id)) return <li key={id}>{people.get(id)} <small>· ramo acima</small></li>;
    shown.add(id);
    const branch = children.get(id);
    return <li key={id}>{people.get(id)}{branch?.length ? <ul>{branch.map(family)}</ul> : null}</li>;
  }

  if (!parents.length) return null;
  const roots = [...children.keys()].filter(id => !descendants.has(id));
  return <section className="lab-panel lab-family">
    <h2>Árvore genealógica</h2><ul>{roots.map(family)}</ul>
  </section>;
}

export default function Studio({initialDocument}: {initialDocument?:string}) {
  const {version,busy,run,notice} = useAction();
  const {data,error} = useLabs<{documents:StudioDocument[]}>('view=studio',0);
  const [selected,setSelected] = useState(initialDocument ?? '');
  const [kind,setKind] = useState<CardKind>('character');
  const [editing,setEditing] = useState<StudioCard | 'new' | null>(null);
  const document = data?.documents.find(entry => entry.id === selected)?.id ?? data?.documents[0]?.id;
  const {data:board,error:boardError} = useLabs<{cards:StudioCard[]}>(document ? 'view=studio&document=' + document : '',version);
  if (!data) return <LoadState error={error} />;
  if (!document) return <p className="lab-panel">Crie um documento no <Link href="/nookdocs">NookDocs</Link> para começar.</p>;
  const cards = board?.cards ?? [];
  const characters = cards.filter(card => card.kind === 'character');
  const draft = editing === 'new' ? undefined : editing ?? undefined;
  return <>
    <div className="lab-actions">
      <label>Documento<select value={document} onChange={event => {setSelected(event.target.value);setEditing(null);}}>
        {data.documents.map(entry => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
      </select></label>
      <Link href={'/nookdocs?documento=' + document}>Editar texto no NookDocs</Link>
    </div>
    <div className="lab-actions" role="group" aria-label="Seções do NookStudio">
      {Object.entries(cardKinds).map(([key,label]) => {
        const value = key as CardKind;
        const Icon = icons[value];
        return <button type="button" key={key} aria-pressed={kind === value}
          onClick={() => {setKind(value);setEditing(null);}}><Icon size={16} aria-hidden="true" />{label}</button>;
      })}
    </div>
    <LabNotice notice={notice} />
    {board ? <>
      {kind === 'relationship' && <FamilyTree cards={cards} />}
      {kind === 'relationship' && characters.length < 2 ? <p className="lab-panel">Cadastre dois personagens para registrar uma relação.</p> :
        <button type="button" className="lab-primary" disabled={busy} onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden="true" /> {kind === 'character' ? 'Novo personagem' : kind === 'event' ? 'Novo acontecimento' :
            kind === 'inspiration' ? 'Adicionar inspiração' : 'Nova relação'}
        </button>}
      {editing && <form className="lab-panel" key={draft?.id ?? kind} onSubmit={async event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        if (await run(async () => {
          let image = draft?.image ?? null;
          if (fields.get('clearImage')) image = null;
          const file = fields.get('image');
          if (file instanceof File && file.size) {
            const response = await fetch('/api/nookdocs/images/' + document,{method:'POST',headers:{'Content-Type':file.type},body:file});
            const result = await response.json();
            if (!response.ok || !result.url) throw Error(result.error || 'A imagem não pôde ser enviada.');
            image = result.url;
          }
          await mutate({action:'card',id:draft?.id,revision:draft?.revision ?? 0,document,kind,title:fields.get('title'),body:fields.get('body'),
            date:fields.get('date'),image,source:fields.get('source'),target:fields.get('target'),relation:fields.get('relation')});
        },'Ficha salva.')) setEditing(null);
      }}>
        <label>{kind === 'character' ? 'Nome' : 'Título'}<input name="title" required maxLength={100} defaultValue={draft?.title ?? ''} /></label>
        <label>{kind === 'character' ? 'Ficha do personagem' : 'Notas'}
          <textarea name="body" rows={4} maxLength={2500} defaultValue={draft?.body ?? ''} />
        </label>
        {kind === 'event' && <label>Data na história<input name="date" type="date" defaultValue={draft?.event_date ?? ''} /></label>}
        {kind === 'inspiration' && <>
          <label>Imagem de referência<input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
          {draft?.image && <label className="lab-check"><input name="clearImage" type="checkbox" /> Remover imagem da ficha</label>}
        </>}
        {kind === 'relationship' && <>
          <label>Tipo de relação<select name="relation" defaultValue={draft?.relationship ?? 'other'}>
            <option value="other">Outra relação</option><option value="parent">Genealogia, de ascendente para descendente direto</option>
          </select></label>
          <div className="lab-actions">{(['source','target'] as const).map(name => <label key={name}>
            {name === 'source' ? 'De' : 'Para'}<select required name={name} defaultValue={(name === 'source' ? draft?.source_id : draft?.target_id) ?? ''}>
              <option disabled value="">Escolha um personagem</option>
              {characters.map(person => <option key={person.id} value={person.id}>{person.title}</option>)}
            </select>
          </label>)}</div>
        </>}
        <div className="lab-actions"><button className="lab-primary" disabled={busy}>Salvar ficha</button>
          <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancelar</button></div>
      </form>}
      <div className={kind === 'event' ? 'lab-timeline' : 'lab-grid'}>
        {cards.filter(card => card.kind === kind).map(card => <article className="lab-panel lab-studio-card" key={card.id}>
          {card.event_date && <time dateTime={card.event_date}>{date.format(new Date(card.event_date))}</time>}
          {card.image && /* eslint-disable-next-line @next/next/no-img-element */
            <img className="lab-studio-image" loading="lazy" src={card.image} alt={card.title} />}
          <h2>{card.title}</h2>
          {card.source_id && <p>{characters.find(person => person.id === card.source_id)?.title} → {
            characters.find(person => person.id === card.target_id)?.title}</p>}
          {card.body && <p className="lab-pre">{card.body}</p>}
          <div className="lab-actions">
            <button type="button" disabled={busy} onClick={() => setEditing(card)}>Editar</button>
            <button type="button" disabled={busy} onClick={async () => {
              const warning = card.kind === 'character' ? 'Excluir esta ficha e as relações deste personagem?' : 'Excluir esta ficha?';
              if (window.confirm(warning) && await run({action:'removeCard',document,id:card.id,revision:card.revision},'Ficha excluída.')) {
                if (draft?.id === card.id) setEditing(null);
              }
            }}>Excluir</button>
          </div>
        </article>)}
      </div>
    </> : <LoadState error={boardError} />}
  </>;
}
