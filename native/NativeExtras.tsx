import React, { useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { parseDocument } from 'htmlparser2';
import { type Colors, type Navigate, Action, Field, Label, Page, Status, Tabs, messageOf, styles, useResource } from './NativeUI';
import { queryPath, send } from './pilot-api';

type Review = {id:string;story_id:string;title:string;display_name?:string;username:string;body:string;stars?:number;
  spoiler:boolean;liked:boolean;likes:number;own:boolean;is_public:boolean;favorite?:boolean;reading_status?:string;read_on?:string};
const readingStates = {want:'Quero ler',reading:'Lendo',read:'Já li',paused:'Em pausa',dropped:'Abandonei'} as const;
const scopes = {'Comunidade':'all','Seguindo':'following','Meu diário':'mine','Favoritas':'favorites'} as const;

export function NativeReviews({colors,navigate,diary}:{colors:Colors;navigate:Navigate;diary?:boolean}) {
  const [tab,setTab]=useState<keyof typeof scopes>(diary ? 'Meu diário' : 'Comunidade');
  const [page,setPage]=useState(0);
  const [reveal,setReveal]=useState<string>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const result=useResource<{entries:Review[];hasMore:boolean}>(queryPath('/api/nookview',{scope:scopes[tab],page:String(page)}));
  async function like(item:Review) {
    if(busy)return;
    setBusy(true);setError('');
    try {await send('/api/nookview',{action:'like',id:item.id,like:!item.liked});await result.refresh(true);}
    catch(error){setError(messageOf(error));}finally{setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>NookView</Label>
    <Tabs colors={colors} items={Object.keys(scopes)} value={tab} change={value=>{setTab(value as keyof typeof scopes);setPage(0);}}/>
    <Status colors={colors} busy={result.busy} error={error || result.error} retry={()=>void result.refresh()} empty={!result.value?.entries.length ? 'Nenhuma resenha por aqui.' : undefined}/>
    {result.value?.entries.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Text style={{color:colors.fg,fontWeight:'800',fontSize:18}}>{item.title}</Text>
      <Label colors={colors} muted>{item.display_name || item.username}{item.stars==null ? '' : ' · '+item.stars+' de 5'}</Label>
      {item.body && ((item.spoiler && reveal!==item.id) ? <Action colors={colors} label="Mostrar texto com spoilers" onPress={()=>setReveal(item.id)}/> :
        <Label colors={colors}>{item.body}</Label>)}
      <View style={styles.wrap}><Action colors={colors} label="Ver história" icon="book-outline" onPress={()=>navigate('/historia/'+item.story_id)}/>
        {item.own && <Action colors={colors} label="Editar registro" icon="create-outline" onPress={()=>navigate(queryPath('/nookview/editar',{historia:item.story_id}))}/>}
        {!!item.is_public && <Action colors={colors} label={String(item.likes)} icon={item.liked ? 'heart' : 'heart-outline'} disabled={busy} onPress={()=>void like(item)}/>}</View>
    </View>)}
    {result.value && (page>0 || result.value.hasMore) && <View style={styles.row}>
      <Action colors={colors} label="Anterior" disabled={page===0} onPress={()=>setPage(value=>value-1)}/>
      <Action colors={colors} label="Próxima" disabled={!result.value?.hasMore} onPress={()=>setPage(value=>value+1)}/>
    </View>}
  </Page>;
}

export function NativeReviewEditor({colors,navigate,story}:{colors:Colors;navigate:Navigate;story:string}) {
  const result=useResource<{entries:Review[]}>(queryPath('/api/nookview',{scope:'mine',story}));
  if (!result.value) return <Page colors={colors}><Status colors={colors} busy={result.busy} error={result.error}
    retry={()=>void result.refresh()}/></Page>;
  return <ReviewForm colors={colors} navigate={navigate} story={story} entry={result.value.entries[0]}/>;
}

function ReviewForm({colors,navigate,story,entry}:{colors:Colors;navigate:Navigate;story:string;entry?:Review}) {
  const [body,setBody]=useState(entry?.body || '');
  const [status,setStatus]=useState(entry?.reading_status || 'read');
  const [stars,setStars]=useState(entry?.stars==null ? '' : String(entry.stars).replace('.',','));
  const [options,setOptions]=useState({favorite:Boolean(entry?.favorite),spoiler:Boolean(entry?.spoiler),public:Boolean(entry?.is_public)});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const note=stars.trim() ? Number(stars.replace(',','.')) : null;
  const valid=note===null || (note>=.5 && note<=5 && Number.isInteger(note*2));

  async function update(remove=false) {
    if (busy || (!valid && !remove)) return;
    setBusy(true);setError('');
    try {
      if (remove) await send('/api/nookview',{id:entry?.id},'DELETE');
      else await send('/api/nookview',{story,body,stars:note,status,readOn:entry?.read_on,...options});
      navigate(queryPath('/nookview',{diario:'1'}));
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }

  return <Page colors={colors}>
    <Label colors={colors} title>{entry ? 'Editar registro de leitura' : 'Registrar leitura'}</Label>
    <View style={styles.wrap}>{Object.entries(readingStates).map(([id,label])=><Action key={id} colors={colors}
      label={label} primary={id===status} disabled={busy} onPress={()=>setStatus(id)}/>)}</View>
    <Field colors={colors} accessibilityLabel="Nota de 0,5 a 5" placeholder="Nota de 0,5 a 5 (opcional)" keyboardType="decimal-pad" maxLength={3} value={stars} onChangeText={setStars} editable={!busy}/>
    {!valid && <Label colors={colors} muted>Escolha uma nota de 0,5 a 5, em intervalos de meio ponto.</Label>}
    <Field colors={colors} accessibilityLabel="Sua resenha" placeholder="Sua resenha (opcional)" multiline maxLength={8000} value={body} onChangeText={setBody} editable={!busy}/>
    {([['favorite','Favorita'],['spoiler','Contém spoilers'],['public','Publicar na comunidade']] as const).map(([key,label])=><View key={key} style={styles.row}>
      <View style={{flex:1}}><Label colors={colors}>{label}</Label></View>
      <Switch accessibilityLabel={label} value={options[key]} disabled={busy} onValueChange={value=>setOptions(current=>({...current,[key]:value}))}/>
    </View>)}
    <Status colors={colors} error={error} busy={busy}/>
    <Action colors={colors} label="Salvar no NookView" primary disabled={busy || !valid} onPress={()=>void update()}/>
    {entry && <Action colors={colors} label="Excluir registro" disabled={busy} onPress={()=>Alert.alert('Excluir este registro?',undefined,[
      {text:'Cancelar',style:'cancel'}, {text:'Excluir',style:'destructive',onPress:()=>void update(true)},
    ])}/>}
  </Page>;
}

type SavedReply = {id:string;content:string;post_id:string;author?:{username?:string}};
export function NativeSavedReplies({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const result=useResource<{comments:SavedReply[]}>('/api/nook-comments?saved=1');
  return <Page colors={colors}>
    <Label colors={colors} title>Respostas salvas</Label>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()} empty={!result.value?.comments.length ? 'Nenhuma resposta salva.' : undefined}/>
    {result.value?.comments.map(reply=><View key={reply.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Label colors={colors}>{reply.content}</Label>
      <Action colors={colors} label="Abrir conversa do post" onPress={()=>navigate(queryPath('/feed',{post:reply.post_id}))}/>
    </View>)}
  </Page>;
}

type ListStory = {id:string;title:string};
type ReadingList = {id:string;name:string;description?:string;containsStory?:boolean};
export function NativeReadingLists({colors,navigate,id,story}:{colors:Colors;navigate:Navigate;id?:string;story?:string}) {
  const result=useResource<{lists?:ReadingList[];list?:ReadingList;stories?:ListStory[]}>(queryPath('/api/reading-lists',{id,story}));
  const [name,setName]=useState('');
  const [description,setDescription]=useState('');
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function update(payload:object, method:'POST'|'PATCH'|'DELETE', message:string) {
    if (busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      await send('/api/reading-lists',payload,method);
      setEditing(false);setName('');setDescription('');setNotice(message);
      await result.refresh(true);
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  const list=result.value?.list;
  const rows=result.value?.lists ?? [];
  return <Page colors={colors}>
    <Label colors={colors} title>{list?.name || (story ? 'Adicionar a uma lista' : 'Listas de leitura')}</Label>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/>
    <Status colors={colors} error={error}/>
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
    {!!result.value && <>
      {list?.description && <Label colors={colors} muted>{list.description}</Label>}
      {editing ? <View style={[styles.card,{borderColor:colors.border}]}>
        <Field colors={colors} accessibilityLabel="Nome da lista" placeholder="Nome da lista" value={name} onChangeText={setName} maxLength={80} editable={!busy}/>
        {!list && <Field colors={colors} accessibilityLabel="Descrição da lista" placeholder="Descrição (opcional)" value={description} onChangeText={setDescription} maxLength={240} editable={!busy}/>}
        <Action colors={colors} label="Salvar lista" primary disabled={busy || !name.trim()} onPress={()=>void (list
          ? update({listId:list.id,name,action:'rename'},'PATCH','Nome atualizado.')
          : update({name,description,storyId:story},'POST',story ? 'Lista criada com a história.' : 'Lista criada.'))}/>
        <Action colors={colors} label="Cancelar" disabled={busy} onPress={()=>setEditing(false)}/>
      </View> : <Action colors={colors} label={list ? 'Renomear lista' : 'Criar lista'} icon={list ? 'create-outline' : 'add'}
        disabled={busy} onPress={()=>{setName(list?.name || '');setDescription('');setEditing(true);}}/>}
      {!list && !rows.length && <Label colors={colors} muted>Nenhuma lista criada.</Label>}
      {rows.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Label colors={colors}>{item.name}</Label>
        {!!item.description && <Label colors={colors} muted>{item.description}</Label>}
        {story ? <Action colors={colors} label={item.containsStory ? 'Remover da lista' : 'Adicionar à lista'} disabled={busy}
          onPress={()=>void update({listId:item.id,storyId:story},item.containsStory ? 'DELETE' : 'POST',
            item.containsStory ? 'História removida da lista.' : 'História adicionada à lista.')}/> :
          <Action colors={colors} label="Ver lista" onPress={()=>navigate('/listas-de-leitura/'+item.id)}/>}
      </View>)}
      {list && !result.value.stories?.length && <Label colors={colors} muted>Esta lista está vazia.</Label>}
      {list && result.value.stories?.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Action colors={colors} label={item.title} onPress={()=>navigate('/historia/'+item.id)}/>
        <Action colors={colors} label="Remover da lista" disabled={busy} onPress={()=>void update({listId:list.id,storyId:item.id},'DELETE','História removida da lista.')}/>
      </View>)}
    </>}
  </Page>;
}

type Article = {id:string; title:string; summary?:string; description?:string; body?:string; body_html?:string; content?:string};
type News = {articles:Article[]};
function plainText(value:string) {
  const doc=parseDocument(value);
  type Child=typeof doc.children[number];
  function extract(nodes:Child[]): string {
    return nodes.map(node=>node.type==='text' ? node.data : 'children' in node && node.type==='tag'
      ? extract(node.children)+(/^(p|h[1-6]|li|br|div)$/.test(node.name) ? '\n\n' : '') : '').join('');
  }
  return extract(doc.children).trim();
}

export function NativeNews({colors,navigate,id}:{colors:Colors;navigate:Navigate;id?:string}) {
  const result=useResource<News>('/api/news/article?'+(id ? 'id='+encodeURIComponent(id) : 'list=1'));
  return <Page colors={colors}>
    <Label colors={colors} title>{id ? result.value?.articles[0]?.title || 'Matéria' : 'Jornal Nooklie'}</Label>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}
      empty={!result.value?.articles.length ? 'Nenhuma matéria disponível.' : undefined}/>
    {result.value?.articles.map(item=>id ? <Label key={item.id} colors={colors}>{plainText(item.body_html || item.body || item.content || item.summary || item.description || '')}</Label> :
      <View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Label colors={colors}>{item.title}</Label>
        {!!(item.summary || item.description) && <Label colors={colors} muted>{item.summary || item.description}</Label>}
        <Action colors={colors} label="Ler matéria" onPress={()=>navigate('/noticias/materia/'+item.id)}/>
      </View>)}
  </Page>;
}

export function NativeHelp({ colors }: { colors:Colors }) {
  const [subject,setSubject]=useState('');
  return <Page colors={colors}>
    <Label colors={colors} title>Ajuda com o aplicativo</Label>
    <Field colors={colors} accessibilityLabel="Buscar ajuda" placeholder="Buscar ajuda" value={subject} onChangeText={setSubject}/>
    {[
      ['Notificações','Use o sino para abrir as notificações. O selo no ícone do app pode ser ativado nas configurações do Android.'],
      ['Imagens','Abra uma imagem pelo Feed e toque nos três pontos para denunciar ou salvar na pasta Imagens/nooklie.'],
      ['Aparência','Abra Configurações no menu para escolher o tema do aplicativo.'],
    ].filter(row=>row.join(' ').toLowerCase().includes(subject.toLowerCase())).map(([title,copy])=><View key={title} style={[styles.card,{borderColor:colors.border}]}>
      <Text style={{color:colors.fg,fontWeight:'800'}}>{title}</Text>
      <Label colors={colors} muted>{copy}</Label>
    </View>)}
  </Page>;
}
