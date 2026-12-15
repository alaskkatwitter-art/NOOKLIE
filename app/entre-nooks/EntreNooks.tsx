'use client';
import { nookCareFetch } from '@/lib/nookcare/client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, BookOpen, CalendarDays, Clock, Feather, Heart, Mail, MessageCircle, Plus, Sparkles, Star, Users } from 'lucide-react';
import { NooklieCloud } from '@/components/NooklieCloud';
import { contentMediaUrl } from '@/lib/security/content-media';
import { monthlyWindow, noteMessage, roomLabels, thanksMessage, type Message, type Monthly, type Person, type Room, type RoomDetails, type RoomKind, type Story } from '@/lib/community/entre-nooks';
import QuestionBoxes from './QuestionBoxes';
import styles from './entre-nooks.module.css';
import { cardStyles, renderShareCard, type CardStyle } from './share-card';

type View = 'questions' | 'month' | 'week' | 'club' | 'sprint' | 'review' | 'notes' | 'common';
const tabs = [
  { id:'month', name:'Meu mês', icon:CalendarDays },
  { id:'questions', name:'Caixinhas de perguntas', icon:Mail },
  { id:'week', name:'Pergunta da semana', icon:MessageCircle },
  { id:'club', name:'Clubinhos', icon:BookOpen },
  { id:'sprint', name:'Escreva comigo', icon:Feather },
  { id:'review', name:'Resenhas', icon:Star },
  { id:'notes', name:'Bilhetes', icon:Mail },
  { id:'common', name:'Em comum', icon:Users },
] satisfies {id:View; name:string; icon:typeof Star}[];

const api = '/api/entre-nooks';
const dateFormatter = new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
const roomDescriptions = {
  club: 'Escolha uma história para ler em uma semana e converse com o grupo capítulo por capítulo.',
  sprint: 'Convide companhia para escrever por 25 ou 50 minutos. Depois, conte como foi.',
  review: 'Peça um olhar sobre a sua história ou encontre uma autora que queira receber sua resenha.',
};

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, payload?: object | FormData, signal?: AbortSignal): Promise<T> {
  const response = await nookCareFetch(path,{
    cache:'no-store',signal,
    ...(payload instanceof FormData ? {method:'POST',body:payload} : payload ? {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
    } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError(data?.error || 'Não foi possível concluir. Tente novamente.',response.status);
  return data as T;
}

function hubUrl(view: string, params: Record<string,string> = {}) {
  return `${api}?${new URLSearchParams({view,...params})}`;
}

function useData<T>(url: string) {
  const [result, setResult] = useState<{url:string;data?:T;error?:Error}>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void request<T>(url,undefined,controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({url,data});
    }).catch(error => {
      if (!controller.signal.aborted) setResult({url,error});
    });
    return () => controller.abort();
  },[url,version]);
  const current = result?.url === url ? result : undefined;
  return {...current,reload:() => setVersion(value => value+1)};
}

function Loading({error}: {error?:Error}) {
  if (error instanceof RequestError && error.status === 401) return <div className={styles.empty}><p>Entre na sua conta para participar.</p><Link className={styles.primary} href="/login">Entrar no Nooklie</Link></div>;
  return <p className={styles.empty} role="status">{error?.message ?? 'Carregando…'}</p>;
}

function Heading({title, children}: {title:string;children?:ReactNode}) {
  return <header className={styles.heading}><h2>{title}</h2>{children && <p>{children}</p>}</header>;
}

function Avatar({person}: {person:Person}) {
  return <span className={styles.avatar}>{person.avatar_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={contentMediaUrl(person.avatar_url)} alt="" loading="lazy" />
    : person.username.charAt(0).toUpperCase()}</span>;
}

function Cover({story}: {story:Story}) {
  return <Link prefetch={false} className={styles.story} href={`/historia/${story.id}`}>
    {story.cover_url
      // eslint-disable-next-line @next/next/no-img-element
      ? <img data-cover-orientation={story.cover_orientation} src={contentMediaUrl(story.cover_url,'cover')} alt="" loading="lazy" />
      : <BookOpen size={24} aria-hidden />}
    <strong>{story.title}</strong><ArrowUpRight size={16} aria-hidden />
  </Link>;
}

function StoryPicker({story, onPick, own=false}: {story:Story|null;onPick:(story:Story|null)=>void;own?:boolean}) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const {data,error} = useData<{stories:Story[]}>(search && !story ? hubUrl('stories',{q:search,own:own?'1':'0'}) : '');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()),300);
    return () => clearTimeout(timer);
  },[query]);
  if (story) return <div className={styles.pick}><Cover story={story} /><button className={styles.secondary} type="button" onClick={() => onPick(null)}>Trocar história</button></div>;
  return <div className={styles.pick}>
    <label>{own ? 'Busque uma história sua' : 'Busque uma história'}<input value={query} onChange={event => setQuery(event.target.value)} maxLength={100} /></label>
    {error && <Loading error={error} />}
    {data && !data.stories.length && <p>Nenhuma história encontrada.</p>}
    {data?.stories.map(item => <button className={styles.choice} key={item.id} type="button" onClick={() => onPick(item)}>{item.title}</button>)}
  </div>;
}

function Share({text}: {text: string}) {
  const [open, setOpen] = useState(false);
  return <><button className={styles.primary} type="button" onClick={() => setOpen(true)}>Preparar post <ArrowUpRight size={16} /></button>
    {open && <ShareForm initial={text} cancel={() => setOpen(false)} />}</>;
}

function ShareForm({initial,cancel}: {initial:string;cancel:()=>void}) {
  const [body,setBody]=useState(initial.slice(0,5000));
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [href,setHref]=useState('');
  const [theme,setTheme]=useState<CardStyle>('rose');
  const canvas=useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvas.current) renderShareCard(canvas.current,body,theme);
  },[body,theme]);
  async function publish(event:FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      const preview = canvas.current;
      if (!preview) throw new Error('A imagem ainda não está pronta.');
      renderShareCard(preview,body,theme);
      const image = await new Promise<Blob | null>(resolve => preview.toBlob(resolve,'image/png'));
      if (!image) throw new Error('Não foi possível gerar a imagem.');
      const form = new FormData();
      form.set('body',body);
      form.set('card',image,'entre-nooks.png');
      const response = await request<{post:{id:string}}>('/api/nook-posts',form);
      setHref(`/feed?post=${response.post.id}`);
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return href ? <p role="status">Publicado. <Link href={href}>Ver no feed</Link></p> : <form className={styles.form} onSubmit={publish}>
    <canvas ref={canvas} className={styles.shareArt} width={880} height={600} role="img" aria-label="Prévia da imagem do post" />
    <label>Estilo da imagem<select value={theme} onChange={event=>setTheme(event.target.value as CardStyle)}>
      {Object.entries(cardStyles).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select></label>
    <label>Legenda do post<textarea required maxLength={5000} rows={5} value={body} onChange={event=>setBody(event.target.value)} /></label>
    <div className={styles.actions}><button className={styles.primary} disabled={busy || !body.trim()}>Publicar no feed</button><button className={styles.secondary} type="button" onClick={cancel}>Fechar</button></div>
    {status && <p role="status">{status}</p>}
  </form>;
}

function MonthView() {
  const current = monthlyWindow(null)?.key ?? '';
  const [month,setMonth]=useState(current);
  const {data,error}=useData<Monthly>(hubUrl('month',{month}));
  const label = (month || current).split('-');
  const monthName = new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(Number(label[0]),Number(label[1])-1,1)));
  return <>
    <div className={styles.sectionTop}><Heading title="Meu mês no Nooklie">Reveja suas leituras, seus capítulos publicados e quem passou pelo seu cantinho.</Heading>
      <label>Mês da retrospectiva<input type="month" value={month} min="2026-01" max={current} onChange={event=>setMonth(event.target.value || current)} /></label></div>
    {data ? <MonthCards data={data} monthName={monthName} month={month} key={month} /> : <Loading error={error} />}
  </>;
}

function WritingGoals({ goal, month }: { goal: NonNullable<Monthly['writingGoal']>; month: string }) {
  const [saved, setSaved] = useState(goal);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const wordsGoal = Number(values.get('wordsGoal'));
    const storiesGoal = Number(values.get('storiesGoal'));
    const wordsWritten = Number(values.get('wordsWritten'));
    setBusy(true); setMessage(''); setError('');
    try {
      await request(api, { action:'writingGoal', month, wordsGoal, storiesGoal, wordsWritten });
      setSaved({ ...saved, words_goal:wordsGoal, stories_goal:storiesGoal, words_written:wordsWritten });
      setMessage('Metas salvas.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }
  return <article className={styles.tile}>
    <h3>Metas de escrita</h3>
    <p>Registre quantas palavras escreveu neste mês. As histórias publicadas são contadas pelo Nooklie.</p>
    {saved.words_goal > 0 && <p>Palavras escritas · {saved.words_written} de {saved.words_goal}<br />
      <progress className="w-full accent-ui-action" aria-label="Meta de palavras" value={Math.min(saved.words_written,saved.words_goal)} max={saved.words_goal} /></p>}
    {saved.stories_goal > 0 && <p>Histórias publicadas · {saved.stories_published} de {saved.stories_goal}<br />
      <progress className="w-full accent-ui-action" aria-label="Meta de histórias" value={Math.min(saved.stories_published,saved.stories_goal)} max={saved.stories_goal} /></p>}
    <form className={styles.form} onSubmit={save}>
      <label>Meta de palavras<input type="number" name="wordsGoal" min={0} max={1000000} defaultValue={goal.words_goal} required /></label>
      <label>Palavras escritas<input type="number" name="wordsWritten" min={0} max={1000000} defaultValue={goal.words_written} required /></label>
      <label>Meta de histórias publicadas<input type="number" name="storiesGoal" min={0} max={1000} defaultValue={goal.stories_goal} required /></label>
      <button className={styles.primary} disabled={busy}>{busy ? 'Salvando…' : 'Salvar metas'}</button>
      {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    </form>
  </article>;
}

function MonthCards({data, monthName, month}: {data:Monthly;monthName:string;month:string}) {
  const [removed,setRemoved]=useState<string[]>([]);
  const [thanks,setThanks]=useState<Monthly['thanks'][number]>();
  const people = data.circle.filter(person => !removed.includes(person.id));
  const stats = [
    [data.stats.stories,'Histórias lidas'],[data.stats.days,'Dias de leitura'],
    [data.stats.favorites,'Capítulos favoritados'],[data.stats.chapters,'Capítulos publicados'],
  ] as const;
  return <div className={styles.monthGrid}>
    {data.writingGoal && <WritingGoals goal={data.writingGoal} month={month} />}
    <article className={styles.tile}>
      <span className={styles.tileIcon}><Sparkles size={22} /></span><h3>Retrospectiva do mês</h3>
      <dl className={styles.stats}>{stats.map(([value,label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <Share text={`Meu mês no Nooklie · ${monthName}\n\n${stats.map(([value,label])=>`${label} — ${value}`).join('\n')}`} />
    </article>
    <article className={styles.tile}>
      <span className={styles.tileIcon}><Feather size={22} /></span><h3>Atualizações da autora</h3>
      {data.updates.length ? <>
        <ul className={styles.updateList}>{data.updates.map(chapter => <li key={chapter.id}><Link href={`/capitulo/${chapter.id}`}>{chapter.title}<small>{chapter.story_title}</small></Link></li>)}</ul>
        <Share text={`Minhas atualizações · ${monthName}\n\n${data.updates.map(chapter=>`${chapter.story_title} — ${chapter.title}\n${window.location.origin}/capitulo/${chapter.id}`).join('\n\n')}`} />
      </> : <p>Nenhum capítulo publicado neste mês.</p>}
    </article>
    <article className={`${styles.tile} ${styles.circleTile}`}>
      <div><span className={styles.tileIcon}><Users size={22} /></span><h3>Círculo de interação</h3>
        <p>Escolha quem aparece na sua prévia antes de compartilhar.</p>
        {data.circle.length ? <div className={styles.checklist}>{data.circle.map(person => <label key={person.id}>
          <input type="checkbox" checked={!removed.includes(person.id)} onChange={event=>setRemoved(list=>event.target.checked?list.filter(id=>id!==person.id):[...list,person.id])} />
          <span><strong>@{person.username}</strong><small>{person.reason}</small></span>
        </label>)}</div> : <p>Seu círculo aparecerá aqui quando houver interações neste mês.</p>}
        {people.length > 0 && <Share text={`Meu círculo de interação · ${monthName}\n\n${people.map(person=>`@${person.username}`).join(' · ')}`} />}
      </div>
      <div className={styles.orbit} aria-hidden="true"><NooklieCloud className={styles.orbitCore} size={79} />
        {people.map((person,index) => {
          const angle=(index/people.length)*2*Math.PI-Math.PI/2;
          return <span className={styles.orbitPerson} key={person.id} style={{left:`${50+37*Math.cos(angle)}%`,top:`${50+37*Math.sin(angle)}%`}}>
            <NooklieCloud size={76} /><Avatar person={person} />
          </span>;
        })}
      </div>
    </article>
    <article className={`${styles.tile} ${styles.full}`}>
      <span className={styles.tileIcon}><Heart size={22} /></span><h3>Cartão de agradecimento</h3>
      <p>Escolha um comentário que marcou seu mês e mande um agradecimento em particular.</p>
      {!data.thanks.length && <p>Nenhum comentário nos seus capítulos neste mês.</p>}
      {data.thanks.length > 0 && <label>Comentário<select value={thanks?.id ?? ''} onChange={event=>setThanks(data.thanks.find(item=>item.id===event.target.value))}>
        <option value="">Escolha um comentário</option>{data.thanks.map(item=><option key={item.id} value={item.id}>@{item.person.username} · {item.title} · {item.body.slice(0,75)}</option>)}</select></label>}
      {thanks && <SendCard key={thanks.id} person={thanks.person} />}
    </article>
  </div>;
}

function SendCard({person,story}: {person:Person;story?:Story}) {
  const [body,setBody]=useState('');
  const [allow,setAllow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [thread,setThread]=useState('');
  const [sent,setSent]=useState(false);
  async function send(event:FormEvent) {
    event.preventDefault();
    setBusy(true);setStatus('');
    try {
      const result = await request<{thread_id:string}>('/api/chat',{target:person.id});
      setThread(result.thread_id);
      const form = new FormData();
      form.set('thread_id',result.thread_id);
      form.set('body', story ? noteMessage(story.id,body.trim()) : thanksMessage(body.trim(),allow));
      await request('/api/chat',form);
      setSent(true);
      setStatus(story ? 'Bilhete enviado.' : 'Cartão enviado.');
    } catch (error) {
      const err = error as RequestError;
      setStatus(err.status === 403 ? 'A conversa precisa ser aceita. Seu texto continua aqui para você enviar depois.' : err.message);
    } finally { setBusy(false); }
  }
  return <form onSubmit={send} className={styles.form}>
    <label>{story ? 'Por que você lembrou dessa pessoa?' : `Agradecimento para @${person.username}`}<textarea value={body} onChange={event=>setBody(event.target.value)} rows={3} required maxLength={1000} /></label>
    {!story && <label className={styles.check}><input type="checkbox" checked={allow} onChange={event=>setAllow(event.target.checked)} /> Permitir que a pessoa publique este cartão no feed.</label>}
    <div className={styles.actions}><button className={styles.primary} disabled={busy || sent || !body.trim()}>{story ? 'Enviar bilhete' : 'Enviar agradecimento'}</button>
      {thread && <Link className={styles.secondary} href={`/chat?thread=${thread}`}>Abrir conversa</Link>}</div>
    {status && <p role="status">{status}</p>}
  </form>;
}

function Notes() {
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [person,setPerson]=useState<Person|null>(null);
  const [story,setStory]=useState<Story|null>(null);
  const {data,error}=useData<{people:Person[]}>(search && !person ? `/api/chat/people?${new URLSearchParams({q:search})}` : '');
  useEffect(()=>{const timer=setTimeout(()=>setSearch(query.trim()),300);return()=>clearTimeout(timer);},[query]);
  return <article className={styles.tile}>
    <Heading title="Indique uma história com um bilhetinho">Mande a indicação pela conversa privada. Quem receber pode responder ou guardar a história na biblioteca.</Heading>
    <div className={styles.form}><StoryPicker story={story} onPick={setStory} />
      {person ? <div className={styles.actions}><span>Para @{person.username}</span><button className={styles.secondary} onClick={()=>setPerson(null)}>Trocar pessoa</button></div>
        : <div className={styles.pick}><label>Para quem?<input placeholder="@usuário" maxLength={31} value={query} onChange={event=>setQuery(event.target.value)} /></label>
          {error && <Loading error={error} />}
          {data && !data.people.length && <p>Nenhum perfil encontrado.</p>}
          {data?.people.map(item=><button className={styles.choice} key={item.id} onClick={()=>setPerson(item)}><Avatar person={item} /> @{item.username}</button>)}</div>}
    </div>
    {person && story && <SendCard key={person.id+story.id} person={person} story={story} />}
  </article>;
}

function Common() {
  const {data,error}=useData<{people:(Person&{story_id:string;story_title:string})[]}>(hubUrl('common'));
  return <><Heading title="Leituras em comum">Encontre pessoas que favoritaram publicamente no Nookview uma história que você também favoritou.</Heading>
    {data ? <div className={styles.grid}>{data.people.length ? data.people.map(person=><article className={styles.tile} key={person.id+person.story_id}>
      <Link prefetch={false} className={styles.person} href={`/perfil/${person.username}`}><Avatar person={person} /><strong>{person.display_name??`@${person.username}`}</strong></Link>
      <p>{person.story_title}</p><Link className={styles.secondary} href={`/nookview?story=${person.story_id}`}>Conversas sobre a história <ArrowUpRight size={16} /></Link>
    </article>) : <div className={styles.empty}>Nenhum favorito em comum por enquanto. <Link href="/nookview">Abrir Nookview</Link></div>}</div> : <Loading error={error} />}</>;
}

function Conversation({messages,send,label,canPost=true}: {
  messages:Message[];send:(body:string,reply?:string)=>Promise<void>;label:string;canPost?:boolean;
}) {
  const [text,setText]=useState('');
  const [reply,setReply]=useState<Message>();
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  async function submit(event:FormEvent) {
    event.preventDefault();
    setBusy(true);setStatus('');
    try { await send(text,reply?.id);setText('');setReply(undefined); }
    catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <div className={styles.conversation}>
    {canPost && <form className={styles.form} onSubmit={submit}>
      {reply && <div className={styles.actions}><span>Respondendo a @{reply.username}</span><button className={styles.secondary} type="button" onClick={()=>setReply(undefined)}>Cancelar resposta</button></div>}
      <label>{label}<textarea rows={3} value={text} onChange={event=>setText(event.target.value)} required maxLength={1000} /></label>
      <button className={styles.primary} disabled={busy || !text.trim()}>Enviar resposta</button>
      {status && <p role="status">{status}</p>}
    </form>}
    {messages.length ? <ul className={styles.messages}>{messages.map(message=><li key={message.id}>
      <Link href={`/perfil/${message.username}`}><strong>{message.display_name??`@${message.username}`}</strong></Link>
      {message.reply_username && <small>Em resposta a @{message.reply_username}</small>}
      <p>{message.body}</p>
      {canPost && <button className={styles.secondary} type="button" onClick={()=>{
        setReply(message);
        document.getElementById('entre-nooks-conversation')?.scrollIntoView({block:'nearest'});
      }}>Responder</button>}
    </li>)}</ul> : <p className={styles.empty}>A conversa ainda está vazia.</p>}
  </div>;
}

function Week() {
  const {data,error,reload}=useData<{monday:string;question:string;canManage:boolean;messages:Message[]}>(hubUrl('week'));
  const [busy,setBusy]=useState(false);
  const [saveError,setSaveError]=useState('');
  return data ? <article className={`${styles.tile} ${styles.question}`} id="entre-nooks-conversation">
    <span className={styles.tileIcon}><MessageCircle size={22} /></span>
    <p className={styles.kicker}>Pergunta da semana</p><Heading title={data.question} />
    <Link className={styles.secondary} href={'/feed?pergunta-semanal=' + encodeURIComponent(data.question)}>
      Responder no feed
    </Link>
    {data.canManage && <details>
      <summary>Editar pergunta da semana</summary>
      <form key={data.monday + data.question} className="mt-3 space-y-2" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        const question = String(new FormData(event.currentTarget).get('question') ?? '');
        setBusy(true);
        setSaveError('');
        try {
          await request(api,{action:'weeklyQuestion',week:data.monday,question});
          reload();
        } catch (failure) {
          setSaveError(failure instanceof Error ? failure.message : 'Não foi possível salvar.');
        } finally {
          setBusy(false);
        }
      }}>
        <label className="grid gap-1">Pergunta da semana
          <textarea name="question" className="nook-input" maxLength={500} defaultValue={data.question} required />
        </label>
        <button className={styles.secondary} disabled={busy}>{busy ? 'Salvando…' : 'Salvar pergunta'}</button>
        {saveError && <p role="alert">{saveError}</p>}
      </form>
    </details>}
    <Conversation key={data.monday} label="Sua resposta" messages={data.messages} send={async(body,reply)=>{
      await request(api,{action:'say',body,reply});reload();
    }} />
  </article> : <Loading error={error} />;
}

function NewRoom({kind,onCreated}: {kind:RoomKind;onCreated:(id:string)=>void}) {
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [story,setStory]=useState<Story|null>(null);
  const [duration,setDuration]=useState(25);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  async function create(event:FormEvent) {
    event.preventDefault();
    setBusy(true);setStatus('');
    try {
      const {id}=await request<{id:string}>(api,{action:'create',kind,title,body,story:story?.id,duration});
      onCreated(id);
    } catch(error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form className={`${styles.form} ${styles.tile}`} onSubmit={create}>
    <Heading title={kind==='club'?'Novo clubinho':kind==='sprint'?'Nova sessão de escrita':'Pedir uma resenha'} />
    <label>Título<input maxLength={100} required value={title} onChange={event=>setTitle(event.target.value)} /></label>
    {kind==='sprint' ? <label>Duração<select value={duration} onChange={event=>setDuration(Number(event.target.value))}>
      <option value={25}>25 minutos</option><option value={50}>50 minutos</option>
    </select></label> : <StoryPicker story={story} onPick={setStory} own={kind==='review'} />}
    <label>{kind==='review'?'Que tipo de retorno você procura?':kind==='sprint'?'O que você pretende escrever?':'Deixe um convite para quem quiser ler'}
      <textarea value={body} onChange={event=>setBody(event.target.value)} maxLength={600} rows={3} required={kind==='review'} /></label>
    <button className={styles.primary} disabled={busy || !title.trim() || (kind!=='sprint' && !story)}>Publicar convite</button>
    {status && <p role="status">{status}</p>}
  </form>;
}

function RemainingTime({endsAt,onTick}: {endsAt:string;onTick?:(finished:boolean)=>void}) {
  const [seconds,setSeconds]=useState(()=>Math.max(0,Math.ceil((Date.parse(endsAt)-Date.now())/1000)));
  useEffect(()=>{
    function tick() {
      const remaining=Math.max(0,Math.ceil((Date.parse(endsAt)-Date.now())/1000));
      setSeconds(remaining);
      if (!remaining) onTick?.(true);
    }
    tick();
    const interval=setInterval(tick,1000);
    return()=>clearInterval(interval);
  },[endsAt,onTick]);
  return <p className={styles.timer}><Clock size={20} aria-hidden /> {seconds ? `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}` : 'Sessão encerrada'}</p>;
}

function RoomPreview({room}: {room:Room}) {
  return <><div className={styles.actions}><span className={styles.kicker}>@{room.username}</span><span>{room.members} {room.members===1?'participante':'participantes'}</span></div>
    <h3>{room.title}</h3>{room.body && <p className={styles.text}>{room.body}</p>}
    {room.story_id && room.story_title && <Cover story={{id:room.story_id,title:room.story_title,cover_url:room.story_cover,cover_orientation:room.story_orientation}} />}
    {room.kind!=='sprint' && <p className={styles.meta}>Até {dateFormatter.format(new Date(room.ends_at))}</p>}</>;
}

function RoomPanel({id,onBack}: {id:string;onBack:()=>void}) {
  const [chapter,setChapter]=useState('');
  const [busy,setBusy]=useState(false);
  const [finished,setFinished]=useState(false);
  const [status,setStatus]=useState('');
  const {data,error,reload}=useData<RoomDetails>(hubUrl('room',{id,...(chapter?{chapter}:{})}));
  async function membership(joined: boolean) {
    setBusy(true);setStatus('');
    try { await request(api,{action:joined?'leave':'join',room:id});reload(); }
    catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  const active=Boolean(data?.room.active && !finished);
  return <>
    <button className={styles.secondary} onClick={onBack}>Voltar aos encontros</button>
    {data ? <article className={styles.tile} id="entre-nooks-conversation">
      <RoomPreview room={data.room} />
      {data.room.kind==='sprint' && <RemainingTime endsAt={data.room.ends_at} onTick={setFinished} />}
      <div className={styles.actions}>
        {!data.room.owner && (active || Boolean(data.room.joined)) && <button className={styles.primary} disabled={busy}
          onClick={()=>void membership(Boolean(data.room.joined))}>{data.room.joined?'Sair do encontro':'Participar'}</button>}
        {data.chapters.length>0 && <label>Conversa<select value={chapter} onChange={event=>setChapter(event.target.value)}>
          <option value="">Sem spoilers · conversa geral</option>{data.chapters.map(ch=><option value={ch.id} key={ch.id}>Spoilers · {ch.title}</option>)}
        </select></label>}
      </div>
      {status && <p role="status">{status}</p>}
      <Conversation key={chapter} label={data.room.kind==='review'?'Escreva sua resenha':data.room.kind==='sprint'?(active?'Conte no que está trabalhando':'Conte como foi sua sessão'):'Deixe um comentário'}
        messages={data.messages} canPost={Boolean(data.room.joined && (active || data.room.kind==='sprint'))}
        send={async(body,reply)=>{await request(api,{action:'say',room:id,chapter:chapter||null,body,reply});reload();}} />
    </article> : <Loading error={error} />}
  </>;
}

function Rooms({kind,initialRoom}: {kind:RoomKind;initialRoom:string|null}) {
  const [create,setCreate]=useState(false);
  const [id,setId]=useState(initialRoom);
  const [filter,setFilter]=useState('');
  const {data,error,reload}=useData<{rooms:Room[]}>(id ? '' : hubUrl('rooms',{kind}));
  if (id) return <RoomPanel id={id} key={id} onBack={()=>{setId(null);reload();}} />;
  const filtered=data?.rooms.filter(room=>`${room.title} ${room.story_title??''} ${room.body}`.toLocaleLowerCase('pt-BR').includes(filter.toLocaleLowerCase('pt-BR')));
  return <>
    <div className={styles.sectionTop}><Heading title={roomLabels[kind]}>{roomDescriptions[kind]}</Heading>
      {data && <button className={styles.primary} onClick={()=>setCreate(value=>!value)}><Plus size={18} /> {create?'Fechar formulário':'Criar convite'}</button>}</div>
    {create && <NewRoom kind={kind} onCreated={room=>{setCreate(false);setId(room);}} />}
    {kind==='review' && Boolean(data?.rooms.length) && <label>Buscar pedidos de resenha<input value={filter} onChange={event=>setFilter(event.target.value)} placeholder="História ou tipo de retorno" /></label>}
    {filtered ? <div className={styles.grid}>{filtered.length ? filtered.map(room=><article key={room.id} className={styles.tile}>
      <RoomPreview room={room} />{kind==='sprint'&&<RemainingTime endsAt={room.ends_at} />}
      <button type="button" className={styles.secondary} onClick={()=>setId(room.id)}>Abrir encontro <ArrowUpRight size={16} /></button>
    </article>) : <p className={styles.empty}>Nenhum encontro encontrado.</p>}</div> : <Loading error={error} />}
  </>;
}

function QuestionStoryPicker({ id, onPick }: { id: string; onPick: (value: string) => void }) {
  const [story, setStory] = useState<Story|null>(null);
  return <StoryPicker story={id ? story : null} own onPick={value => { setStory(value); onPick(value?.id ?? ''); }} />;
}

export default function EntreNooks() {
  const params=useSearchParams();
  const [selected,setSelected]=useState<View>();
  const view=selected ?? tabs.find(tab=>tab.id===params.get('view'))?.id ?? 'month';
  const room=selected ? null : params.get('room');
  return <main className={styles.page}>
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <span className={styles.kicker}>Comunidade Nooklie</span>
        <h1>Entre<br /><em>Nooks.</em></h1>
        <p>Troque histórias e escreva em companhia.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/desafios" className={styles.secondary}>Desafios de escrita</Link>
          <Link href="/labs/correio" className={styles.secondary}>Correio Literário</Link>
        </div>
      </div>
      <div className={styles.sky} aria-hidden><div className={styles.halo} /><NooklieCloud className={styles.heroCloud} size="100%" /><span className={styles.sparkOne}>✦</span><span className={styles.sparkTwo}>✧</span><span className={styles.sparkThree}>✦</span></div>
    </header>
    <nav className={styles.tabs} aria-label="Seções de Entre Nooks">
      {tabs.map(({id,name,icon:Icon})=><button type="button" key={id} aria-pressed={view===id} onClick={()=>setSelected(id)}><Icon size={19} aria-hidden />{name}</button>)}
    </nav>
    <section className={styles.content} aria-label={tabs.find(tab=>tab.id===view)?.name}>
      {view==='month' && <MonthView />}
      {view==='questions' && <QuestionBoxes key={params.get('caixinha') ?? 'mine'} active={params.get('caixinha')}
        storyPicker={(id,onPick) => <QuestionStoryPicker id={id} onPick={onPick} />} />}
      {view==='week' && <Week />}
      {view==='notes' && <Notes />}
      {view==='common' && <Common />}
      {(view==='club'||view==='sprint'||view==='review') && <Rooms kind={view} key={view} initialRoom={room} />}
    </section>
  </main>;
}
