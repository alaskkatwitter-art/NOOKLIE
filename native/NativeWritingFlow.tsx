import {Banner,Intro,Heading,Metrics,panel,Choices} from './NativePanels';
import type {StoryMetadata} from '../lib/stories/metadata';
import {ChapterPreview} from './NativeReader';
import { Alert, Timeline } from './NativeChrome';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Switch, Text, View, Pressable } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { type Colors, type Navigate, Action, Field, Glyph, Label, Page, Status, Tabs, attach, dateOf, messageOf, styles, useResource } from './NativeUI';
import { type Book, Cover } from './NativeDiscovery';
import { queryPath, send } from './pilot-api';
import { definitionLimit, escapeHtml, markChapterTerm } from './chapter-glossary';

type Chapter = {id:string;title:string;body?:string;published?:boolean;scheduled_for?:string;author_notes?:string};
const ratings = ['Livre','10','12','14','16','18'];
const stages = ['Sua história','Capa e descoberta','Avisos e permissões'];
const formats = {romance:'Romance',novela:'Novela',conto:'Conto',coletanea:'Coletânea',poesia:'Poesia'};
const kinds = {original:'Obra original',fanfic:'Fanfic'};
const permissionLabels = {
  work_has_ai:'A obra contém conteúdo de IA',
  cover_has_ai:'A capa contém conteúdo de IA',
  accepts_translation:'Aceito propostas de tradução',
  allows_download:'Permito baixar a obra',
};

export function NativeCreateStory({colors,navigate,au}:{au?:boolean;colors:Colors;navigate:Navigate}) {
  const [step,setStep]=useState(0);
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [status,setStatus]=useState('Em andamento');
  const [genre,setGenre]=useState('');
  const [kind,setKind]=useState<keyof typeof kinds>('original');
  const [format,setFormat]=useState<keyof typeof formats>();
  const [permissions,setPermissions]=useState({
    work_has_ai:false,cover_has_ai:false,accepts_translation:false,allows_download:false,
  });
  const [rating,setRating]=useState('');
  const [tags,setTags]=useState('');
  const [warnings,setWarnings]=useState('');
  const [fandom,setFandom]=useState('');
  const [cover,setCover]=useState<ImagePicker.ImagePickerAsset>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function choose() {
    try {
      const data=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[2,3],quality:.85});
      if (!data.canceled) setCover(data.assets[0]);
    } catch (error) {setError(messageOf(error));}
  }
  async function save() {
    if (busy || !title.trim() || !description.trim()) return;
    setError('');setBusy(true);
    try {
      const form=new FormData();
      for(const [key,value] of Object.entries({title:title.trim(),description:description.trim(),status,genre,rating,tags:au?['NookAU',...tags.split(',').filter(t=>t.trim()&&t.trim().toLowerCase()!=='nookau')].join(','):tags,
        content_warnings:warnings,has_content_warnings:Boolean(warnings.trim()),fandom,story_kind:kind,
        story_format:kind==='original' ? format ?? '' : '',cover_orientation:'portrait',...permissions})) form.append(key,String(value));
      if (cover) attach(form,'cover',cover);
      const result=await send<{story:{id:string}}>('/api/stories/create',form);
      navigate(au?queryPath('/capitulo/novo',{historia:result.story.id,au:'1'}):'/editar-historia/'+result.story.id);
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>{au?'Criar AU':'Nova história'}</Label>
    {au&&<Label colors={colors} muted>A tag NookAU será adicionada automaticamente. Em seguida, monte a primeira parte.</Label>}
    <Tabs colors={colors} items={stages} value={stages[step]} change={value=>{
      if (value===stages[0] || (title.trim() && description.trim())) setStep(stages.indexOf(value));
      else setError('Preencha o título e a sinopse primeiro.');
    }}/>
    <View style={[styles.card,{borderColor:colors.border}]}>
      {step===0 && <>
        <Label colors={colors}>Título</Label><Field colors={colors} placeholder="Título da história" value={title} onChangeText={setTitle} maxLength={150}/>
        <Label colors={colors}>Sinopse</Label><Field colors={colors} placeholder="Escreva a sinopse" value={description} onChangeText={setDescription} multiline maxLength={5000}/>
        <Label colors={colors}>Tipo de obra</Label>
        <Tabs colors={colors} items={Object.values(kinds)} value={kinds[kind]} change={value=>setKind(value===kinds.original ? 'original' : 'fanfic')}/>
        {kind==='original' && <View style={styles.wrap}>{Object.entries(formats).map(([key,label])=><Action key={key} colors={colors}
          label={label} primary={key===format} onPress={()=>setFormat(key as keyof typeof formats)}/>)}</View>}
        <Label colors={colors}>Status da história</Label>
        <Tabs colors={colors} items={['Em andamento','Concluída']} value={status} change={setStatus}/>
      </>}
      {step===1 && <>
        <Label colors={colors}>Capa</Label>
        {cover && <Image source={{uri:cover.uri}} style={{height:190,width:'100%'}} resizeMode="contain"/>}
        <Action colors={colors} label={cover ? 'Trocar capa' : 'Escolher capa'} icon="image-outline" onPress={()=>void choose()}/>
        <Field colors={colors} placeholder="Gênero" value={genre} onChangeText={setGenre} maxLength={80}/>
        {kind==='fanfic' && <Field colors={colors} placeholder="Fandom" value={fandom} onChangeText={setFandom} maxLength={200}/>}
        <Field colors={colors} placeholder="Tags separadas por vírgula" value={tags} onChangeText={setTags}/>
      </>}
      {step===2 && <>
        <Label colors={colors}>Classificação indicativa</Label>
        <View style={styles.wrap}>{ratings.map(item=><Action key={item} colors={colors} label={item} primary={item===rating} onPress={()=>setRating(item)}/>)}</View>
        <Label colors={colors}>Avisos de conteúdo</Label>
        <Field colors={colors} placeholder="Avisos relevantes (opcional)" multiline value={warnings} onChangeText={setWarnings} maxLength={2000}/>
        {(Object.keys(permissionLabels) as (keyof typeof permissionLabels)[]).map(key=><View key={key} style={styles.row}>
          <Text style={{flex:1,color:colors.fg}}>{permissionLabels[key]}</Text>
          <Switch accessibilityLabel={permissionLabels[key]} value={permissions[key]} trackColor={{true:colors.accent}}
            onValueChange={value=>setPermissions(old=>({...old,[key]:value}))}/>
        </View>)}
      </>}
    </View>
    <Status colors={colors} error={error}/>
    <View style={styles.wrap}>
      {step>0 && <Action colors={colors} label="Etapa anterior" disabled={busy} onPress={()=>{setError('');setStep(step-1);}}/>}
      <Action colors={colors} primary label={busy ? 'Criando…' : step===2 ? 'Criar história' : 'Continuar'}
        disabled={busy || !title.trim() || !description.trim()}
        onPress={step===2 ? ()=>void save() : ()=>{setError('');setStep(step+1);}}/>
    </View>
  </Page>;
}

type MyStory=Book & {
  status:string; chapters_count?:number; fandom?:string; editorial_status?:string;
  views_count?:number; readers_count?:number; likes_count?:number;
};
const publicationLabels:Record<string,string>={
  published:'Publicada',publicada:'Publicada',published_story:'Publicada',
  scheduled:'Agendada',unpublished:'Despublicada',draft:'Rascunho',
};
const storiesTabs=['Todas','Publicadas','Rascunhos','Agendadas','Despublicadas'];

export function NativeMyStories({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const data=useResource<{stories:MyStory[]}>('/api/my-stories');
  const [tab,select]=useState('Todas');
  const [search,setSearch]=useState('');
  const stories=data.value?.stories ?? [];
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const term=normalize(search);
  const status=(story:MyStory)=>publicationLabels[String(story.status).toLowerCase()] ?? 'Rascunho';
  const total=(label:string)=>stories.filter(story=>status(story)===label).length;
  const filter:Record<string,string>={Publicadas:'Publicada',Rascunhos:'Rascunho',Agendadas:'Agendada',Despublicadas:'Despublicada'};
  const filtered=stories.filter(story=>(tab==='Todas' || status(story)===filter[tab]) && normalize(story.title).includes(term));
  return <Timeline data={filtered} keyExtractor={story=>story.id} style={{flex:1,backgroundColor:colors.bg}}
    contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
    ListHeaderComponent={<View style={{gap:14}}>
      <Banner colors={colors}>
        <Intro colors={colors} title="Minhas histórias" kicker="Escrita" icon="library-outline"/>
        <Metrics colors={colors} values={{Publicadas:total('Publicada'),Rascunhos:total('Rascunho')}}/>
        <Action colors={colors} label="Nova história" primary icon="add" onPress={()=>navigate('/criar')}/>
      </Banner>
      <Field colors={colors} accessibilityLabel="Buscar minhas histórias" placeholder="Buscar pelo título" value={search} onChangeText={setSearch}/>
      <Choices colors={colors} items={storiesTabs} value={tab} change={select}/>
      <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/>
    </View>}
    ListEmptyComponent={!data.busy && !data.error ? <Label colors={colors} muted>
      {term ? 'Nenhum título encontrado.' : stories.length ? 'Nenhuma história nesta categoria.' : 'Você ainda não criou uma história.'}
    </Label> : null}
    renderItem={({item})=>{
      const state=status(item);
      const tags=[state,item.editorial_status,item.fandom,item.genre,item.rating].filter(Boolean);
      const chapters=item.chapters_count ?? 0;
      const manage=()=>navigate('/editar-historia/'+encodeURIComponent(item.id));
      const open=()=>navigate('/historia/'+encodeURIComponent(item.id));
      return <View style={panel(colors)}>
        <View style={[styles.row,{alignItems:'flex-start'}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Abrir '+item.title} onPress={state==='Publicada' ? open : manage} style={{width:92}}>
            <Cover book={item} colors={colors} height={132}/>
          </Pressable>
          <View style={{flex:1,gap:8}}>
            <View style={styles.wrap}>{tags.map((label,index)=><Text key={index}
              style={{color:index===0 ? colors.accent : colors.muted,backgroundColor:colors.bg,borderRadius:12,paddingVertical:4,paddingHorizontal:8,fontWeight:'700',fontSize:11}}>{label}</Text>)}</View>
            <Heading colors={colors}>{item.title}</Heading>
            {!!item.description && <Text numberOfLines={4} style={{color:colors.muted,fontFamily:'nkdmsans',lineHeight:19}}>{item.description}</Text>}
            <Text style={{color:colors.muted,fontSize:12}}>
              {[chapters+' '+(chapters===1 ? 'capítulo' : 'capítulos'),
                item.readers_count==null ? '' : item.readers_count+' leitores',
                item.likes_count==null ? '' : item.likes_count+' curtidas'].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        <View style={styles.wrap}>
          <Action colors={colors} label="Gerenciar capítulos" icon="create-outline" onPress={manage}/>
          {state==='Publicada' && <Action colors={colors} label="Ver como leitor" icon="book-outline" onPress={open}/>}
        </View>
      </View>;
    }}/>;
}

type Work = Book & Partial<StoryMetadata> & {
  status?:string;chapters?:Chapter[];tags?:(string|{name:string})[];spotify_link?:{url:string};
  views_count?:number;readers_count?:number;likes?:number;chapter_votes_count?:number;
  engagement?:{returning_readers:number;chapter_voters:number;chapter_comments:number;commenters:number};
};
export function NativeManageStory({id,colors,navigate,writing}:{writing:React.RefObject<boolean>;id:string;colors:Colors;navigate:Navigate}) {
  const data=useResource<{story:Work;chapters?:Chapter[]}>(queryPath('/api/stories/'+id,{editor:'1'}));
  if(!data.value?.story) return <Page colors={colors}><Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/></Page>;
  return <Studio writing={writing} key={id} work={data.value.story} chapters={data.value.story.chapters??data.value.chapters??[]} colors={colors} navigate={navigate}/>;
}
function studioValues(w:Work) {
  return {
    title:w.title,description:w.description??'',genre:w.genre??'',rating:w.rating??'',status:w.status??'',
    tags:(w.tags??[]).map(t=>typeof t==='string'?t:t.name).filter(t=>t!==w.genre).join(', '),
    cover_orientation:w.cover_orientation||'portrait',spotify_url:w.spotify_link?.url??'',
    story_kind:w.story_kind??'',story_format:w.story_format??'',fandom:w.fandom??'',
    series_name:w.series_name??'',series_volume:String(w.series_volume??''),
    work_has_ai:!!w.work_has_ai,cover_has_ai:!!w.cover_has_ai,accepts_translation:!!w.accepts_translation,
    allows_download:!!w.allows_download,feedback_preference:w.feedback_preference??'',
    has_content_warnings:!!w.has_content_warnings,content_warnings:w.content_warnings??'',
  };
}
function Studio({work,chapters,colors:c,navigate,writing}:{writing:React.RefObject<boolean>;work:Work;chapters:Chapter[];colors:Colors;navigate:Navigate}) {
  const [base,setBase]=useState(()=>studioValues(work));
  const [draft,setDraft]=useState(base);
  const [tab,select]=useState('Capítulos');
  const [cover,setCover]=useState<ImagePicker.ImagePickerAsset>();
  const [savedCover,setSavedCover]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const keys=Object.keys(base) as (keyof typeof base)[];
  const changed=keys.filter(k=>draft[k]!==base[k]);
  const dirty=!!cover||changed.length>0;
  function edit(patch:Partial<typeof draft>) {
    setDraft(old=>({...old,...patch}));setNotice('');setError('');
  }
  function field(key:keyof typeof draft,label:string,limit:number,multi=false) {
    return <View style={{gap:6}}>
      <Label colors={c}>{label}</Label>
      <Field colors={c} value={String(draft[key])} accessibilityLabel={label} editable={!busy}
        style={{backgroundColor:c.bg}} onChangeText={v=>edit({[key]:v})} maxLength={limit} multiline={multi}/>
    </View>
  }
  function options(key:'story_kind'|'story_format'|'feedback_preference'|'cover_orientation'|'status'|'rating',label:string,values:Record<string,string>) {
    return <View style={{gap:7}}><Label colors={c}>{label}</Label>
      <Choices colors={c} items={Object.values(values)} value={values[key==='status'?draft.status.toUpperCase():draft[key]]??''}
        change={value=>{if(busy)return;
          const id=Object.keys(values).find(k=>values[k]===value);
          if(id===undefined)return;
          if(key==='story_kind'&&id!==draft.story_kind){
            if(id==='fanfic') edit({story_kind:id,story_format:'',series_name:'',series_volume:''});
            else edit({story_kind:'original',fandom:''});
          }else edit({[key]:id});
        }}/>
    </View>
  }
  async function pick(){
    try{
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:draft.cover_orientation==='landscape'?[3,2]:[2,3],quality:.92});
      if(!result.canceled){setCover(result.assets[0]);setNotice('');setError('')}
    }catch(e){setError(messageOf(e))}
  }
  async function save(){
    if(!dirty||busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const form=new FormData();
      const fields=new Set(changed);
      if(fields.has('genre')||fields.has('tags')){
        if(draft.tags.split(',').filter(t=>t.trim()).length>30)throw Error('Use até 30 tags.');
        fields.add('genre');fields.add('tags');
      }
      if(fields.has('series_name')||fields.has('series_volume')){
        fields.add('series_name');fields.add('series_volume');
      }
      for(const key of fields)form.append(key,String(draft[key]));
      if(cover)attach(form,'cover',cover);
      await send('/api/stories/'+work.id,form,'PUT');
      if(cover)setSavedCover(cover.uri);
      setCover(undefined);setBase(draft);setNotice('Alterações salvas.');
    }catch(e){setError(messageOf(e))}finally{setBusy(false)}
  }
  const stats=work.engagement;
  const uri=cover?.uri??savedCover;
  useEffect(()=>{
    writing.current=dirty;
    return ()=>{writing.current=false};
  },[writing,dirty]);
  function openChapter(id:string){
    navigate(queryPath('/capitulo/'+id,{historia:work.id,au:draft.tags.split(',').some(t=>t.trim().toLowerCase()==='nookau')?'1':undefined}));
  }
  return <Page colors={c}>
    <View style={styles.row}>
      <View style={{width:76}}>{uri?<Image source={{uri}} style={{height:110,borderRadius:10}} resizeMode="contain"/>:<Cover book={work} colors={c} height={110}/>}</View>
      <View style={{flex:1,paddingLeft:5}}><Intro colors={c} kicker="Editar obra" title={base.title} info={[base.status,base.rating&&'Classificação '+base.rating].filter(Boolean).join(' · ')}/></View>
    </View>
    <Choices colors={c} items={['Capítulos','Informações da obra','Capa e tags','Preferências',...(stats?['Desempenho']:[])]} value={tab} change={select}/>
    {tab==='Capítulos' && <>
      <Action colors={c} label="Novo capítulo" icon="add" primary disabled={busy} onPress={()=>openChapter('novo')}/>
      {!chapters.length&&<Label colors={c} muted>Ainda não há capítulos nesta obra.</Label>}
      {chapters.map((chapter,index)=><View key={chapter.id} style={[panel(c),styles.row]}>
        <Text style={{fontFamily:'nkoutfit',fontSize:20,color:c.accent}}>{String(index+1).padStart(2,'0')}</Text>
        <View style={{flex:1}}><Heading colors={c}>{chapter.title}</Heading>
          <Label colors={c} muted>{chapter.published?'Publicado':chapter.scheduled_for?'Agendado · '+dateOf(chapter.scheduled_for):'Rascunho'}</Label></View>
        <Glyph colors={c} icon="create-outline" label={'Editar '+chapter.title} disabled={busy} onPress={()=>openChapter(chapter.id)}/>
      </View>)}
    </>}
    {tab==='Informações da obra'&&<View style={panel(c)}>
      <Heading colors={c}>Informações da obra</Heading>
      {field('title','Título',150)}
      {field('description','Sinopse',5000,true)}
      {options('status','Status',{'EM ANDAMENTO':'Em andamento','CONCLUÍDA':'Concluída',HIATUS:'Hiatus'})}
      {options('rating','Classificação indicativa',Object.fromEntries(ratings.map(r=>[r,r])))}
      {options('story_kind','Tipo de obra',kinds)}
      {draft.story_kind==='fanfic'?field('fandom','Fandom',200):<>
        {options('story_format','Formato',formats)}
        {field('series_name','Série',100)}
        {!!draft.series_name&&field('series_volume','Volume',3)}
      </>}
      {field('spotify_url','Link da música',1000)}
    </View>}
    {tab==='Capa e tags'&&<View style={panel(c)}>
      <Heading colors={c}>Capa da obra</Heading>
      {uri?<Image source={{uri}} resizeMode="contain" style={{height:200}}/>:<Cover book={work} colors={c} height={200}/>}
      {options('cover_orientation','Formato da capa',{portrait:'Vertical',landscape:'Horizontal'})}
      <Action colors={c} label="Trocar capa" icon="image-outline" disabled={busy} onPress={()=>void pick()}/>
      {cover&&<Action colors={c} label="Desfazer troca" disabled={busy} onPress={()=>setCover(undefined)}/>}
      {field('genre','Gênero',80)}
      {field('tags','Tags separadas por vírgulas',2500,true)}
    </View>}
    {tab==='Preferências'&&<View style={panel(c)}>
      <Heading colors={c}>Avisos e permissões</Heading>
      {Object.entries({...permissionLabels,has_content_warnings:'Avisos de conteúdo'}).map(([name,label])=>
        <View key={name} style={[styles.row,{justifyContent:'space-between'}]}>
          <Label colors={c}>{label}</Label>
          <Switch accessibilityLabel={label} disabled={busy} trackColor={{true:c.accent,false:c.border}}
            value={Boolean(draft[name as keyof typeof draft])} onValueChange={v=>edit({[name]:v})}/>
        </View>)}
      {draft.has_content_warnings&&field('content_warnings','Conteúdo sensível',2000,true)}
      {options('feedback_preference','Críticas construtivas',{'':'Sem preferência',welcome:'Aceito',declined:'Prefiro não receber'})}
    </View>}
    {tab==='Desempenho'&&stats&&<>
      <Heading colors={c}>Desempenho da obra</Heading>
      <Metrics colors={c} values={{'Visitas registradas':work.views_count,'Leitores únicos':work.readers_count,
        'Leitores que voltaram':stats.returning_readers,'Curtidas na obra':work.likes,'Votos nos capítulos':work.chapter_votes_count,
        'Pessoas que votaram':stats.chapter_voters,'Comentários nos capítulos':stats.chapter_comments,'Pessoas que comentaram':stats.commenters}}/>
    </>}
    <Status colors={c} error={error}/>
    {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.accent}}>{notice}</Text>}
    {dirty&&<Action colors={c} label={busy?'Salvando…':'Salvar alterações'} icon="checkmark" primary disabled={busy||!draft.title.trim()} onPress={()=>void save()}/>}
  </Page>;
}

function toHtml(value:string) {
  return value.split(/\n{2,}/).map(paragraph=>'<p>'+escapeHtml(paragraph).replace(/\n/g,'<br>')+'</p>').join('');
}

function ChapterEditor({id,story,initial,colors,navigate,au}: {au?:boolean;id?:string;story:string;initial?:Chapter;colors:Colors;navigate:Navigate}) {
  const [title,setTitle]=useState(initial?.title || '');
  const [preview,setPreview]=useState(false);
  const [body,setBody]=useState(initial?.body || '');
  const social=au||!!initial?.body?.includes('data-au=')
  const [author,rename]=useState(''),[message,compose]=useState(''),[time,stamp]=useState('')
  const formats=['Post','Recebida','Enviada','Perfil','Resposta','Notificação','Narração']
  const [kind,select]=useState('Post')
  const [parts,update]=useState<string[]>([])
  const type=['post','in','out','profile','reply','notice','narration'][formats.indexOf(kind)]
  const pending=!!message.trim()
  const insert=()=>{if(!pending)return
    const block=type==='narration'?toHtml(message):'<blockquote data-au="'+type+'">'+(author.trim()?'<strong>'+escapeHtml(author.trim())+'</strong>':'')+'<span>'+escapeHtml(message.trim()).replaceAll('\n','<br>')+'</span>'+(time?'<i>'+escapeHtml(time)+'</i>':'')+'</blockquote>'
    update([...parts,block]);setBody(body+block);compose('');stamp('')
  }
  const [notes,setNotes]=useState(initial?.author_notes || '');
  const [term,setTerm]=useState('');
  const [meaning,setMeaning]=useState('');
  const [definitions,setDefinitions]=useState<{term:string;meaning:string}[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const ready=!!title.trim()&&!!body.trim()&&!pending&&!busy;
  async function save(status?:string) {
    if (!ready) return;
    setBusy(true);setError('');
    try {
      let html=initial||social ? body : toHtml(body);
      for (const definition of definitions) {
        const marked=markChapterTerm(html,definition.term,definition.meaning);
        if (!marked) throw new Error('Confira o termo grifado “'+definition.term+'”. Ele precisa aparecer no capítulo.');
        html=marked;
      }
      const payload={title:title.trim(),body:html,author_notes:notes};
      if (id) {
        const form=new FormData();
        Object.entries(payload).forEach(([key,value])=>form.append(key,value));
        if (status) form.append('publication_status',status);
        await send('/api/chapters/'+id,form,'PUT');
      } else await send('/api/chapters/create',{...payload,story_id:story,publication_status:status || 'draft'});
      navigate('/editar-historia/'+story);
    } catch (error) {setError(messageOf(error));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Intro colors={colors} kicker="Editar obra" title={initial?'Editar capítulo':'Novo capítulo'}/>
    <View style={panel(colors)}>
    <Label colors={colors}>Título</Label>
    <Field colors={colors} placeholder="Título do capítulo" value={title} onChangeText={setTitle} maxLength={150} editable={!busy}/>
    <Label colors={colors}>{initial ? 'Conteúdo e formatação do capítulo' : 'Capítulo'}</Label>
    <Choices colors={colors} items={['Escrever','Prévia']} value={preview?'Prévia':'Escrever'} change={v=>setPreview(v==='Prévia')}/>
    {preview?<ChapterPreview html={initial||social?body:toHtml(body)} colors={colors}/>:social?<View style={{gap:12}}>
      {!!body&&<ChapterPreview html={body} colors={colors}/>}
      {parts.length>0&&<Action colors={colors} label="Desfazer último bloco" disabled={busy} onPress={()=>{setBody(body.slice(0,-parts[parts.length-1].length));update(parts.slice(0,-1))}}/>}
      <Tabs colors={colors} items={formats} value={kind} change={select}/>
      {type!=='narration'&&<Field colors={colors} placeholder="Nome ou @ do personagem" value={author} onChangeText={rename}/>}
      <Field colors={colors} multiline placeholder={kind+' · Escreva ou cole o texto'} value={message} onChangeText={compose}/>
      {type!=='narration'&&<Field colors={colors} placeholder="Horário ou interações (opcional)" value={time} onChangeText={stamp}/>}
      <Action colors={colors} primary label="Adicionar à AU" disabled={busy||!pending} onPress={insert}/>
      {pending&&<Label colors={colors} muted>Adicione o bloco antes de salvar ou publicar.</Label>}
    </View>:<Field colors={colors} multiline placeholder="Escreva seu capítulo" value={body} onChangeText={setBody} style={{minHeight:280,backgroundColor:colors.bg,lineHeight:25}} editable={!busy}/>}
    </View>
    <View style={panel(colors)}>
    <Heading colors={colors}>Grifos com significado</Heading>
    <Label colors={colors} muted>O grifo aparece na primeira ocorrência do termo que ainda não tem marcação.</Label>
    <Field colors={colors} accessibilityLabel="Termo a grifar" placeholder="Palavra ou expressão do capítulo"
      value={term} onChangeText={setTerm} maxLength={100} editable={!busy}/>
    <Field colors={colors} accessibilityLabel="Significado do termo" placeholder="O que o termo significa?"
      value={meaning} onChangeText={setMeaning} maxLength={definitionLimit} multiline editable={!busy}/>
    <Action colors={colors} label="Adicionar grifo" disabled={busy || !term.trim() || !meaning.trim()} onPress={()=>{
      setDefinitions(current=>[...current,{term:term.trim(),meaning:meaning.trim()}]);
      setTerm('');setMeaning('');setError('');
    }}/>
    {definitions.map((item,index)=><View key={index} style={[styles.card,{borderColor:colors.border}]}>
      <Label colors={colors}>{item.term}</Label>
      <Label colors={colors} muted>{item.meaning}</Label>
      <Action colors={colors} label="Remover grifo" disabled={busy} onPress={()=>setDefinitions(current=>current.filter((_,i)=>i!==index))}/>
    </View>)}
    </View>
    <View style={panel(colors)}><Heading colors={colors}>Notas do autor</Heading>
    <Field colors={colors} multiline value={notes} onChangeText={setNotes} maxLength={5000} editable={!busy}/></View>
    <Status colors={colors} error={error}/>
    <View style={styles.wrap}>
      <Action colors={colors} primary icon="save-outline" label={busy ? 'Salvando…' : initial ? 'Salvar alterações' : 'Salvar rascunho'} disabled={!ready} onPress={()=>void save()}/>
      {!initial?.published && <Action colors={colors} primary label="Publicar agora" disabled={!ready}
        onPress={()=>Alert.alert('Publicar este capítulo agora?','',[{text:'Voltar',style:'cancel'},{text:'Publicar',onPress:()=>void save('published')}])}/>}
    </View>
  </Page>;
}

export function NativeChapterEditor({id,story,colors,navigate,au}:{au?:boolean;id?:string;story:string;colors:Colors;navigate:Navigate}) {
  const data=useResource<{chapter:Chapter}>(id ? queryPath('/api/chapters/'+id,{editor:'1'}) : null);
  if (!id || data.value?.chapter) return <ChapterEditor au={au} colors={colors} navigate={navigate} id={id} story={story} initial={data.value?.chapter}/>;
  return <Page colors={colors}><Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/></Page>;
}
