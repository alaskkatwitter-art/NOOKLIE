'use client';

import { feedback } from '@/lib/motion/system';
import Link from 'next/link';
import { BookOpen, CalendarDays, Check, Gift, LampDesk, Leaf, Link2, LockKeyhole, NotebookPen, Paintbrush, Share2, ShoppingBag, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import RoomScene from './scene';
import { avatarSlots, decorAccess, decorCatalog, missions, roomMonthLabel, roomSlots, slotNames, slots, type Decor, type MissionId, type RoomState, type Slot } from '@/lib/community/nookroom';

const icons = { read: BookOpen, save: Gift, write: NotebookPen, invite: Link2 };

export default function Room({ initial }: { initial: RoomState }) {
  const [room, setRoom] = useState(initial);
  const [draft, setDraft] = useState(initial.decor);
  const [slot, setSlot] = useState<Slot>('wall');
  const [shopSlot, setShopSlot] = useState<Slot>('wall');
  const [preview, setPreview] = useState<{ slot: Slot; item: string } | null>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const previewItem = preview && decorAccess(preview.slot, preview.item, room);
  const avatarSelected = avatarSlots.some(key => key === slot);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sharedLink, setSharedLink] = useState('');
  const dirty = draft.bookArt !== room.decor.bookArt || slots.some(key => draft[key] !== room.decor[key]);

  function previewOption(key: Slot, item: string) {
    setPreview({ slot: key, item });
    previewDialog.current?.showModal();
  }

  function applyPreview() {
    if (!preview || !previewItem?.available) return;
    setDraft(previous => ({ ...previous, [preview.slot]: preview.item }));
    setSlot(preview.slot);
    setNotice('Peça aplicada na prévia. Salve para manter a mudança.');
    previewDialog.current?.close();
    document.getElementById('nr-editor-title')?.scrollIntoView({ block: 'nearest' });
  }

  async function change(action: { action: 'save'; revision: number; decor: Decor } | { action: 'claim'; mission: MissionId; month: string }) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/nookroom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      const data: { room?: RoomState; error?: string } = await response.json();
      if (data.room) {
        setRoom(data.room);
        if (action.action === 'save' && response.ok) {
          const saved = data.room.decor;
          setDraft(previous => previous === action.decor ? saved : previous);
        }
      }
      if (!response.ok || !data.room) throw Error(data.error || 'O NookRoom está indisponível.');
      setNotice(action.action === 'save' ? 'Decoração salva.' : 'Recompensa resgatada.');
      feedback(action.action === 'claim' ? 'reward' : 'action');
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
      <div className="nr-heading-actions">
        <a className="nr-quiet" href="#nookshop"><ShoppingBag size={17} aria-hidden="true" /> NookShop</a>
        <a className="nr-quiet" href="#nr-missions"><CalendarDays size={17} aria-hidden="true" /> Missões do mês</a>
      </div>
    </header>

    <div className="nr-layout">
      <section className="nr-card nr-preview" aria-label="Prévia do seu quarto">
        <RoomScene decor={draft} cover={room.covers.find(item => item.id === draft.bookArt)} onSelect={setSlot} />
        <div className="nr-preview-note"><LockKeyhole size={15} aria-hidden="true" /> Só você vê a sua decoração.</div>
      </section>
      <section className="nr-card nr-editor" aria-labelledby="nr-editor-title">
        <h2 id="nr-editor-title"><Paintbrush size={21} aria-hidden="true" /> Decorar meu quarto</h2>
        <div className="nr-editor-mode" role="group" aria-label="O que personalizar">
          <button type="button" aria-pressed={!avatarSelected} onClick={() => setSlot('wall')}>Quarto</button>
          <button type="button" aria-pressed={avatarSelected} onClick={() => setSlot('skin')}>Personagem</button>
        </div>
        <div className="nr-slots" role="group" aria-label="Categorias da decoração">
          {(avatarSelected ? avatarSlots : roomSlots).map(key => <button key={key} type="button" aria-pressed={slot === key} onClick={() => setSlot(key)}>{slotNames[key]}</button>)}
        </div>
        <div className="nr-options" role="group" aria-label={slotNames[slot]}>
          {decorCatalog[slot].map(option => {
            const available = decorAccess(slot, option.id, room)?.available;
            const selected = draft[slot] === option.id;
            return <button key={option.id} type="button" className="nr-option" aria-pressed={selected}
              onClick={() => available ? setDraft(previous => ({ ...previous, [slot]: option.id })) : previewOption(slot, option.id)}>
              <i style={{ backgroundColor: option.swatch }} />
              <span>{option.name}{!available && <small>Experimentar peça bloqueada</small>}</span>
              {!available && <LockKeyhole size={15} aria-hidden="true" />}
              {selected && <Check size={17} aria-hidden="true" />}
            </button>;
          })}
        </div>
        {!avatarSelected && <label className="mt-4 block text-sm font-semibold">
          Miniatura de uma obra minha
          <select className="mt-2 block w-full rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2"
            value={draft.bookArt ?? ''} onChange={event => setDraft(previous => ({ ...previous, bookArt: event.target.value || undefined }))}>
            <option value="">Sem capa na estante</option>
            {room.covers.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-[var(--ui-muted)]">
            Escolha a capa de uma das suas obras publicadas para exibir na estante. Você também pode usá-la em Pôster.
          </span>
        </label>}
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

    <section className="nr-card nr-shop" id="nookshop" aria-labelledby="nr-shop-title">
      <header className="nr-heading">
        <div>
          <h2 id="nr-shop-title"><ShoppingBag size={22} aria-hidden="true" /> NookShop</h2>
          <p>Experimente as peças no seu quarto. Tudo é gratuito, e novos itens se liberam conforme você resgata missões.</p>
        </div>
        <span className="nr-shop-count">{room.rescueCount} {room.rescueCount === 1 ? 'missão resgatada' : 'missões resgatadas'}</span>
      </header>
      <div className="nr-slots nr-shop-filters" role="group" aria-label="Categorias da NookShop">
        {slots.map(key => <button key={key} type="button" aria-pressed={shopSlot === key} onClick={() => setShopSlot(key)}>{slotNames[key]}</button>)}
      </div>
      <div className="nr-shop-grid">
        {decorCatalog[shopSlot].map(option => {
          const access = decorAccess(shopSlot, option.id, room);
          return <button type="button" className="nr-shop-item" key={option.id} onClick={() => previewOption(shopSlot, option.id)}>
            <span className="nr-shop-swatch" style={{ backgroundColor: option.swatch }} />
            <strong>{option.name}</strong>
            <span>{access?.available ? 'Experimentar' : 'Experimentar · Bloqueada'}</span>
            {!access?.available && <LockKeyhole size={14} aria-hidden="true" />}
          </button>;
        })}
      </div>
    </section>

    <dialog className="nr-card nr-shop-dialog" data-motion-sheet ref={previewDialog} aria-labelledby="nr-preview-title" onClose={() => setPreview(null)}>
      {preview && previewItem && <div>
        <button type="button" className="nook-sheet-handle" aria-label="Fechar prévia" onClick={() => previewDialog.current?.close()} />
        <header className="nr-dialog-heading">
          <div><h2 id="nr-preview-title">{previewItem.name}</h2><p>Prévia no seu quarto</p></div>
          <button type="button" className="nr-quiet" aria-label="Fechar prévia" onClick={() => previewDialog.current?.close()}><X size={20} aria-hidden="true" /></button>
        </header>
        <RoomScene decor={{ ...draft, [preview.slot]: preview.item }} cover={room.covers.find(item => item.id === draft.bookArt)} />
        <div className="nr-dialog-actions">
          {previewItem.available
            ? <button type="button" className="nr-primary" onClick={applyPreview}>Usar no quarto</button>
            : <p><LockKeyhole size={16} aria-hidden="true" /> {previewItem.mission
                ? 'Resgate a missão “' + previewItem.mission.title + '” para usar esta peça.'
                : 'Resgate ' + previewItem.unlockAt + ' missões para usar esta peça. Você tem ' + room.rescueCount + '.'}</p>}
          {!previewItem.available && <a className="nr-quiet" href={previewItem.mission ? '#nr-mission-' + previewItem.mission.id : '#nr-missions'} onClick={() => previewDialog.current?.close()}>Ver missões</a>}
        </div>
      </div>}
    </dialog>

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
            {claimed ? <span className="nr-claimed" data-motion-reward><Check size={17} aria-hidden="true" /> Resgatada este mês</span>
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
