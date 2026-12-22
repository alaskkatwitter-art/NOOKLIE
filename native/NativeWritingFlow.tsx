import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Switch, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { type Colors, type Navigate, Action, Field, Label, Page, Status, Tabs, attach, dateOf, messageOf, styles, useResource } from './NativeUI';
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

export function NativeCreateStory({colors,navigate}:{colors:Colors;navigate:Navigate}) {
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
      for(const [key,value] of Object.entries({title:title.trim(),description:description.trim(),status,genre,rating,tags,
        content_warnings:warnings,has_content_warnings:Boolean(warnings.trim()),fandom,story_kind:kind,
        story_format:kind==='original' ? format ?? '' : '',cover_orientation:'portrait',...permissions})) form.append(key,String(value));
      if (cover) attach(form,'cover',cover);
      const result=await send<{story:{id:string}}>('/api/stories/create',form);
      navigate('/editar-historia/'+result.story.id);
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>Nova história</Label>
    <Tabs colors={colors} items={stages} value={stages[step]} change={value=>{
      if (value===stages[0] || (title.trim() && description.trim())) setStep(stages.indexOf(value));
      else setError('Preencha o título e a sinopse primeiro.');
    }}/>
    <View style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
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

export function NativeMyStories({ colors,navigate }: {colors:Colors;navigate:Navigate}) {
  const data=useResource<{stories:(Book & {status:string;chapters_count:number})[]}>('/api/my-stories');
  return <Page colors={colors}>
    <Label colors={colors} title>Minhas histórias</Label>
    <Action colors={colors} label="Nova história" primary icon="add" onPress={()=>navigate('/criar')}/>
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()} empty={!data.value?.stories.length ? 'Você ainda não criou uma história.' : undefined}/>
    {data.value?.stories.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <View style={styles.row}><View style={{width:55}}><Cover book={item} colors={colors} height={70}/></View>
        <View style={{flex:1}}><Label colors={colors}>{item.title}</Label>
          <Label colors={colors} muted>{item.chapters_count} capítulos · {item.status}</Label></View></View>
      <Action colors={colors} label="Gerenciar capítulos" icon="list-outline" onPress={()=>navigate('/editar-historia/'+item.id)}/>
    </View>)}
  </Page>;
}

export function NativeManageStory({id,colors,navigate}:{id:string;colors:Colors;navigate:Navigate}) {
  const data=useResource<{story:Book;chapters:Chapter[]}>(queryPath('/api/stories/'+id,{editor:'1'}));
  return <Page colors={colors}>
    <Label colors={colors} title>{data.value?.story.title || 'História'}</Label>
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/>
    {data.value && <>
      <Action colors={colors} label="Novo capítulo" icon="add" primary onPress={()=>navigate(queryPath('/capitulo/novo',{historia:id}))}/>
      {data.value.chapters.map(chapter=><View key={chapter.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Label colors={colors}>{chapter.title}</Label>
        <Label colors={colors} muted>{chapter.published ? 'Publicado' : chapter.scheduled_for ? 'Agendado' : 'Rascunho'}</Label>
        <Action colors={colors} label="Editar capítulo" icon="create-outline" onPress={()=>navigate(queryPath('/capitulo/'+chapter.id,{historia:id}))}/>
      </View>)}
    </>}
  </Page>;
}

function toHtml(value:string) {
  return value.split(/\n{2,}/).map(paragraph=>'<p>'+escapeHtml(paragraph).replace(/\n/g,'<br>')+'</p>').join('');
}

function ChapterEditor({id,story,initial,colors,navigate}: {id?:string;story:string;initial?:Chapter;colors:Colors;navigate:Navigate}) {
  const [title,setTitle]=useState(initial?.title || '');
  const [body,setBody]=useState(initial?.body || '');
  const [notes,setNotes]=useState(initial?.author_notes || '');
  const [term,setTerm]=useState('');
  const [meaning,setMeaning]=useState('');
  const [definitions,setDefinitions]=useState<{term:string;meaning:string}[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function save(status?:string) {
    if (busy || !title.trim() || !body.trim()) return;
    setBusy(true);setError('');
    try {
      let html=initial ? body : toHtml(body);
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
    <Label colors={colors} title>{initial ? 'Editar capítulo' : 'Novo capítulo'}</Label>
    <Label colors={colors}>Título</Label>
    <Field colors={colors} placeholder="Título do capítulo" value={title} onChangeText={setTitle} maxLength={150} editable={!busy}/>
    <Label colors={colors}>{initial ? 'Conteúdo e formatação do capítulo' : 'Capítulo'}</Label>
    <Field colors={colors} multiline placeholder="Escreva seu capítulo" value={body} onChangeText={setBody} style={{minHeight:240}} editable={!busy}/>
    <Label colors={colors}>Grifos com significado</Label>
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
    <Label colors={colors}>Notas do autor</Label>
    <Field colors={colors} multiline value={notes} onChangeText={setNotes} maxLength={5000} editable={!busy}/>
    <Status colors={colors} error={error}/>
    <View style={styles.wrap}>
      <Action colors={colors} label={busy ? 'Salvando…' : initial ? 'Salvar alterações' : 'Salvar rascunho'} disabled={busy || !title.trim() || !body.trim()} onPress={()=>void save()}/>
      {!initial?.published && <Action colors={colors} primary label="Publicar agora" disabled={busy || !title.trim() || !body.trim()}
        onPress={()=>Alert.alert('Publicar este capítulo agora?','',[{text:'Voltar',style:'cancel'},{text:'Publicar',onPress:()=>void save('published')}])}/>}
    </View>
  </Page>;
}

export function NativeChapterEditor({id,story,colors,navigate}:{id?:string;story:string;colors:Colors;navigate:Navigate}) {
  const data=useResource<{chapter:Chapter}>(id ? queryPath('/api/chapters/'+id,{editor:'1'}) : null);
  if (!id || data.value?.chapter) return <ChapterEditor colors={colors} navigate={navigate} id={id} story={story} initial={data.value?.chapter}/>;
  return <Page colors={colors}><Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/></Page>;
}

type Doc = {id:string;title:string;body:string;notes:string;word_goal:number;alignment?:string;revision:number;access:string;archived?:number;updated_at:string};
export function NativeDocs({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const result=useResource<{documents:Doc[]}>('/api/nookdocs');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function create() {
    if(busy)return;
    setBusy(true);setError('');
    try {const result=await send<{document:Doc}>('/api/nookdocs',{});navigate('/nookdocs/'+result.document.id);}
    catch(error){setError(messageOf(error));}finally{setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>NookDocs</Label>
    <Action colors={colors} label="Novo documento" icon="add" primary onPress={()=>void create()} disabled={busy}/>
    <Status colors={colors} busy={result.busy} error={error || result.error} retry={()=>void result.refresh()} empty={!result.value?.documents.length ? 'Nenhum documento por aqui.' : undefined}/>
    {result.value?.documents.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border}]}>
      <Label colors={colors}>{item.title}</Label><Label colors={colors} muted>{[dateOf(item.updated_at),item.archived ? 'Arquivado' : ''].filter(Boolean).join(' · ')}</Label>
      <Action colors={colors} label="Abrir documento" onPress={()=>navigate('/nookdocs/'+item.id)}/>
    </View>)}
  </Page>;
}

function DocumentForm({initial,colors,writing}:{initial:Doc;colors:Colors;writing:React.RefObject<boolean>}) {
  const [doc,setDoc]=useState(initial);
  const [title,setTitle]=useState(initial.title);
  const [text,setText]=useState(initial.body);
  const [notes,setNotes]=useState(initial.notes || '');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const saving=useRef(false);
  const editable=doc.access!=='read' && !doc.archived;
  const dirty=title.trim()!==doc.title || text!==doc.body || notes!==(doc.notes || '');

  useEffect(()=>{
    writing.current=editable && dirty;
    return ()=>{writing.current=false;};
  },[dirty,editable,writing]);

  const save=useCallback(async ()=>{
    if (saving.current || !editable || !dirty || !title.trim()) return;
    saving.current=true;
    setBusy(true);setError('');setNotice('');
    try {
      const updated=await send<{document:Doc}>('/api/nookdocs',{
        id:doc.id,revision:doc.revision,title,body:text,notes,word_goal:doc.word_goal,alignment:doc.alignment,
      },'PATCH');
      setDoc(updated.document);setNotice('Documento salvo.');
    }catch(error){setError(messageOf(error));}
    finally{saving.current=false;setBusy(false);}
  },[dirty,doc,editable,notes,text,title]);

  useEffect(()=>{
    if (!editable || !dirty || !title.trim()) return;
    const timer=setTimeout(()=>void save(),1500);
    return ()=>clearTimeout(timer);
  },[dirty,editable,save,title]);

  return <Page colors={colors}>
    <Field colors={colors} accessibilityLabel="Título" value={title} onChangeText={setTitle} editable={editable} maxLength={160}/>
    <Field colors={colors} accessibilityLabel="Texto" value={text} onChangeText={setText} editable={editable} multiline maxLength={50000} style={{minHeight:260}}/>
    <Field colors={colors} placeholder="Notas" value={notes} onChangeText={setNotes} editable={editable} multiline maxLength={10000}/>
    {editable && <Action colors={colors} label={busy ? 'Salvando…' : 'Salvar documento'} primary disabled={!title.trim() || busy || !dirty} onPress={()=>void save()}/>}
    {editable && !busy && (dirty || notice) && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{dirty ? 'Alterações ainda não salvas.' : notice}</Text>}
    <Status colors={colors} error={error}/>
  </Page>;
}

export function NativeDocument({id,colors,writing}:{id:string;colors:Colors;writing:React.RefObject<boolean>}) {
  const result=useResource<{document:Doc}>(queryPath('/api/nookdocs',{id}));
  return result.value?.document ? <DocumentForm initial={result.value.document} colors={colors} writing={writing}/> :
    <Page colors={colors}><Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/></Page>;
}
