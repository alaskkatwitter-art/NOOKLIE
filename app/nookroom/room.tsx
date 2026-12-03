'use client';

import Link from 'next/link';
import { BookOpen, CalendarDays, Check, Gift, LampDesk, Leaf, Link2, LockKeyhole, NotebookPen, Paintbrush, Share2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { decorCatalog, missions, roomMonthLabel, slotNames, slots, type Decor, type MissionId, type RoomState, type Slot } from '@/lib/community/nookroom';

const icons = { read: BookOpen, save: Gift, write: NotebookPen, invite: Link2 };

function RoomScene({ decor }: { decor: Decor }) {
  return <div className="nr-scene" aria-hidden="true" data-wall={decor.wall} data-rug={decor.rug} data-lamp={decor.lamp} data-plant={decor.plant}>
    <div className="nr-wall-trim" /><div className="nr-floor" />
    <div className="nr-window"><i /><b /><span /><em /></div>
    <div className="nr-print"><Sparkles /></div>
    <div className="nr-bookshelf"><i /><i /><i /><i /><b /><b /><b /><b /></div>
    <div className="nr-rug" />
    <div className="nr-chair"><i /><b /><span /></div>
    <div className="nr-table"><i /><b /></div>
    <div className="nr-lamp"><i /><b /></div>
    <div className="nr-plant"><i /><i /><i /><i /><i /><b /></div>
  </div>;
}

export default function Room({ initial }: { initial: RoomState }) {
  const [room, setRoom] = useState(initial);
  const [draft, setDraft] = useState(initial.decor);
  const [slot, setSlot] = useState<Slot>('wall');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sharedLink, setSharedLink] = useState('');
  const dirty = slots.some(key => draft[key] !== room.decor[key]);

  async function change(action: { action: 'save'; revision: number; decor: Decor } | { action: 'claim'; mission: MissionId; month: string }) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/nookroom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      const data: { room?: RoomState; error?: string } = await response.json();
      if (data.room) {
        setRoom(data.room);
        if (action.action === 'save' && response.ok) setDraft(data.room.decor);
      }
      if (!response.ok || !data.room) throw Error(data.error || 'O NookRoom está indisponível.');
      setNotice(action.action === 'save' ? 'Decoração salva.' : 'Recompensa resgatada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tente novamente em instantes.');
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/nookroom', { cache: 'no-store' });
      const data: { room?: RoomState; error?: string } = await response.json();
      if (!response.ok || !data.room) throw Error(data.error ?? 'Não foi possível atualizar as missões.');
      setRoom(data.room);
      if (!dirty) setDraft(data.room.decor);
      setNotice('Progresso atualizado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tente novamente em instantes.');
    } finally {
      setBusy(false);
    }
  }

  const invitePath = '/nookroom/convite?codigo=' + encodeURIComponent(room.invitation);
  async function share() {
    const url = new URL(invitePath, window.location.origin).href;
    setSharedLink(url);
    setNotice('');
    try {
      if (navigator.share) await navigator.share({ title: 'Conheça o Nooklie', text: 'Vem descobrir histórias no Nooklie comigo!', url });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNotice('Link do convite copiado.');
      }
    } catch {
      // The visible link remains available after cancellation or clipboard denial.
    }
  }

  return <main className="nr-page">
    <header className="nr-heading">
      <div><h1>NookRoom</h1><p>Seu cantinho de leitura e escrita no Nooklie.</p></div>
      <a className="nr-quiet" href="#nr-missions"><CalendarDays size={17} aria-hidden="true" /> Missões do mês</a>
    </header>

    <div className="nr-layout">
      <section className="nr-card nr-preview" aria-label="Prévia do seu quarto">
        <RoomScene decor={draft} />
        <div className="nr-preview-note"><LockKeyhole size={15} aria-hidden="true" /> Só você vê a sua decoração.</div>
      </section>
      <section className="nr-card nr-editor" aria-labelledby="nr-editor-title">
        <h2 id="nr-editor-title"><Paintbrush size={21} aria-hidden="true" /> Decorar meu quarto</h2>
        <p>Escolha uma peça para ver como ela fica.</p>
        <div className="nr-slots" role="group" aria-label="Categorias da decoração">
          {slots.map(key => <button key={key} type="button" aria-pressed={slot === key} onClick={() => setSlot(key)}>{slotNames[key]}</button>)}
        </div>
        <div className="nr-options" role="group" aria-label={slotNames[slot]}>
          {decorCatalog[slot].map(option => {
            const mission = missions.find(item => item.slot === slot && item.item === option.id);
            const locked = Boolean(mission && !room.unlocked.includes(mission.id));
            return locked && mission
              ? <a key={option.id} href={'#nr-mission-' + mission.id} className="nr-option"><i data-swatch={option.id} /><span>{option.name}<small>Missão · {mission.title}</small></span><LockKeyhole size={15} aria-hidden="true" /></a>
              : <button key={option.id} type="button" className="nr-option" aria-pressed={draft[slot] === option.id}
                  onClick={() => setDraft(previous => ({ ...previous, [slot]: option.id }))}>
                  <i data-swatch={option.id} /><span>{option.name}</span>{draft[slot] === option.id && <Check size={17} aria-hidden="true" />}
                </button>;
          })}
        </div>
        <div className="nr-editor-actions">
          <button type="button" className="nr-primary" disabled={busy || !dirty} onClick={() => void change({ action: 'save', decor: draft, revision: room.revision })}>Salvar decoração</button>
          {dirty && <button type="button" className="nr-quiet" onClick={() => setDraft(room.decor)}>Desfazer</button>}
        </div>
      </section>
    </div>
    <div className="nr-feedback">
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>

    <section className="nr-month" id="nr-missions" aria-labelledby="nr-month-title">
      <header className="nr-heading">
        <div>
          <h2 id="nr-month-title">Missões de {roomMonthLabel(room.month)}</h2>
          <p>Escolha as que combinam com você. As recompensas são gratuitas e os itens resgatados ficam na sua coleção.</p>
        </div>
        <button className="nr-quiet" type="button" disabled={busy} onClick={() => void refresh()}>Atualizar progresso</button>
      </header>
      <div className="nr-missions">
        {missions.map(mission => {
          const Icon = icons[mission.id];
          const progress = Math.min(room.progress[mission.id], mission.goal);
          const claimed = room.claimed.includes(mission.id);
          const reward = decorCatalog[mission.slot].find(option => option.id === mission.item)?.name;
          return <article className="nr-card nr-mission" id={'nr-mission-' + mission.id} key={mission.id}>
            <div className="nr-mission-title"><span><Icon size={19} aria-hidden="true" /></span><h3>{mission.title}</h3></div>
            <p>{mission.description}</p>
            <div className="nr-progress"><progress max={mission.goal} value={progress} aria-label={'Progresso em ' + mission.title} /><span>{progress} / {mission.goal}</span></div>
            <p className="nr-reward"><Gift size={15} aria-hidden="true" /> {reward}</p>
            {claimed ? <span className="nr-claimed"><Check size={17} aria-hidden="true" /> Resgatada este mês</span>
              : progress >= mission.goal
                ? <button className="nr-primary" type="button" disabled={busy} onClick={() => void change({ action: 'claim', mission: mission.id, month: room.month })}>Resgatar recompensa</button>
                : mission.href
                  ? <Link className="nr-quiet" href={mission.href} prefetch={false}>{mission.id === 'read' ? 'Descobrir histórias' : mission.id === 'save' ? 'Abrir biblioteca' : 'Abrir minhas histórias'}</Link>
                  : <button className="nr-quiet" type="button" onClick={() => void share()}><Share2 size={16} aria-hidden="true" /> Compartilhar convite</button>}
            {mission.id === 'invite' && sharedLink && <label className="nr-invite-field">Link do convite
              <input readOnly value={sharedLink} onFocus={event => event.currentTarget.select()} />
            </label>}
          </article>;
        })}
      </div>
    </section>
    <section className="nr-card nr-keepsakes" aria-labelledby="nr-keepsakes-title">
      <div className="nr-keepsake-icon"><Sparkles size={24} aria-hidden="true" /></div>
      <div><h2 id="nr-keepsakes-title">Lembranças do quarto</h2>
        <p>Resgate as recompensas de duas missões no mesmo mês para ganhar a lembrança daquele mês.</p>
        {room.keepsakes.length > 0 && <ul>{room.keepsakes.map(month => <li key={month}><Leaf size={15} aria-hidden="true" /> {roomMonthLabel(month)}</li>)}</ul>}
      </div>
    </section>
    <details className="nr-card nr-help">
      <summary><LampDesk size={18} aria-hidden="true" /> Como funcionam as missões</summary>
      <p>As metas recomeçam no dia 1º de cada mês, no horário de Brasília. Ao completar uma missão, volte ao NookRoom para resgatar a recompensa. Se você já tem o item, o resgate também conta para a lembrança do mês.</p>
      <p>O convite leva a uma página de boas-vindas. Só conta uma confirmação por visitante no mês, e a sua própria conta fica de fora.</p>
    </details>
  </main>;
}
