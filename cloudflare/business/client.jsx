import {render} from 'preact'
import {useState,useEffect} from 'preact/hooks'
import Sky from '../../app/planos/writing-tools'
import Cosmo from '../../app/planos/editorial-tools'
import {workspaces} from '../../app/planos/plan-data'
const labels={report:'Relatório das minhas obras',docs:'Arquivo de versões e edição',beta:'Rodadas e aprovações',support:'Suporte técnico da equipe',library:'Estantes, grifos e notas',radar:'Buscas salvas',alerts:'Avisos por obra'}
async function get(path){
 const r=await fetch(path,{cache:'no-store'})
 if(!r.ok)throw Error('Não foi possível carregar os dados.')
 return r.json()
}
async function post(path,data,id){
 const r=await fetch('/nookbusiness/'+path,{method:'POST',headers:{'X-Business':id,'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!r.ok)throw Error(r.status===409?'O arquivo está cheio.':'Falha ao salvar. Confira o tamanho do conteúdo e a sessão.')
}
function Panel({kind,id}){
 const [msg,status]=useState(''),[data,set]=useState(null),[pref,change]=useState({}),[filter,select]=useState('reading'),[term,search]=useState(''),[tool,pick]=useState(kind==='beta'?'beta':'import'),[chapters,edit]=useState([{title:'Capítulo 1',text:'',cover:'',date:''}]),[version,reset]=useState(0),[news,update]=useState({}),[busy,wait]=useState(false)
 const api=p=>get('/nookbusiness/'+p)
 async function run(action){
  if(busy)return
  wait(true);status('')
  try{await action()}catch(e){status(e.message)}finally{wait(false)}
 }
 async function save(key,value){
  await post('settings',{key,value:JSON.stringify(value)},id)
  change({...pref,[key]:value});status('Salvo na sua conta.')
 }
 async function count(key){
  const raw=await get('/api/stories/'+encodeURIComponent(key)),story=raw.story||raw
  return (story.chapters||[]).filter(c=>c.published).length
 }
 async function load(){
  if(kind==='report')return set(await api('report'))
  if(kind==='docs'||kind==='beta')return set(await api('files'))
  const p=await api('prefs'),prefs={radar:JSON.parse(p.radar||'[]'),notes:JSON.parse(p.notes||'{}'),alerts:JSON.parse(p.alerts||'{}')}
  change(prefs)
  if(kind==='radar')return set([])
  const {items=[]}=await get('/api/library')
  if(kind==='library')return set({items,highlights:await api('highlights')})
  set(items)
  const updates={}
  for(const row of items.filter(i=>Object.hasOwn(prefs.alerts,i.story_id)).slice(0,10)){
   try{updates[row.story_id]=await count(row.story_id)}catch{}
  }
  update(updates)
 }
 useEffect(()=>{if(!['snapshot','support'].includes(kind))run(load)},[])
 async function archive(list){
  if(!list.some(c=>c.text.trim()))throw Error('Abra um texto antes de salvar.')
  await post('files',{chapters:list},id)
  status('Versão salva no arquivo do NookDocs.')
  if(kind!=='snapshot')set(await api('files'))
 }
 if(kind==='snapshot')return <div className="snapshot"><button disabled={busy} onClick={()=>run(async()=>{
  const area=document.querySelector('textarea[aria-label="Manuscrito"]')
  if(!area||area.readOnly)throw Error('Abra o modo de edição.')
  await archive([{title:document.querySelector('input[aria-label="Título do documento"]')?.value||'Documento',text:area.value,date:'',cover:''}])
 })}>Salvar versão privada</button> <span role="status">{msg}</span></div>
 if(kind==='support')return <button onClick={()=>{
  const form=document.querySelector('main form')
  if(!form)return
  form.elements.category.value='bug'
  if(!form.elements.subject.value.startsWith('[NookBusiness]'))form.elements.subject.value='[NookBusiness] '+form.elements.subject.value
  form.elements.details.focus()
 }}>Suporte NookBusiness · Preencher categoria e assunto</button>
 function body(){
  if(!data)return busy?'Carregando…':<button onClick={()=>run(load)}>Tentar novamente</button>
  if(kind==='report')return <><p>Últimos 30 dias · Cada pessoa conta uma vez por obra. Suas visitas ficam de fora.</p>{!data.length?'Nenhuma obra ainda.':data.map(r=><p><b>{r.title}</b><br/>{r.views} visitantes · {r.readers} leitores · {r.days} dias com leitura</p>)}</>
  if(kind==='radar')return <>
    <button onClick={()=>run(async()=>{
     const params=new URLSearchParams(location.search);params.delete('page')
     const query=document.querySelector('.explore-hero input')?.value.trim()
     if(query)params.set('q',query)
     if(!params.size)throw Error('Digite uma busca ou escolha filtros.')
     await save('radar',[...new Set(['?'+params,...pref.radar])].slice(0,30))
    })}>Salvar busca atual</button>
    {pref.radar.map(v=><p><a href={'/explorar'+v}>{[...new URLSearchParams(v).values()].join(' · ')}</a> <button onClick={()=>run(()=>save('radar',pref.radar.filter(x=>x!==v)))}>Excluir</button></p>)}</>
  if(kind==='library'){
   const rows=data.items.filter(i=>(i.reading_status||(i.reading_completed?'completed':i.chapter_id||i.progress_percent>0?'reading':'unread'))===filter)
   return <><select aria-label="Estante automática" value={filter} onChange={e=>select(e.target.value)}><option value="reading">Retomar leitura</option><option value="unread">Ainda não comecei</option><option value="completed">Já li</option></select>
   <div className="rows">{rows.length?rows.map(i=><p><a href={'/historia/'+i.story_id}>{i.story_title}</a></p>):'Estante vazia.'}</div>
   <h3>Meus últimos 500 grifos</h3><input type="search" placeholder="Pesquisar grifos e notas" onInput={e=>search(e.target.value.toLowerCase())}/>
   <div className="rows">{data.highlights.filter(h=>(h.quote+' '+(pref.notes[h.id]||'')).toLowerCase().includes(term)).map(h=><p key={h.id}><a href={'/capitulo/'+h.chapter_id}>{h.quote}</a><textarea aria-label="Nota" maxLength={1000} defaultValue={pref.notes[h.id]||''}/><button onClick={e=>{const value=e.currentTarget.previousElementSibling.value;run(()=>save('notes',{...pref.notes,[h.id]:value}))}}>Salvar nota</button></p>)}</div></>
  }
  if(kind==='alerts')return <><p>Acompanhe até 10 obras da biblioteca. Os capítulos novos são conferidos ao abrir este painel.</p><div className="rows">{data.map(i=>{
   const key=i.story_id,on=Object.hasOwn(pref.alerts,key),n=news[key]-pref.alerts[key]
   return <p><a href={'/historia/'+key}>{i.story_title}</a> {n>0&&<button onClick={()=>run(()=>save('alerts',{...pref.alerts,[key]:news[key]}))}>{n} novos · Marcar como lidos</button>} <button onClick={()=>run(async()=>{
    const next={...pref.alerts}
    if(on)delete next[key]
    else{if(Object.keys(next).filter(k=>data.some(d=>d.story_id===k)).length>=10)throw Error('Desative outro aviso primeiro.');next[key]=await count(key)}
    await save('alerts',next)
   })}>{on?'Desativar aviso':'Ativar aviso'}</button></p>
  })}</div></>
  const beta=kind==='beta'
  return <><p>{beta?'Abra uma versão salva no NookDocs. O formulário e as aprovações são um ensaio nesta aba, sem envio de convites.':'Guarde até 50 versões de 500 KB. Salvar uma cópia não altera o documento original. Para guardar o texto aberto, use “Salvar versão privada” no editor.'}</p>
  <div className="rows">{data.map(f=><p key={f.id}>{f.title} · {f.created} UTC <button onClick={()=>run(async()=>{
   if(chapters.some(c=>c.text)&&!confirm('Substituir o texto de trabalho pela versão salva?'))return
   edit(await api('files/'+f.id));reset(v=>v+1);pick(beta?'beta':'review')
  })}>Abrir</button> {!beta&&<button onClick={()=>run(async()=>{if(confirm('Excluir esta versão?')){await post('files',{remove:f.id},id);await load()}})}>Excluir</button>}</p>)}</div>
  {!beta&&<button onClick={()=>run(()=>archive(chapters))}>Salvar cópia dos capítulos</button>}
  <p>{workspaces.flatMap(g=>g.tools).filter(([key])=>(beta?['beta','approval']:['import','review','style','release','edition','handoff']).includes(key)).map(([key,label])=><button aria-pressed={key===tool} onClick={()=>pick(key)}>{label}</button>)}</p>
  <section key={version} className="plans-work"><div hidden={!['import','review','style','release'].includes(tool)}><Sky tool={tool} chapters={chapters} setChapters={edit}/></div><div hidden={!['beta','approval','edition','handoff'].includes(tool)}><Cosmo tool={tool} chapters={chapters}/></div></section></>
 }
 return <div className="plans-page"><fieldset disabled={busy}>{body()}</fieldset><p role="status">{msg}</p></div>
}
export function mount(slot,kind,id){
 if(!labels[kind])return render(<Panel kind={kind} id={id}/>,slot)
 const box=document.createElement('details'),label=document.createElement('summary'),content=document.createElement('div')
 label.textContent=labels[kind]+' · NookBusiness'
 box.append(label,content);slot.append(box)
 box.ontoggle=()=>{if(box.open&&!content.childNodes.length)render(<Panel kind={kind} id={id}/>,content)}
}
