import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { parseDocument } from 'htmlparser2';
import { type Colors, type Navigate, Action, Field, Label, Page, Status, Tabs, messageOf, styles, useResource } from './NativeUI';
import { queryPath, send } from './pilot-api';

type Review = {id:string;story_id:string;title:string;display_name?:string;username:string;body:string;stars?:number;spoiler:boolean;liked:boolean;likes:number;own:boolean;is_public:boolean};
const scopes = {'Comunidade':'all','Seguindo':'following','Meu diário':'mine','Favoritas':'favorites'} as const;

export function NativeReviews({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const [tab,setTab]=useState<keyof typeof scopes>('Comunidade');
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
        {!!item.is_public && <Action colors={colors} label={String(item.likes)} icon={item.liked ? 'heart' : 'heart-outline'} disabled={busy} onPress={()=>void like(item)}/>}</View>
    </View>)}
    {result.value && (page>0 || result.value.hasMore) && <View style={styles.row}>
      <Action colors={colors} label="Anterior" disabled={page===0} onPress={()=>setPage(value=>value-1)}/>
      <Action colors={colors} label="Próxima" disabled={!result.value?.hasMore} onPress={()=>setPage(value=>value+1)}/>
    </View>}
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

type ReadingList = {id:string;title?:string;name?:string;description?:string;stories?:{id?:string;story_id?:string;title?:string}[]};
export function NativeReadingLists({colors,navigate,id}:{colors:Colors;navigate:Navigate;id?:string}) {
  const result=useResource<{lists?:ReadingList[];list?:ReadingList;stories?:ReadingList['stories']}>(queryPath('/api/reading-lists',{id}));
  const rows = id ? result.value?.list ? [result.value.list] : [] : result.value?.lists ?? [];
  return <Page colors={colors}>
    <Label colors={colors} title>Listas de leitura</Label>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()} empty={!rows.length ? 'Nenhuma lista disponível.' : undefined}/>
    {rows.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Label colors={colors}>{item.title || item.name || 'Lista'}</Label>
      {!!item.description && <Label colors={colors} muted>{item.description}</Label>}
      {id ? result.value?.stories?.map(story=><Action key={story.id ?? story.story_id} colors={colors} label={story.title || 'Ler história'} onPress={()=>navigate('/historia/'+(story.story_id || story.id))}/>) :
        <Action colors={colors} label="Ver lista" onPress={()=>navigate('/listas-de-leitura/'+item.id)}/>}
    </View>)}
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
