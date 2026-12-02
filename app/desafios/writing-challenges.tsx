'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { challengeGenres, challengeKinds, type Challenge } from '@/lib/community/writing-challenges';
import EditorialEditor from '@/components/EditorialEditor';
import EditorialDocument from '@/components/EditorialDocument';

const endpoint = '/api/writing-challenges';
const formatter = new Intl.DateTimeFormat('pt-BR',{ dateStyle:'medium',timeStyle:'short',timeZone:'America/Sao_Paulo' });
const dateLabel = (date:string) => formatter.format(new Date(date));

function ChallengeForm({ direct, busy, send }: {
  direct:boolean; busy:boolean; send:(payload:object)=>Promise<void>;
}) {
  const [prompt,setPrompt] = useState('');
  const [mode,setMode] = useState('individual');
  return <form className="nook-card grid gap-4" onSubmit={event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void send({ ...data,action:direct ? 'invite' : 'create',prompt,mode });
  }}>
    <h2 className="text-xl font-bold">{direct ? 'Desafiar um escritor' : 'Organizar desafio para a comunidade'}</h2>
    {direct && <p className="nook-muted">Você pode enviar um desafio por mês. A outra pessoa decide se quer participar.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      {direct ? <label className="nook-field">@ de quem vai receber<input name="username" className="nook-input" required maxLength={31} /></label>
        : <label className="nook-field">Tipo<select name="kind" className="nook-input">
          {Object.entries(challengeKinds).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>}
      <label className="nook-field">Gênero<select name="genre" className="nook-input">
        {Object.entries(challengeGenres).filter(([value]) => !direct || value!=='free').map(([value,label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="nook-field sm:col-span-2">Título ou tema<input name="title" className="nook-input" required maxLength={120} /></label>
    </div>
    <EditorialEditor label="Proposta, regras e orientações" value={prompt} onChange={setPrompt} readOnly={busy} maxLength={5000} />
    <div className="grid gap-3 sm:grid-cols-2">
      {!direct && <label className="nook-field">Encerrar inscrições<input type="datetime-local" name="registration" className="nook-input" required /></label>}
      <label className="nook-field">Prazo de entrega<input type="datetime-local" name="due" className="nook-input" required /></label>
      {!direct && <>
        <label className="nook-field">Liberação na página do desafio<select className="nook-input" value={mode} onChange={event => setMode(event.target.value)}>
          <option value="individual">Cada participante escolhe a data</option><option value="simultaneous">Todas as histórias juntas</option>
        </select></label>
        {mode==='simultaneous' && <label className="nook-field">Data da liberação conjunta<input type="datetime-local" name="release" className="nook-input" required /></label>}
      </>}
    </div>
    <p className="nook-muted text-sm">Os horários seguem o fuso de Brasília. No amigo secreto, o sorteio ocorre quando as inscrições fecham.</p>
    <button className="nook-primary justify-self-start" disabled={busy || !prompt.trim() || prompt.trim().length>5000}>{direct ? 'Enviar convite' : 'Publicar desafio'}</button>
  </form>;
}

function ChallengeDetails({ item, send, busy }: {
  item:Challenge; send:(payload:object)=>Promise<void>; busy:boolean;
}) {
  const now = Date.now();
  const direct = item.kind==='direct';
  const santa = item.kind==='secret_santa';
  const registrationOpen = Date.parse(item.registration_until)>now;
  const dueOpen = Date.parse(item.due_at)>now;
  const canSubmit = item.joined && dueOpen && (!santa || item.assigned);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = String(data.get('story') ?? '').trim();
    const story = /^https?:\/\/(?:www\.)?nooklie\.app\/historia\/([0-9a-f-]{36})(?:[?#].*)?$/i.exec(raw)?.[1] ?? raw;
    void send({ action:'submit',id:item.id,story,release:data.get('release') });
  }
  return <article className="nook-card space-y-5">
    <header>
      <p className="text-sm text-ui-accent">{direct ? 'Convite particular' : challengeKinds[item.kind as keyof typeof challengeKinds]} · {challengeGenres[item.genre]}</p>
      <h2 className="mt-2 text-2xl font-bold">{item.title}</h2>
      <p className="nook-muted mt-2">Por @{item.author}{direct && item.direct_target && ` para @${item.direct_target}`}</p>
    </header>
    <EditorialDocument text={item.prompt} />
    <div className="text-sm">
      {!direct && <p>{santa ? 'Inscrições e sorteio' : 'Encerramento das inscrições'} · {dateLabel(item.registration_until)}</p>}
      <p>Prazo de entrega · {dateLabel(item.due_at)}</p>
      {item.release_at && <p>Liberação conjunta · {dateLabel(item.release_at)}</p>}
    </div>
    {santa && item.assigned && <p className="rounded-lg border border-ui-accent/35 bg-ui-accent/10 p-3">Você tirou <strong>@{item.assigned}</strong>. O resultado aparece apenas na sua conta.</p>}
    {santa && item.draw_status==='insufficient' && <p role="status">O sorteio precisava de pelo menos duas inscrições.</p>}
    {Boolean(item.declined) && <p role="status">Convite recusado.</p>}
    {registrationOpen && !item.joined && (!direct || (item.incoming && !item.declined)) && <div className="flex flex-wrap gap-2">
      <button type="button" className="nook-primary" disabled={busy} onClick={() => void send({ action:'join',id:item.id })}>{direct ? 'Aceitar desafio' : 'Inscrever-me'}</button>
      {direct && <button type="button" className="discovery-secondary" disabled={busy} onClick={() => void send({ action:'decline',id:item.id })}>Recusar</button>}
    </div>}
    {!direct && registrationOpen && Boolean(item.joined) && <button type="button" className="discovery-secondary" disabled={busy} onClick={() => {
      if (window.confirm('Cancelar sua inscrição neste desafio?')) void send({ action:'leave',id:item.id });
    }}>Cancelar inscrição</button>}
    {Boolean(canSubmit) && (!item.entry_release_at || Date.parse(item.entry_release_at)>now) && <form className="grid gap-3 border-t border-[var(--ui-border)] pt-4" onSubmit={submit}>
      <h3 className="font-semibold">Vincular minha história</h3>
      <label className="nook-field">Link ou ID da sua história<input name="story" className="nook-input" defaultValue={item.story_id ?? ''} required /></label>
      {item.release_mode==='individual' && <label className="nook-field">Exibir no desafio a partir de<input name="release" type="datetime-local" className="nook-input" /></label>}
      <p className="nook-muted text-sm">{santa
        ? 'Vincule uma obra inédita com pelo menos um capítulo publicado no editor ou agendado até a data de liberação. O Nooklie programa a estreia da obra pelo desafio.'
        : 'A história precisa estar publicada para aparecer aqui. Você pode agendar a estreia da obra no editor.'}</p>
      <button disabled={busy} className="nook-primary justify-self-start">Salvar entrega</button>
    </form>}
    {item.submissions.length>0 && <section className="border-t border-[var(--ui-border)] pt-4">
      <h3 className="font-semibold">Histórias liberadas</h3>
      <ul className="mt-2 space-y-2">{item.submissions.map(entry => <li key={entry.id}>
        <Link className="text-ui-accent underline" href={`/historia/${entry.id}`}>{entry.title}</Link> · @{entry.username}
      </li>)}</ul>
    </section>}
  </article>;
}

export default function WritingChallenges() {
  const id = useSearchParams().get('id');
  const router = useRouter();
  const [state,setState] = useState<{ challenges:Challenge[]; organize:boolean }>();
  const [form,setForm] = useState<'team'|'direct'|null>(null);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(endpoint+(id ? '?id='+encodeURIComponent(id) : ''),{ cache:'no-store',signal });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    if (!signal?.aborted) setState(data);
  },[id]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[load]);
  async function send(payload:object) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(endpoint,{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (data.id) { setForm(null); router.push(`/desafios?id=${data.id}`); }
      else await load();
      setNotice('Desafio atualizado.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }
  return <main className="nook-page">
    <Link href={id ? '/desafios' : '/entre-nooks'} className="text-ui-accent underline">{id ? 'Todos os desafios' : 'Entre Nooks'}</Link>
    <h1 className="my-4">Desafios de escrita</h1>
    {state && !id && <div className="mb-5 flex flex-wrap gap-2">
      <button type="button" className="discovery-secondary" aria-pressed={form==='direct'}
        onClick={() => setForm(form==='direct' ? null : 'direct')}>Desafiar um escritor</button>
      {state.organize && <button type="button" className="nook-primary" aria-pressed={form==='team'}
        onClick={() => setForm(form==='team' ? null : 'team')}>Organizar desafio</button>}
    </div>}
    {error && <p className="my-4" role="alert">{error}</p>}{notice && <p className="my-4" role="status">{notice}</p>}
    {form && !id && <ChallengeForm key={form} direct={form==='direct'} busy={busy} send={send} />}
    <section className="mt-5 grid gap-4">
      {!state && !error && <p role="status">Carregando…</p>}
      {state && !state.challenges.length && <p className="nook-muted">{id ? 'Desafio indisponível.' : 'Os próximos desafios e seus convites aparecem aqui.'}</p>}
      {state?.challenges.filter(item => !id || item.id===id).map(item => id ?
        <ChallengeDetails key={item.id} item={item} send={send} busy={busy} /> :
        <article className="nook-card" key={item.id}>
          <p className="text-sm text-ui-accent">{item.kind==='direct' ? 'Convite particular' : challengeKinds[item.kind]}</p>
          <Link href={`/desafios?id=${item.id}`} className="mt-2 block text-lg font-bold hover:underline">{item.title}</Link>
          <p className="nook-muted mt-2">Entrega até {dateLabel(item.due_at)}</p>
        </article>)}
    </section>
  </main>;
}
