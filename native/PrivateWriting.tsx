import React,{useEffect,useState} from 'react'
import {View,Text} from 'react-native'
import {randomUUID} from 'expo-crypto'
import {gzipSync,gunzipSync,strToU8,strFromU8} from 'fflate/browser'
import {toByteArray,fromByteArray} from 'base64-js'
import {Action,Field,Label,Page,Status,Tabs,Colors,Navigate,messageOf,useResource,styles} from './NativeUI'
import {api,send} from './pilot-api'
import {escapeHtml} from './chapter-glossary'
import {ChapterPreview} from './NativeReader'
import {Alert} from './NativeChrome'
import {panel} from './NativePanels'
type PageProps={colors:Colors;navigate:Navigate;id?:string}
type Chapter={name:string;html:string;words:number}
type Book={title:string;folder:string;goal:number;done:boolean;chapters:Chapter[];thumb?:string}
const blank=():Chapter=>({name:'',html:'',words:0})
const base='/nookme/books'
function plain(s:string){return s.replace(/<br\s*\/?>/gi,'\n').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&')}
function summary(s:string){try{return JSON.parse(s)}catch{return null}}
export function NookMe({colors:c,navigate,id,writing}:PageProps&{writing:React.RefObject<boolean>}){
 const [offset,page]=useState(0)
 const shelf=useResource<{owner:string;books:{id:string;summary:string}[]}>(!id?base+'?offset='+offset:id==='novo'?base+'?check=1':null)
 const [entry,set]=useState<{id:string;owner:string;book:Book;rev:number}>()
 const [index,select]=useState(0),[error,fail]=useState(''),[busy,wait]=useState(false),[dirty,mark]=useState(false)
 useEffect(()=>{
 let live=true
 if(id==='novo'&&shelf.value)set({id:randomUUID(),owner:shelf.value.owner,rev:0,book:{title:'',folder:'',goal:0,done:false,chapters:[blank()]}})
 else if(id&&id!=='novo'){
 wait(true)
 void api<{owner:string;rev:number;payload:string}>(base+'?id='+encodeURIComponent(id)).then(({owner,rev,payload})=>{
 if(!live)return
 if(payload.includes('.'))throw Error('Abra a obra com senha no site.')
 const book=JSON.parse(strFromU8(gunzipSync(toByteArray(payload))))
 if(!book?.chapters?.[0])throw Error('Documento inválido.')
 set({id,owner,rev,book})
 }).catch(e=>{if(live)fail(messageOf(e))}).finally(()=>{if(live)wait(false)})
 }
 return ()=>{live=false}
 },[id,shelf.value])
 const b=entry?.book,ch=b?.chapters[index]
 function update(p:Partial<Book>){
 if(!entry||busy)return
 set({...entry,book:{...entry.book,...p}});mark(true);writing.current=true;fail('')
 }
 function revise(p:Partial<Chapter>){if(b)update({chapters:b.chapters.map((a,i)=>i===index?{...a,...p}:a)})}
 async function save(){
 if(busy||!entry||!b)return
 wait(true);fail('')
 try{
 const {title,folder,thumb,done,chapters}=b
 const summary=JSON.stringify({title,folder,thumb,done,count:chapters.length,words:chapters.reduce((sum,a)=>sum+a.words,0)})
 const payload=fromByteArray(gzipSync(strToU8(JSON.stringify(b)),{level:3}))
 if(payload.length>1800000)throw Error('Esta obra ultrapassou o limite do NookMe.')
 const {rev}=await send<{rev:number}>(base+'?id='+entry.id,{owner:entry.owner,rev:entry.rev,summary,payload})
 set({...entry,rev});mark(false);writing.current=false
 }catch(e){fail((e as {status?:number}).status===409?'A obra mudou em outra sessão. Copie suas alterações antes de reabrir.':messageOf(e))}finally{wait(false)}
 }
 return <Page colors={c}><Label title colors={c}>NookMe</Label>
 <Label colors={c} muted>Estante privada · Só você pode ler estas obras.</Label>
 <Status colors={c} busy={busy||shelf.busy} error={error||shelf.error}/>
 {!id&&<>
 <Action colors={c} primary label="Nova obra privada" onPress={()=>navigate('/nookme/novo')}/>
 {shelf.value?.books.slice(0,50).map(row=>{const s=summary(row.summary);return <Action key={row.id} colors={c} disabled={!s||s.locked} label={s?.locked?'Protegida por senha · Abra no site':s?.title||'Sem título'} onPress={()=>navigate('/nookme/'+row.id)}/>})}
 {offset>0&&<Action colors={c} label="Anterior" onPress={()=>page(offset-50)}/>}
 {(shelf.value?.books.length||0)>50&&<Action colors={c} label="Próxima" onPress={()=>page(offset+50)}/>}</>}
 {b&&ch&&<>
 <Field colors={c} editable={!busy} placeholder="Título da obra" maxLength={150} value={b.title} onChangeText={title=>update({title})}/>
 <Tabs colors={c} items={b.chapters.map((_,i)=>String(i+1))} value={String(index+1)} change={v=>select(Number(v)-1)}/>
 <Field colors={c} editable={!busy} placeholder="Nome do capítulo" value={ch.name} onChangeText={name=>revise({name})}/>
 {/<(?!br\s*\/?>)/i.test(ch.html)?<><ChapterPreview colors={c} html={ch.html}/><Label colors={c} muted>Para preservar a formatação, edite este trecho no site ou adicione outro capítulo.</Label></>:
 <Field colors={c} editable={!busy} multiline placeholder="Comece a escrever…" style={{minHeight:260,lineHeight:25,borderWidth:0,backgroundColor:c.bg}} value={plain(ch.html)} onChangeText={v=>revise({html:escapeHtml(v).replaceAll('\n','<br>'),words:v.match(/\S+/g)?.length||0})}/>}
 <Label colors={c} muted>{ch.words} palavras · {dirty?'Não salvo':entry?.rev?'Salvo só para mim':'Nova obra'}</Label>
 <Action colors={c} primary label="Salvar só para mim" disabled={!dirty||busy} onPress={()=>void save()}/>
 <Action colors={c} label="Adicionar capítulo" disabled={busy} onPress={()=>{update({chapters:[...b.chapters,blank()]});select(b.chapters.length)}}/>
 <Action colors={c} label="Minha estante" onPress={()=>navigate('/nookme')}/></>}
 </Page>
}
type Role={label:string;n:number}
type Call={title:string;pitch:string;id:string;username:string;roles:Role[];questions:string[];opened:number}
type CastData={viewer:string;owner:boolean;stories?:{id:string;title:string}[];calls?:Call[];call?:Call;entries:{id:string;name:string;role:number;answers:string;status:string;username:string}[];cast:{name:string;role:number}[];counts:{role:number;n:number}[]}
const tabs=['Abertas','Minhas obras','Enviadas','Criar Apply Fic'],keys=['open','mine','sent','create']
export function Cast({colors:c,navigate,id,tab='open',offset}:PageProps&{tab?:string;offset:number}){
 const query=(id?'?id='+encodeURIComponent(id):'?tab='+encodeURIComponent(tab))+'&offset='+offset
 const url='/nookcast/api'+query
 const data=useResource<CastData>(url),d=data.value,call=d?.call
 const [story,choose]=useState(''),[title,name]=useState(''),[pitch,describe]=useState(''),[roles,list]=useState([{label:'',n:1}]),[questions,ask]=useState(['']),[role,pick]=useState(-1),[answers,answer]=useState<string[]>([])
 const [busy,wait]=useState(false),[error,fail]=useState('')
 async function perform(action:string,fields:object={}){
 if(!d?.viewer||busy)return
 wait(true);fail('')
 try{
 const res=await send<{id:string}>(url,{action,...fields,viewer:d.viewer})
 if(action==='create')navigate('/nookcast?id='+encodeURIComponent(res.id))
 else await data.refresh()
 }catch(e){fail(messageOf(e))}finally{wait(false)}
 }
 const button=(label:string,fn:()=>void,primary=false,disabled=false)=><Action colors={c} label={label} primary={primary} disabled={busy||disabled} onPress={fn}/>
 const more=(d?.calls?.length||0)>20||!!(d?.owner&&d.entries.length>10)
 const step=id?10:20
 const move=(n:number)=>navigate('/nookcast'+query.replace(/offset=.*/,'offset='+n))
 return <Page colors={c}><Label colors={c} title>Apply Fics</Label>
 <Tabs colors={c} items={tabs} value={id?'':tabs[keys.indexOf(tab)]} change={v=>navigate('/nookcast?tab='+keys[tabs.indexOf(v)])}/>
 <Status colors={c} busy={busy||data.busy} error={error||data.error} empty={d?.calls?.length===0?'Nenhuma seleção aqui ainda.':undefined}/>
 {d?.calls?.slice(0,20).map(a=><View key={a.id} style={panel(c)}><Label colors={c}>@{a.username}</Label><Text style={{color:c.fg}} numberOfLines={3}>{a.pitch}</Text>{button(a.title,()=>navigate('/nookcast?id='+a.id),true)}</View>)}
 {d?.stories&&<>
 <Label colors={c}>Escolha uma obra. A chamada será pública mesmo para rascunhos.</Label>
 {!d.stories.length&&button('Criar história',()=>navigate('/criar'))}
 {d.stories.map(s=><View key={s.id}>{button(s.title,()=>choose(s.id),story===s.id)}</View>)}
 <Field colors={c} placeholder="Título da seleção" value={title} onChangeText={name} maxLength={90}/>
 <Field colors={c} multiline placeholder="Enredo e regras" value={pitch} onChangeText={describe} maxLength={1500}/>
 <Label colors={c}>Papéis e número de vagas</Label>
 {roles.map((r,i)=><View key={i} style={styles.row}><Field colors={c} style={{flex:1}} placeholder="Papel" maxLength={80} value={r.label} onChangeText={label=>list(roles.map((x,j)=>i===j?{...x,label}:x))}/><Field colors={c} keyboardType="number-pad" maxLength={2} value={String(r.n||'')} onChangeText={v=>list(roles.map((x,j)=>i===j?{...x,n:Math.min(30,Number(v)||0)}:x))}/></View>)}
 {roles.length<15&&button('Adicionar papel',()=>list([...roles,{label:'',n:1}]))}
 {questions.map((q,i)=><Field key={i} colors={c} placeholder="Pergunta sobre o personagem" value={q} maxLength={120} onChangeText={v=>ask(questions.map((x,j)=>i===j?v:x))}/>)}
 {questions.length<12&&button('Adicionar pergunta',()=>ask([...questions,'']))}
 {button('Abrir inscrições',()=>void perform('create',{story,title,pitch,roles,questions}),true,!story||!title.trim()||!pitch.trim()||roles.some(r=>!r.label.trim()||!r.n)||questions.some(q=>!q.trim()))}</>}
 {call&&d&&<>
 <Label title colors={c}>{call.title}</Label><Label colors={c}>{call.pitch}</Label>
 {call.roles.map((r,i)=>{const n=r.n-(d.counts.find(x=>x.role===i)?.n||0);return <View key={i}>{button(r.label+' · '+n+' livre(s)',()=>pick(i),role===i,!n||d.owner||!call.opened||!!d.entries.length)}</View>})}
 {d.cast.map((x,i)=><Label key={i} colors={c}>{x.name} · {call.roles[x.role]?.label}</Label>)}
 {d.owner&&button(call.opened?'Encerrar inscrições':'Reabrir inscrições',()=>void perform(call.opened?'close':'open'))}
 {d.entries.slice(0,10).map((x,i)=><View key={i} style={panel(c)}><Label colors={c}>{x.name} · {call.roles[x.role]?.label} · {d.owner?'@'+x.username:({yes:'No elenco',no:'Não selecionado',pending:'Em análise'} as Record<string,string>)[x.status]}</Label>
 {call.questions.map((q,j)=><Label key={j} colors={c}>{q} — {summary(x.answers)?.[j]}</Label>)}
 {d.owner&&['yes','no'].map((action,j)=><View key={action}>{button(j?'Recusar':'Selecionar',()=>Alert.alert('Confirmar decisão?', 'A pessoa receberá uma notificação.',[{text:'Voltar'},{text:'Confirmar',onPress:()=>void perform(action,{entry:x.id})}]))}</View>)}</View>)}
 {!d.owner&&!d.entries.length&&!!call.opened&&<>
 <Field colors={c} placeholder="Nome do personagem" value={title} onChangeText={name} maxLength={70}/>
 {call.questions.map((q,i)=><View key={i}><Label colors={c}>{q}</Label><Field colors={c} multiline maxLength={1500} value={answers[i]||''} onChangeText={v=>answer(call.questions.map((_,j)=>i===j?v:answers[j]||''))}/></View>)}
 {button('Enviar ficha',()=>void perform('apply',{role,name:title,answers:call.questions.map((_,i)=>answers[i])}),true,role<0||!title.trim()||call.questions.some((_,i)=>!answers[i]?.trim()))}</>}</>}
 {offset>0&&button('Anterior',()=>move(Math.max(0,offset-step)))}
 {more&&button('Próxima',()=>move(offset+step))}
 </Page>
}
