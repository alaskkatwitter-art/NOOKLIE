import {LinearGradient} from 'expo-linear-gradient';
import {newsArticles,newsArticleSlugs,isNewsArticle,articleHref} from '../lib/news/articles';
import {articles} from './editorial-content';
import {normalizeReaderText} from './NativeReaderDocuments';
import {PublishedGuides} from './NativeReaderDocuments';
import {Intro,Banner,panel,Heading} from './NativePanels';
import Ionicons from '@expo/vector-icons/Ionicons';
import {ArticleText} from './NativeJournal';
import { Alert } from './NativeChrome';
import React, { useState } from 'react';
import { Image, Pressable, Share, Switch, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { parseDocument } from 'htmlparser2';
import { type Account, type Colors, type Navigate, Action, Avatar, Field, Glyph, Label, Page, Status, Tabs, attach, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';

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
    {result.value?.entries.map(item=><View key={item.id} style={panel(colors)}>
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
    {result.value?.comments.map(reply=><View key={reply.id} style={panel(colors)}>
      <Label colors={colors}>{reply.content}</Label>
      <Action colors={colors} label="Abrir conversa do post" onPress={()=>navigate(queryPath('/feed',{post:reply.post_id}))}/>
    </View>)}
  </Page>;
}

type ListStory = {id:string;title:string;cover_url?:string};
type ReadingList = {id:string;name:string;description?:string;containsStory?:boolean;image_url?:string;is_public?:boolean;count?:number};
export function NativeReadingLists({colors,navigate,id,story}:{colors:Colors;navigate:Navigate;id?:string;story?:string}) {
  const result=useResource<{lists?:ReadingList[];list?:ReadingList;stories?:ListStory[];order?:string[]}>(queryPath('/api/reading-lists',{id,story}));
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
      await result.refresh();
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  const list=result.value?.list;
  const [filterLists,setFilterLists]=useState('');
  const rows=(result.value?.lists ?? []).filter(item=>item.name.toLowerCase().includes(filterLists.trim().toLowerCase()));
  const stories=result.value?.stories ?? [];
  const image=contentUri(list?.image_url);
  async function move(index:number,target:number) {
    if (!list || !result.value?.order || busy || target<0 || target>=stories.length) return;
    const visible=stories.map(item=>item.id);
    const [moved]=visible.splice(index,1);
    visible.splice(target,0,moved);
    const included=new Set(visible);
    let position=0;
    const ids=result.value.order.map(id=>included.has(id) ? visible[position++] : id);
    await update({action:'reorder',listId:list.id,ids},'PATCH','Ordem salva.');
  }
  async function cover(remove=false) {
    if(!list || busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      const endpoint='/api/reading-lists/'+encodeURIComponent(list.id)+'/image';
      if(remove) await send(endpoint,{},'DELETE');
      else {
        const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[3,1],quality:.8});
        if(result.canceled) return;
        const form=new FormData();
        attach(form,'image',result.assets[0]);
        await send(endpoint,form);
      }
      setNotice(remove ? 'Imagem removida.' : 'Imagem da lista atualizada.');
      await result.refresh();
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Banner colors={colors}><Intro colors={colors} kicker="Biblioteca" icon="bookmarks-outline"
      title={list?.name || (story ? 'Adicionar a uma lista' : 'Listas de leitura')}
      info={list?undefined:'Organize suas leituras e escolha quais listas aparecem no perfil.'}/></Banner>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/>
    <Status colors={colors} error={error}/>
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
    {!!result.value && <>
      {!!image && <Image source={{uri:image}} accessibilityLabel="Capa da lista" style={{aspectRatio:3,width:'100%',borderRadius:15}}/>}
      {list && <View style={styles.wrap}>
        <Action colors={colors} label={image ? 'Trocar imagem' : 'Adicionar imagem'} icon="image-outline" disabled={busy} onPress={()=>void cover()}/>
        {!!image && <Action colors={colors} label="Remover imagem" disabled={busy} onPress={()=>void cover(true)}/>}
      </View>}
      {list && <View style={[styles.row,{justifyContent:'space-between'}]}>
        <Label colors={colors}>{list.is_public ? 'Visível no perfil' : 'Lista privada'}</Label>
        <Switch value={Boolean(list.is_public)} disabled={busy} accessibilityLabel="Exibir lista no perfil"
          trackColor={{true:colors.accent}} onValueChange={value=>void update({action:'visibility',listId:list.id,is_public:value},
            'PATCH',value ? 'Lista visível no perfil.' : 'Lista privada.')}/>
      </View>}
      {list?.description && <Label colors={colors} muted>{list.description}</Label>}
      {editing ? <View style={panel(colors)}>
        <Field colors={colors} accessibilityLabel="Nome da lista" placeholder="Nome da lista" value={name} onChangeText={setName} maxLength={80} editable={!busy}/>
        {!list && <Field colors={colors} accessibilityLabel="Descrição da lista" placeholder="Descrição (opcional)" value={description} onChangeText={setDescription} maxLength={240} editable={!busy}/>}
        <Action colors={colors} label="Salvar lista" primary disabled={busy || !name.trim()} onPress={()=>void (list
          ? update({listId:list.id,name,action:'rename'},'PATCH','Nome atualizado.')
          : update({name,description,storyId:story},'POST',story ? 'Lista criada com a história.' : 'Lista criada.'))}/>
        <Action colors={colors} label="Cancelar" disabled={busy} onPress={()=>setEditing(false)}/>
      </View> : <Action colors={colors} label={list ? 'Renomear lista' : 'Criar lista'} icon={list ? 'create-outline' : 'add'}
        disabled={busy} onPress={()=>{setName(list?.name || '');setDescription('');setEditing(true);}}/>}
      {!list && !!result.value.lists?.length && <Field colors={colors} placeholder="Buscar lista pelo nome" accessibilityLabel="Buscar lista" value={filterLists} onChangeText={setFilterLists}/>}
      {!list && !rows.length && <Label colors={colors} muted>{filterLists?'Nenhuma lista encontrada.':'Nenhuma lista criada.'}</Label>}
      {rows.map(item=><View key={item.id} style={panel(colors)}>
        {!story && <Pressable accessibilityRole="button" accessibilityLabel={'Abrir '+item.name} onPress={()=>navigate('/listas-de-leitura/'+item.id)}
          style={{flexDirection:'row',gap:10,alignItems:'center',minHeight:44}}>
          {contentUri(item.image_url) ? <Image source={{uri:contentUri(item.image_url)}} style={{width:56,height:48,borderRadius:9}}/> :
            <Ionicons name="list-outline" size={23} color={colors.accent}/>}
          <View style={{flex:1}}><Heading colors={colors}>{item.name}</Heading>
            {!!item.description && <Label colors={colors} muted>{item.description}</Label>}</View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted}/>
        </Pressable>}
        <View style={styles.row}><Ionicons name={item.is_public?'earth-outline':'lock-closed-outline'} size={16} color={colors.accent}/><Label colors={colors} muted>{item.is_public ? 'Pública' : 'Privada'}</Label>{story && <Heading colors={colors}>{item.name}</Heading>}</View>
        {typeof item.count==='number' && <Label colors={colors} muted>{item.count} {item.count===1 ? 'obra' : 'obras'}</Label>}
        {!!item.description && !!story && <Label colors={colors} muted>{item.description}</Label>}
        {story && <Action colors={colors} label={item.containsStory ? 'Remover da lista' : 'Adicionar à lista'} disabled={busy}
          onPress={()=>void update({listId:item.id,storyId:story},item.containsStory ? 'DELETE' : 'POST',
            item.containsStory ? 'História removida da lista.' : 'História adicionada à lista.')}/>}
      </View>)}
      {list && !result.value.stories?.length && <Label colors={colors} muted>Esta lista está vazia.</Label>}
      {list && stories.map((item,index)=><View key={item.id} style={panel(colors)}>
        <View style={styles.row}>
          {!!contentUri(item.cover_url) && <Image source={{uri:contentUri(item.cover_url)}} style={{width:43,height:61,borderRadius:6}}/>}
          <Action colors={colors} style={{flex:1}} label={item.title} onPress={()=>navigate('/historia/'+item.id)}/>
        </View>
        <View style={styles.wrap}>
          <Glyph colors={colors} label={'Subir '+item.title} icon="arrow-up" disabled={busy || index===0} onPress={()=>void move(index,index-1)}/>
          <Glyph colors={colors} label={'Descer '+item.title} icon="arrow-down" disabled={busy || index===stories.length-1} onPress={()=>void move(index,index+1)}/>
          <Glyph colors={colors} label={'Remover '+item.title+' da lista'} icon="trash-outline" disabled={busy} onPress={()=>Alert.alert(
            'Remover da lista?',item.title,[{text:'Cancelar',style:'cancel'},{text:'Remover',style:'destructive',
              onPress:()=>void update({listId:list.id,storyId:item.id},'DELETE','História removida da lista.')}])}/>
        </View>
      </View>)}
    </>}
  </Page>;
}

type Article = {id:string; design_credit?:string; title:string; published_at?:string; summary?:string; description?:string; body?:string; body_html?:string; content?:string};
type News = {articles:Article[]};
export function plainText(value:string) {
  const doc=parseDocument(value);
  type Child=typeof doc.children[number];
  function extract(nodes:Child[]): string {
    return nodes.map(node=>node.type==='text' ? node.data : 'children' in node && node.type==='tag'
      ? extract(node.children)+(/^(p|h[1-6]|li|br|div)$/.test(node.name) ? '\n\n' : '') : '').join('');
  }
  return extract(doc.children).trim();
}

const editionDates:Record<string,string>={
  'abertura-novidades-e-moderacao':'29 de novembro de 2026',
  'atualizacao-6-novembro-2026':'6 de novembro de 2026',
  'convites-e-vagas-moderacao':'20 de novembro de 2026',
  'doacoes-e-novidades':'7 de novembro de 2026',
  'grifos-coautoria-e-novidades':'30 de novembro de 2026',
  'leitura-natal-e-apoio':'29 de novembro de 2026',
  'mural-perfis-e-grupos':'29 de novembro de 2026',
  'nooklie-de-volta':'14 de novembro de 2026',
};
function newsDate(item:Article) {
  if(!item.published_at) return editionDates[item.id];
  const date=new Date(item.published_at);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Sao_Paulo'});
}
const archive:Article[]=newsArticleSlugs.map(id=>({id,...newsArticles[id]}));

export function NativeNews({colors:c,navigate,id,workspace,guest=false}:{guest?:boolean;colors:Colors;navigate:Navigate;id?:string;workspace?:boolean}) {
  const local=isNewsArticle(id);
  const archived=id==='arquivo';
  const result=useResource<News>(local || archived ? null : '/api/news/article?'+(id ? 'id='+encodeURIComponent(id) : 'list=1'),0,guest);
  const [search,setSearch]=useState('');
  const term=normalizeReaderText(search);
  const items=archived?archive:local?archive.filter(a=>a.id===id):result.value?.articles??[];
  const back=<Action colors={c} icon="arrow-back" label="Voltar ao Jornal Nooklie" onPress={()=>navigate('/noticias')}/>;
  const status=<Status colors={c} busy={result.busy} error={result.error} retry={()=>void result.refresh()}
    empty={!items.length?'Nenhuma matéria disponível.':undefined}/>;
  if(id && !archived) {
    const item=items[0];
    if(!item) return <Page colors={c}>{back}{status}</Page>;
    const date=newsDate(item);
    const body=local ? (articles[id]??[]).join('\n\n') : item.body || (item.body_html ? plainText(item.body_html) : item.content || '');
    const sections=body.split(/(?=^## )/m);
    const matches=term?sections.filter(section=>normalizeReaderText(section).includes(term)):sections;
    return <Page colors={c}>
      {back}
      <View style={[panel(c),{padding:20,borderRadius:24,gap:16}]}>
        <View style={{gap:6}}>
          <Text style={{color:c.accent,fontWeight:'800'}}>Jornal Nooklie</Text>
          <Text style={{color:c.muted}}>{date?date+' · ':''}Equipe Nooklie</Text>
        </View>
        <Text selectable accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:30,lineHeight:37,color:c.fg}}>{item.title}</Text>
        {!!(item.summary||item.description) && <Text selectable style={{fontFamily:'nkdmsans',fontSize:18,lineHeight:30,color:c.fg}}>{item.summary||item.description}</Text>}
        {!!item.design_credit && <Label colors={c} muted>Arte por {item.design_credit}</Label>}
        <View style={{height:1,backgroundColor:c.border}}/>
        {sections.length>1 && <Field colors={c} accessibilityLabel="Buscar na matéria" placeholder="Buscar na matéria" value={search} onChangeText={setSearch}/>}
        {!!term && <Action colors={c} icon="close-circle-outline" label={'Limpar busca ('+matches.length+')'} onPress={()=>setSearch('')}/>}
        {!matches.length && <Label colors={c} muted>Nenhuma seção encontrada.</Label>}
        {matches.map((section,index)=><ArticleText key={index} colors={c} body={section}/>)}
      </View>
      <Action colors={c} label="Compartilhar matéria" icon="share-social-outline" onPress={()=>void Share.share({
        message:item.title+'\nhttps://nooklie.app'+articleHref(item.id),
      }).catch(()=>Alert.alert('Não foi possível compartilhar a matéria.'))}/>
      {!guest&&<NewsComments colors={c} article={item.id}/>}
    </Page>;
  }
  const visible=term?items.filter(item=>normalizeReaderText([item.title,item.summary,item.description,newsDate(item)].join(' ')).includes(term)):items;
  return <Page colors={c}>
    {archived && back}
    <LinearGradient start={{x:0,y:0}} end={{x:1,y:1}} colors={c.dark?['#291522','#21131e','#171018']:[c.surface,c.bg]}
      style={[panel(c),{borderRadius:30,padding:25,borderColor:c.accent+'35'}]}>
      <Text style={{fontWeight:'800',color:c.accent,fontSize:12,letterSpacing:3}}>NOOKLIE</Text>
      <Text accessibilityRole="header" style={{color:c.fg,fontFamily:'nkoutfit',fontSize:34,lineHeight:39}}>{archived?'Arquivo do Jornal':'Notícias e novidades.'}</Text>
      {!archived && <Text style={{color:c.muted,fontFamily:'nkdmsans',fontSize:16,lineHeight:26}}>Acompanhe novidades da plataforma, atualizações e tudo o que está acontecendo dentro do Nooklie.</Text>}
    </LinearGradient>
    {!archived && <View style={[styles.wrap,{justifyContent:'space-between'}]}>
      <Action colors={c} icon="archive-outline" label="Arquivo do Jornal" onPress={()=>navigate('/noticias/arquivo')}/>
      {workspace && <Action colors={c} label="Central da Equipe" icon="create-outline" onPress={()=>navigate('/equipe/central')}/>}
    </View>}
    {archived && <Field colors={c} accessibilityLabel="Buscar edições" placeholder="Buscar edições" value={search} onChangeText={setSearch}/>}
    {status}
    {!!term && !visible.length && <Label colors={c} muted>Nenhuma edição encontrada.</Label>}
    {visible.map(item=>{
      const date=newsDate(item);
      const edition=isNewsArticle(item.id);
      const action=edition?'Ler a edição':'Ler a matéria';
      const plain=edition && ['leitura-natal-e-apoio','originais','boas-vindas'].includes(item.id);
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={action+' — '+item.title}
        onPress={()=>navigate(articleHref(item.id))} style={({pressed})=>({opacity:pressed?.78:1})}>
        <LinearGradient start={{x:0,y:0}} end={{x:1,y:1}} colors={plain?[c.surface,c.surface]:c.dark?['#4e203e','#291522','#171018']:[c.surface,c.bg]}
          style={[panel(c),{borderRadius:24,padding:22,borderColor:plain?c.border:c.accent+'66'}]}>
          {edition && <Text style={{color:c.accent,fontSize:13,fontWeight:'700'}}>Novidades da plataforma{date?' · '+date:''}</Text>}
          <Text style={{color:c.fg,fontFamily:'nkoutfit',fontSize:27,lineHeight:33}}>{item.title}</Text>
          {!!(item.summary||item.description) && <Text style={{color:c.dark?'#e0d5de':c.muted,fontFamily:'nkdmsans',fontSize:16,lineHeight:26}}>{item.summary||item.description}</Text>}
          <View style={[styles.row,{minHeight:44}]}>
            <Text style={{fontSize:16,fontWeight:'800',color:c.accent}}>{action}</Text>
            <Ionicons name="arrow-forward" size={18} color={c.accent}/>
          </View>
        </LinearGradient>
      </Pressable>
    })}
  </Page>;
}

type NewsComment = {id:string;body?:string;parent_id?:string;created_at:string;author?:Account;deleted?:boolean;can_delete?:boolean};
type NewsDiscussion = {comments:NewsComment[];viewer_id?:string;can_moderate?:boolean;next_cursor?:{created_at:string;id:string}|null};
export function NewsComments({colors,article}:{colors:Colors;article:string}) {
  const endpoint='/api/news/comments';
  const discussion=useResource<NewsDiscussion>(queryPath(endpoint,{article}));
  const [draft,setDraft]=useState('');
  const [reply,setReply]=useState<NewsComment>();
  const [older,setOlder]=useState<NewsComment[]>([]);
  const [cursor,setCursor]=useState<NewsDiscussion['next_cursor']>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const next=cursor===undefined ? discussion.value?.next_cursor : cursor;
  const items=[...new Map([...older,...(discussion.value?.comments ?? [])].map(item=>[item.id,item])).values()];
  async function update(task:()=>Promise<void>) {
    if(busy) return;
    setBusy(true);setError('');
    try {await task();}
    catch(failure){setError(messageOf(failure));}
    finally{setBusy(false);}
  }
  async function more() {
    await update(async()=>{
      const page=await api<NewsDiscussion>(queryPath(endpoint,{article,cursor:JSON.stringify(next)}));
      setOlder(old=>[...page.comments,...old]);setCursor(page.next_cursor ?? null);
    });
  }
  return <View style={{gap:10}}>
    <Label colors={colors} title>Comentários</Label>
    <Status colors={colors} busy={discussion.busy} error={discussion.error} retry={()=>void discussion.refresh()}/>
    {!!next && <Action colors={colors} label="Ver comentários anteriores" disabled={busy} onPress={()=>void more()}/>}
    {items.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,marginLeft:item.parent_id ? 18 : 0}]}>
      {!item.deleted && <View style={styles.row}><Avatar colors={colors} person={item.author} size={28}/>
        <Label colors={colors} muted>{nameOf(item.author)} · {dateOf(item.created_at)}</Label></View>}
      <Label colors={colors} muted={item.deleted}>{item.deleted ? 'Comentário removido.' : item.body}</Label>
      {!item.deleted && <View style={styles.wrap}>
        {!!discussion.value?.viewer_id && <Action colors={colors} label="Responder" onPress={()=>setReply(item)}/>}
        {(item.can_delete || discussion.value?.can_moderate) && <Action colors={colors} label="Remover" disabled={busy}
          onPress={()=>Alert.alert('Remover comentário?', undefined,[{text:'Cancelar',style:'cancel'},{text:'Remover',style:'destructive',
            onPress:()=>void update(async()=>{
              await send(endpoint,{article,id:item.id},'DELETE');
              setOlder(current=>current.map(row=>row.id===item.id ? {...row,deleted:true,author:undefined,body:undefined} : row));
              await discussion.refresh(true);
            })}])}/>}
      </View>}
    </View>)}
    {!!discussion.value?.viewer_id && <>
      {reply && <View style={styles.row}><Label colors={colors} muted>Respondendo a {nameOf(reply.author)}</Label>
        <Glyph colors={colors} label="Cancelar resposta" icon="close" onPress={()=>setReply(undefined)}/></View>}
      <Field colors={colors} placeholder="Escreva um comentário" accessibilityLabel="Comentário" value={draft} onChangeText={setDraft} maxLength={3000} multiline/>
      <Action colors={colors} label="Publicar comentário" primary disabled={busy || !draft.trim()} onPress={()=>void update(async()=>{
        await send(endpoint,{article,body:draft.trim(),parent_id:reply?.id});
        setDraft('');setReply(undefined);await discussion.refresh(true);
      })}/>
    </>}
    <Status colors={colors} busy={busy} error={error}/>
  </View>;
}

export function NativeSavedPosts({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const [page,setPage]=useState(0);
  const data=useResource<{posts:{id:string;body:string;image_url?:string}[];hasMore:boolean}>(
    queryPath('/api/nook-posts/save',{list:'1',offset:String(page*30)}));
  return <Page colors={colors}>
    <Label colors={colors} title>Publicações salvas</Label>
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}
      empty={data.value && !data.value.posts.length ? 'Nenhuma publicação salva por aqui.' : undefined}/>
    {data.value?.posts.map(post=><View key={post.id} style={panel(colors)}>
      {!!contentUri(post.image_url) && <Image source={{uri:contentUri(post.image_url)}} style={{height:120,borderRadius:10}} resizeMode="cover"/>}
      {!!post.body && <Text numberOfLines={4} style={{color:colors.fg}}>{post.body}</Text>}
      <Action colors={colors} label="Abrir publicação" onPress={()=>navigate(queryPath('/feed',{post:post.id}))}/>
    </View>)}
    <View style={styles.wrap}>
      {page>0 && <Action colors={colors} label="Página anterior" onPress={()=>setPage(page-1)}/>}
      {data.value?.hasMore && <Action colors={colors} label="Próxima página" onPress={()=>setPage(page+1)}/>}
    </View>
  </Page>;
}

export function NativeHelp({ colors,navigate }: { colors:Colors;navigate:Navigate }) {
  const [subject,setSubject]=useState('');
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const links:Record<string,[string,string]>={
    Leitura:['Abrir biblioteca','/biblioteca'],Escrita:['Abrir NookDocs','/nookdocs'],Perfil:['Editar perfil','/configuracoes/perfil'],
    Notificações:['Ver notificações','/notificacoes'],Imagens:['Abrir Feed','/feed'],Aparência:['Abrir configurações','/configuracoes'],
    Serviços:['Encontrar profissionais','/designers-e-servicos'],Listas:['Abrir listas','/listas-de-leitura']
  };
  const topics=helpTopics.filter(([title,copy])=>normalize(title+' '+copy).includes(normalize(subject)));
  return <Page colors={colors}>
    <Banner colors={colors}><Intro colors={colors} title="Ajuda com o aplicativo" icon="help-buoy-outline" kicker="Central de ajuda" info="Busque um assunto ou explore os atalhos abaixo."/></Banner>
    <Field colors={colors} accessibilityLabel="Buscar ajuda" placeholder="Buscar ajuda" value={subject} onChangeText={setSubject}/>
    <PublishedGuides colors={colors} query={subject}/>
    <Heading colors={colors}>Atalhos de ajuda</Heading>
    {topics.map(([title,copy,icon])=><View key={title} style={panel(colors)}>
      <View style={styles.row}>
        <View style={{padding:9,borderRadius:14,backgroundColor:colors.accent+'22'}}>
          <Ionicons name={icon} size={21} color={colors.accent}/>
        </View>
        <Heading colors={colors}>{title}</Heading>
      </View>
      <Label colors={colors}>{copy}</Label>
      {links[title]&&<Action colors={colors} icon="arrow-forward-circle-outline" label={links[title][0]} onPress={()=>navigate(links[title][1])}/>}
    </View>)}
    {!topics.length&&<Label colors={colors} muted>Nenhum atalho encontrado.</Label>}
    <Action colors={colors} primary icon="mail-outline" label="Falar com a Ouvidoria" onPress={()=>navigate('/ouvidoria')}/>
  </Page>;
}
const helpTopics=[
      ['Serviços','Use os filtros para encontrar profissionais de capas, revisão, tradução e outros serviços.','brush-outline'],
      ['Listas','Crie uma lista de leitura e escolha se ela aparece no seu perfil.','bookmarks-outline'],
      ['Leitura','Na Biblioteca, escolha Grade, Estante ou Lombadas. Toque na capa para abrir a obra e selecionar um capítulo.','book-outline'],
      ['Escrita','Em Escrever, abra Minhas histórias para editar capítulos. Para trabalhar em um documento, abra o NookDocs.','create-outline'],
      ['Perfil','Abra Editar perfil para personalizar a capa e a fonte. Publique o tema para exibi-lo no perfil.','person-outline'],
      ['Notificações','Use o sino para abrir as notificações. O selo no ícone do app pode ser ativado nas configurações do Android.','notifications-outline'],
      ['Imagens','Abra uma imagem pelo Feed e toque nos três pontos para denunciar ou salvar na pasta Imagens/nooklie.','images-outline'],
      ['Aparência','Abra Configurações no menu para escolher o tema do aplicativo.','color-palette-outline'],
] as const;
