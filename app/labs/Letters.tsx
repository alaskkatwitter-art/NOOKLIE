'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Mail } from 'lucide-react';
import { envelopes, papers, seals, type Letter } from '@/lib/community/nooklie-labs';
import { LabNotice, LoadState, useAction, useLabs } from './data';

const date = new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'America/Sao_Paulo'});

export default function Letters() {
  const {version,busy,run,notice} = useAction();
  const {data,error} = useLabs<{ letters: Letter[]; owned: string[]; recipients: {id:string;username:string}[]; receive:boolean }>(
    'view=letters',version);
  const [outgoing,setOutgoing] = useState(false);
  const [paper,setPaper] = useState<Letter['paper']>('linen');
  const [seal,setSeal] = useState<Letter['seal']>('cloud');
  const [envelope,setEnvelope] = useState<Letter['envelope']>('classic');
  if (!data) return <LoadState error={error} />;
  const letters = data.letters.filter(letter => Boolean(letter.outgoing) === outgoing);
  return <>
    <label className="lab-panel lab-check"><input type="checkbox" checked={data.receive} disabled={busy}
      onChange={event => void run({action:'receive',enabled:event.target.checked},'Preferência salva.')} />
      Aceitar cartas de pessoas com quem já tenho uma conversa privada aceita
    </label>
    <LabNotice notice={notice} />
    <details className="lab-panel">
      <summary>Escrever uma carta</summary>
      {data.recipients.length ? <form onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const fields = new FormData(form);
        if (await run({action:'letter',thread:fields.get('thread'),body:fields.get('body'),paper,seal,envelope},'Carta enviada.')) {
          form.reset();
          setOutgoing(true);
        }
      }}>
        <label>Destinatário<select name="thread" required defaultValue="">
          <option value="" disabled>Escolha uma conversa</option>
          {data.recipients.map(person => <option value={person.id} key={person.id}>@{person.username}</option>)}
        </select></label>
        <div className="lab-actions">
          <label>Papel<select value={paper} onChange={event => setPaper(event.target.value as Letter['paper'])}>
            <option value="linen">{papers.linen}</option>
            {data.owned.includes('moon') && <option value="moon">{papers.moon}</option>}
          </select></label>
          <label>Selo<select value={seal} onChange={event => setSeal(event.target.value as Letter['seal'])}>
            <option value="cloud">{seals.cloud}</option>
            {data.owned.includes('rose') && <option value="rose">{seals.rose}</option>}
          </select></label>
          <label>Envelope<select value={envelope} onChange={event => setEnvelope(event.target.value as Letter['envelope'])}>
            <option value="classic">{envelopes.classic}</option>
            {data.owned.includes('star') && <option value="star">{envelopes.star}</option>}
          </select></label>
        </div>
        <label>Mensagem<textarea className="lab-letter-input" data-paper={paper} name="body" maxLength={2000} rows={6} required /></label>
        <button className="lab-primary" disabled={busy}>Enviar carta</button>
      </form> : <p>Quando alguém de uma conversa aceita permitir o recebimento de cartas, o @ aparece aqui. <Link href="/chat">Abrir mensagens</Link></p>}
    </details>
    <div className="lab-actions" role="group" aria-label="Caixas do correio">
      <button type="button" aria-pressed={!outgoing} onClick={() => setOutgoing(false)}>Recebidas</button>
      <button type="button" aria-pressed={outgoing} onClick={() => setOutgoing(true)}>Enviadas</button>
    </div>
    {letters.length ? <ul className="lab-list">{letters.map(letter => <li key={letter.id}>
      <details className="lab-letter" data-envelope={letter.envelope}>
        <summary><Mail size={17} aria-hidden="true" /> {outgoing ? 'Para' : 'De'} @{letter.username} · {date.format(new Date(letter.created_at))}</summary>
        <div className="lab-paper" data-paper={letter.paper}>
          <small>{papers[letter.paper]} · {seals[letter.seal]} · {envelopes[letter.envelope]}</small>
          <p className="lab-pre">{letter.body}</p>
        </div>
        <Link href={'/chat?thread=' + letter.thread_id}>Abrir conversa</Link>
      </details>
    </li>)}</ul> : <p className="lab-panel">{outgoing ? 'Você ainda não enviou cartas.' : 'Sua caixa de cartas está vazia.'}</p>}
  </>;
}
