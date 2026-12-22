import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { type Account, type Colors, type Navigate, Action, Avatar, Field, Glyph, Label, NativeVideo, Page, Status, Tabs, attach, dateOf, localUrl, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';
import type { PostImage } from './PostImageViewer';
import { NativeReport } from './NativeSafety';
import { normalizeMutedText } from './NativeAccount';

export type Post = {
  id:string; body?:string; image_url?:string; story_id?:string; news_slug?:string; author?:Account;
  media?:{id:string;media_url:string;media_type:string}[]; created_at:string; reaction_counts?:Record<string,number>;
  user_reactions?:string[]; comments_count?:number; reposts_count?:number; quotes_count?:number; viewer_reposted?:boolean; saved?:boolean;
  repost?:{ id:string; author:Account }; quote?:{ id:string; body?:string; author?:Account };
};
type Posts = { posts:Post[]; next_cursor?:string };
type Reply = { id:string; author?:Account; content:string; created_at:string; parent_id?:string; image_url?:string };
type Story = { id:string; user_id:string; user:Account; media_type:string; media_url?:string; thought?:string; expires_at?:string;
  poll?: {question:string;options:string[];choice:number|null;totals:number[]|null}; };
type Mode = 'post' | 'story' | 'quote';
const heart = '❤️';

export function PostCard({ post, colors, navigate, openImage, changed, quote }: {
  post:Post;colors:Colors;navigate:Navigate;openImage:(image:PostImage)=>void;changed:()=>void;quote?:(post:Post)=>void;
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const locked = useRef(false);
  const [report,setReport] = useState(false);
  const [quoting,setQuoting] = useState(false);
  async function mutate(path:string,method:'POST'|'DELETE'='POST') {
    if (locked.current) return;
    locked.current=true;setBusy(true);setError('');
    try { await send(path,{post_id:post.id,...(path.endsWith('/reactions') ? {emoji:heart} : {})},method);changed(); }
    catch (error) { setError(messageOf(error)); }
    finally { locked.current=false;setBusy(false); }
  }
  const pictures = post.media?.length ? post.media : post.image_url ? [{id:post.id,media_url:post.image_url,media_type:'image'}] : [];
  const photos = pictures.flatMap((item,index)=>{
    const url = item.media_type==='video' ? undefined : contentUri(item.media_url);
    return url ? [{id:post.id,url,number:index+1}] : [];
  });
  const profile = post.author?.username;
  const openPost = () => navigate(queryPath('/feed',{post:post.id}));
  const reposts = post.reposts_count ?? 0;
  const quotes = post.quotes_count ?? 0;
  return <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    {post.repost && <Label colors={colors} muted>{nameOf(post.repost.author)} republicou</Label>}
    <Pressable disabled={!profile} onPress={()=>navigate('/perfil/'+encodeURIComponent(profile!))} style={styles.row}>
      <Avatar person={post.author} colors={colors}/>
      <View style={{flex:1}}>
        <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:15}}>{nameOf(post.author)}</Text>
        {!!profile && <Text style={{color:colors.muted}}>@{profile}</Text>}
      </View>
      <Text style={{color:colors.muted,fontSize:11}}>{dateOf(post.created_at)}</Text>
      {!quote && <Glyph colors={colors} label="Abrir publicação" icon="arrow-forward" onPress={openPost}/>}
    </Pressable>
     {!!post.body && (quote
      ? <Text selectable style={{color:colors.fg,fontSize:16,lineHeight:24}}>{post.body}</Text>
      : <Pressable accessibilityRole="button" accessibilityHint="Abre a publicação e suas respostas" onPress={openPost}>
          <Text style={{color:colors.fg,fontSize:16,lineHeight:24}}>{post.body}</Text>
        </Pressable>)}
    {post.quote && <Pressable onPress={()=>navigate(queryPath('/feed',{post:post.quote!.id}))} style={[styles.card,{borderColor:colors.border}]}>
      <Label colors={colors} muted>{nameOf(post.quote.author)}</Label>
      {!!post.quote.body && <Text numberOfLines={3} style={{color:colors.fg}}>{post.quote.body}</Text>}
    </Pressable>}
    {pictures.map((item,index)=>{
      if (item.media_type==='video') return <NativeVideo key={item.id} source={localUrl('/api/nook-posts/video/'+encodeURIComponent(item.id))}/>;
      const uri = contentUri(item.media_url);
      return uri ? <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Abrir imagem '+(index+1)} onPress={()=>openImage({url:uri,id:post.id,number:index+1,photos})}>
        <Image source={{uri}} style={{width:'100%',height:210,borderRadius:12,backgroundColor:colors.bg}} resizeMode="cover"/>
      </Pressable> : null;
    })}
    {!!post.story_id && <Action label="Ler história" icon="book-outline" colors={colors} onPress={()=>navigate('/historia/'+post.story_id)}/>}
    {!!post.news_slug && <Action label="Ler matéria" icon="newspaper-outline" colors={colors} onPress={()=>navigate('/noticias/'+post.news_slug)}/>}
    <View style={[styles.row,{justifyContent:'space-between',gap:0}]}>
      <View style={[styles.row,{gap:0}]}>
        <Glyph colors={colors} label="Comentários" icon="chatbubble-outline" onPress={()=>navigate(queryPath('/feed',{post:post.id}))}/>
        {!!post.comments_count && <Text style={{color:colors.muted,fontSize:12}}>{post.comments_count}</Text>}
      </View>
      <View style={[styles.row,{gap:0}]}>
        <Glyph colors={colors} label={`Nooklar · ${reposts} sem comentário e ${quotes} com comentário`}
          icon="repeat-outline" selected={post.viewer_reposted} disabled={busy} onPress={()=>Alert.alert('Nooklar',
            `${reposts} sem comentário · ${quotes} com comentário`,[
              {text:'Cancelar',style:'cancel'},
              {text:post.viewer_reposted ? 'Desfazer nooklada' : 'Sem comentário',
                onPress:()=>void mutate('/api/nook-posts/reposts',post.viewer_reposted ? 'DELETE' : 'POST')},
              {text:'Com comentário',onPress:()=>quote ? quote(post) : setQuoting(true)},
            ])}/>
        {reposts+quotes>0 && <Text style={{color:colors.muted,fontSize:12}}>{reposts+quotes}</Text>}
      </View>
      <View style={[styles.row,{gap:0}]}>
        <Glyph colors={colors} label="Curtir" icon={post.user_reactions?.includes(heart) ? 'cloud' : 'cloud-outline'}
          selected={post.user_reactions?.includes(heart)} disabled={busy} onPress={()=>void mutate('/api/nook-posts/reactions')}/>
        {!!post.reaction_counts?.[heart] && <Text style={{color:colors.muted,fontSize:12}}>{post.reaction_counts[heart]}</Text>}
      </View>
      <Glyph colors={colors} label="Salvar" icon={post.saved ? 'bookmark' : 'bookmark-outline'} selected={post.saved} disabled={busy} onPress={()=>void mutate('/api/nook-posts/save')}/>
      <Glyph colors={colors} label="Compartilhar" icon="share-social-outline" onPress={()=>void Share.share({message:localUrl(queryPath('/feed',{post:post.id}))})}/>
    </View>
    {quote && reposts+quotes>0 && <Label colors={colors} muted>
      {reposts} sem comentário · {quotes} com comentário
    </Label>}
    <View style={styles.wrap}>
      {quote && <Action colors={colors} label="Citar" onPress={()=>quote(post)}/>}
      <Action colors={colors} label="Denunciar publicação" icon="flag-outline" onPress={()=>setReport(true)}/>
    </View>
    {quoting && <Compose colors={colors} mode="quote" target={post} close={()=>setQuoting(false)} saved={changed}/>}
    {report && <NativeReport colors={colors} type="post" id={post.id} close={()=>setReport(false)}/>}
    {!!error && <Status colors={colors} error={error}/>}
  </View>;
}

function Compose({ colors, mode, target, close, saved }: {colors:Colors;mode:Mode;target?:Post;close:()=>void;saved:()=>void}) {
  const [body,setBody] = useState('');
  const [files,setFiles] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [storyLink,setStoryLink] = useState('');
  const [poll,setPoll] = useState('');
  const [answers,setAnswers] = useState(['','']);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const lock = useRef(false);
  const story = mode==='story';
  async function choose() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images','videos'],
        allowsMultipleSelection: !story, selectionLimit: story ? 1 : 4, quality:1,
      });
      if (!result.canceled) setFiles(result.assets);
    } catch (failure) { setError(messageOf(failure)); }
  }
  async function publish() {
    if (lock.current || (!body.trim() && !files.length)) return;
    lock.current=true;setBusy(true);setError('');
    try {
      if (story) {
        const form = new FormData();
        if (files[0]) {
          attach(form,'file',files[0]);
          if (storyLink.trim()) form.append('link',storyLink.trim());
          if (poll.trim()) {
            form.append('poll_question',poll.trim());
            for (const option of answers.map(x=>x.trim()).filter(Boolean)) form.append('poll_option',option);
          }
        } else form.append('kind','mood');
        if (body.trim()) form.append('thought',body.trim());
        await send('/api/stories',form);
      } else if (target) await send('/api/nook-posts/reposts',{post_id:target.id,comment:body.trim()});
      else if (files.length) {
        const form = new FormData();
        form.append('origin','feed');form.append('body',body.trim());
        files.forEach(file=>attach(form,'files',file));
        await send('/api/nook-posts/attachments',form);
      } else await send('/api/nook-posts',{origin:'feed',body:body.trim()});
      saved();close();
    } catch (failure) { setError(messageOf(failure)); }
    finally { lock.current=false;setBusy(false); }
  }
  return <Modal visible animationType="slide" onRequestClose={()=>{ if (!busy) close(); }}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <Page colors={colors}>
        <View style={styles.row}>
          <Glyph colors={colors} label="Fechar" icon="close" disabled={busy} onPress={close}/>
          <Label colors={colors} title>{story ? 'Publicar story' : target ? 'Citar publicação' : 'Criar post'}</Label>
        </View>
        <Field colors={colors} multiline placeholder={story ? 'Seu pensamento' : 'O que você quer compartilhar?'} value={body} onChangeText={setBody}
          maxLength={story ? 180 : 5000} editable={!busy}/>
        {!target && <Action colors={colors} icon="image-outline" label="Escolher mídia" onPress={()=>void choose()} disabled={busy}/>}
        {!!files.length && <View style={styles.wrap}>{files.map(file=><Pressable key={file.uri} onPress={()=>setFiles(old=>old.filter(x=>x.uri!==file.uri))} accessibilityLabel="Remover anexo">
          {file.type==='video' ? <Action colors={colors} icon="film-outline" label="Remover vídeo" onPress={()=>setFiles(old=>old.filter(x=>x.uri!==file.uri))}/> :
            <Image source={{uri:file.uri}} style={{width:70,height:70,borderRadius:10}}/>}
        </Pressable>)}</View>}
        {story && !!files.length && <>
          <Field colors={colors} placeholder="Link (opcional)" autoCapitalize="none" value={storyLink} onChangeText={setStoryLink}/>
          <Field colors={colors} placeholder="Pergunta da enquete (opcional)" value={poll} onChangeText={setPoll}/>
          {!!poll.trim() && answers.map((answer,index)=><Field key={index} colors={colors} placeholder={'Opção '+(index+1)} value={answer}
            onChangeText={text=>setAnswers(old=>old.map((value,i)=>i===index ? text : value))}/>)}
        </>}
        <Status colors={colors} error={error}/>
        <Action colors={colors} label={busy ? 'Publicando…' : 'Publicar'} primary onPress={()=>void publish()} disabled={busy || (!body.trim() && !files.length) || !!(story && poll.trim() && answers.some(a=>!a.trim()))}/>
      </Page>
    </SafeAreaView>
  </Modal>;
}

function StoryPopup({ item, colors, close, current, update }: {
  item:Story;colors:Colors;close:()=>void;current?:string;update:(story:Story)=>void;
}) {
  const [text,setText] = useState('');
  const [feedback,setFeedback] = useState('');
  const [busy,setBusy] = useState(false);
  const uri = contentUri(item.media_url);
  async function interact(payload:object) {
    if (busy) return;
    setBusy(true);setFeedback('');
    try {
      const data = await send<{choice:number;totals:number[]}>('/api/social-stories/'+item.id+'/interaction',payload);
      if ('choice' in payload && item.poll) update({...item,poll:{...item.poll,choice:data.choice,totals:data.totals}});
      else {setText(''); setFeedback('Resposta enviada no Chat.');}
    } catch (error) {setFeedback(messageOf(error));}
    finally {setBusy(false);}
  }
  return <Modal animationType="fade" onRequestClose={close}><SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
    <Page colors={colors}>
      <View style={styles.row}><Glyph colors={colors} label="Fechar story" icon="close" onPress={close}/><Avatar person={item.user} colors={colors}/><Label colors={colors}>{nameOf(item.user)}</Label></View>
      {uri && (item.media_type==='video' ? <NativeVideo source={uri}/> :
        <Image source={{uri}} style={{height:360,width:'100%'}} resizeMode="contain"/>)}
      {!!item.thought && <Label colors={colors}>{item.thought}</Label>}
      {item.poll && <>
        <Text style={{color:colors.fg,fontSize:19,fontWeight:'700'}}>{item.poll.question}</Text>
        {item.poll.options.map((option,i)=><Action key={i} colors={colors} primary={item.poll?.choice===i} disabled={busy || item.user_id===current || item.poll?.choice!=null}
          label={option+(item.poll?.totals ? ' · '+item.poll.totals[i] : '')} onPress={()=>void interact({action:'vote',choice:i})}/>)}
      </>}
      {item.user_id!==current && <View style={styles.row}>
        <Field colors={colors} placeholder="Responder no Chat" value={text} onChangeText={setText} maxLength={1000} style={{flex:1}}/>
        <Glyph colors={colors} label="Enviar resposta" icon="send" disabled={busy || !text.trim()} onPress={()=>void interact({action:'reply',text})}/>
      </View>}
      {!!feedback && <Label colors={colors}>{feedback}</Label>}
    </Page>
  </SafeAreaView></Modal>;
}

export function NativeFeed({ colors, navigate, account, club, search, following, openImage, mutedWords }: {
  colors:Colors;navigate:Navigate;account:Account;mutedWords:string[];club?:string;search?:boolean;following?:boolean;openImage:(image:PostImage)=>void;
}) {
  const [tab,setTab] = useState(following ? 'Seguindo' : 'Feed');
  const [query,setQuery] = useState('');
  const [older,setOlder] = useState<Post[]>([]);
  const [cursor,setCursor] = useState<string>();
  const [paging,setPaging] = useState(false);
  const [pagingError,setPagingError] = useState('');
  const [mode,setMode] = useState<Mode>();
  const [plus,setPlus] = useState(false);
  const [selected,setSelected] = useState<Story>();
  const scope = tab==='Seguindo' && !club ? 'following' : undefined;
  const endpoint = queryPath('/api/feed',{scope,club});
  const feed = useResource<Posts>(endpoint);
  const stories = useResource<{stories:Story[]}>('/api/stories');
  const pins = useResource<{clubs:{id:string;name:string}[]}>('/api/writing-clubs?pinned=1');
  const active = useRef(endpoint);
  active.current = endpoint;
  useEffect(()=>{setOlder([]);setCursor(undefined);setPagingError('');},[endpoint,feed.value?.next_cursor]);
  const next = cursor ?? feed.value?.next_cursor;
  const posts = [...new Map([...(feed.value?.posts ?? []),...older].map(item=>[(item.repost?.id || item.id),item])).values()];
  const term = query.trim().toLocaleLowerCase('pt-BR');
  const mutedPatterns = useMemo(() => mutedWords.flatMap(word => {
    const plain = normalizeMutedText(word);
    if (!plain) return [];
    const escaped = plain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^\\p{L}\\p{N}_])' + escaped + '(?:$|[^\\p{L}\\p{N}_])', 'u');
  }), [mutedWords]);
  const filtered = posts.filter(post => {
    if (mutedPatterns.length && [post.body, post.quote?.body].some(text => text &&
      mutedPatterns.some(pattern => pattern.test(normalizeMutedText(text))))) return false;
    return !term || [post.body,post.author?.display_name,post.author?.username].some(value=>value?.toLocaleLowerCase('pt-BR').includes(term));
  });

  function refresh() {
    setOlder([]);setCursor(undefined);setPagingError('');
    void feed.refresh();void stories.refresh(true);void pins.refresh(true);
  }
  async function more() {
    if (!next || paging) return;
    setPaging(true);setPagingError('');
    try {
      const result = await api<Posts>(queryPath('/api/feed',{scope,club,before:next}));
      if (active.current===endpoint) {setOlder(old=>[...old,...result.posts]);setCursor(result.next_cursor || '');}
    } catch (error) {if (active.current===endpoint) setPagingError(messageOf(error));}
    finally {setPaging(false);}
  }
  function choose(tabName:string) {
    if (tabName==='Clubes') navigate('/clubes');else if (club) navigate(queryPath('/feed',{scope:tabName==='Seguindo' ? 'following' : undefined}));
    else setTab(tabName);
  }
  const users = [...new Map((stories.value?.stories ?? []).filter(s=>!s.expires_at || new Date(s.expires_at).getTime()>Date.now()).map(s=>[s.user_id,s])).values()];
  const selectMode = (value:Mode)=>{setPlus(false);setMode(value);};
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <FlatList data={filtered} keyExtractor={item=>item.repost?.id || item.id} refreshing={feed.busy && !!feed.value} onRefresh={refresh}
      keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:10,paddingBottom:84}}
      ListHeaderComponent={<View style={{gap:10,marginBottom:3}}>
        <Label colors={colors} title>{club ? pins.value?.clubs.find(item=>item.id===club)?.name || 'Feed do clube' : 'Feed'}</Label>
        <Field colors={colors} placeholder="Buscar no feed" accessibilityLabel="Buscar nas publicações carregadas" autoFocus={search}
          value={query} onChangeText={setQuery} returnKeyType="search"/>
        {!club && <>
          <View style={styles.row}>
            <Action colors={colors} label="Calendário" icon="calendar-outline" style={{flex:1}} onPress={()=>navigate('/calendario')}/>
            <Action colors={colors} label="NookView" icon="sparkles-outline" style={{flex:1}} onPress={()=>navigate('/nookview')}/>
          </View>
          {!!users.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:12,paddingVertical:5}}>
            {users.map(item=><Pressable key={item.id} onPress={()=>setSelected(item)} accessibilityRole="button" accessibilityLabel={'Story de '+nameOf(item.user)}
              style={{alignItems:'center',width:70,gap:4}}>
              <View style={{borderWidth:2,borderColor:colors.accent,padding:2,borderRadius:32}}><Avatar colors={colors} person={item.user} size={48}/></View>
              <Text numberOfLines={1} style={{color:colors.muted,maxWidth:'100%',fontSize:11}}>{nameOf(item.user)}</Text>
            </Pressable>)}
          </ScrollView>}
        </>}
        <Tabs colors={colors} items={['Feed','Seguindo','Clubes']} value={club ? 'Clubes' : tab} change={choose}/>
        {!!pins.value?.clubs.length && <ScrollView horizontal contentContainerStyle={{gap:8}} showsHorizontalScrollIndicator={false}>
          {pins.value.clubs.map(item=><Action key={item.id} colors={colors} label={item.name} icon="pin-outline" primary={club===item.id}
            onPress={()=>navigate(queryPath('/feed',{clube:item.id}))}/>)}
        </ScrollView>}
      </View>}
      ListEmptyComponent={<Status colors={colors} busy={feed.busy} error={feed.error} retry={refresh} empty="Nenhuma publicação por aqui."/>}
      ListFooterComponent={<View style={{gap:8}}>
        {!!pagingError && <Status colors={colors} error={pagingError}/>}
        {next && <Action colors={colors} label={paging ? 'Carregando…' : 'Carregar mais publicações'} disabled={paging} onPress={()=>void more()}/>}
      </View>}
      renderItem={({item})=><PostCard post={item} colors={colors} navigate={navigate} openImage={openImage} changed={()=>void feed.refresh(true)}/>}/>
    {!club && <>
      {plus && <View style={[styles.card,{position:'absolute',bottom:82,right:16,backgroundColor:colors.bg,borderColor:colors.border,elevation:9}]}>
        <Action colors={colors} label="Criar post" icon="create-outline" onPress={()=>selectMode('post')}/>
        <Action colors={colors} label="Publicar story" icon="camera-outline" onPress={()=>selectMode('story')}/>
      </View>}
      <Pressable accessibilityRole="button" accessibilityLabel="Criar conteúdo" accessibilityState={{expanded:plus}} onPress={()=>setPlus(value=>!value)}
        style={[styles.fab,{backgroundColor:colors.accent}]}>
        <Ionicons name={plus ? 'close' : 'add'} size={29} color={colors.onAccent}/>
      </Pressable>
    </>}
    {mode && <Compose colors={colors} mode={mode} close={()=>setMode(undefined)} saved={refresh}/>}
    {selected && <StoryPopup item={selected} colors={colors} current={account.id} close={()=>setSelected(undefined)} update={setSelected}/>}
  </View>;
}

export function NativePost({ id, colors, navigate, openImage }: {id:string;colors:Colors;navigate:Navigate;openImage:(photo:PostImage)=>void}) {
  const post = useResource<{post:Post}>(queryPath('/api/nook-posts/detail',{id}));
  const replies = useResource<{comments:Reply[]}>(queryPath('/api/nook-comments',{post_id:id}));
  const [text,setText] = useState('');
  const [replying,setReplying] = useState<Reply>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [quote,setQuote] = useState<Post>();
  async function reply() {
    if (!text.trim() || busy) return;
    setBusy(true);setError('');
    try {
      const form = new FormData();
      form.append('post_id',id);form.append('content',text.trim());
      if (replying) form.append('parent_id',replying.id);
      await send('/api/nook-comments',form);
      setText('');setReplying(undefined);void replies.refresh();void post.refresh(true);
    } catch (error) {setError(messageOf(error));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>Comentários</Label>
    <Status colors={colors} busy={post.busy} error={post.error} retry={()=>void post.refresh()}/>
    {post.value?.post && <>
      <PostCard post={post.value.post} colors={colors} navigate={navigate} openImage={openImage} changed={()=>void post.refresh(true)} quote={setQuote}/>
      {replying && <Action label={'Respondendo a '+nameOf(replying.author)+' · Cancelar'} colors={colors} onPress={()=>setReplying(undefined)}/>}
      <View style={styles.row}><Field colors={colors} placeholder="Escrever resposta" value={text} onChangeText={setText} maxLength={5000} style={{flex:1}}/>
        <Glyph colors={colors} label="Enviar resposta" icon="send" disabled={busy || !text.trim()} onPress={()=>void reply()}/></View>
      <Status colors={colors} busy={replies.busy} error={error || replies.error} retry={()=>void replies.refresh()} empty={!replies.value?.comments.length ? 'Seja a primeira pessoa a responder.' : undefined}/>
      {replies.value?.comments.map(comment=><View key={comment.id} style={[styles.card,{marginLeft:comment.parent_id ? 14 : 0,borderColor:colors.border,backgroundColor:colors.surface}]}>
        <View style={styles.row}><Avatar colors={colors} person={comment.author} size={30}/><Label colors={colors}>{nameOf(comment.author)}</Label></View>
        <Label colors={colors}>{comment.content}</Label>
        {!!contentUri(comment.image_url) && <Image source={{uri:contentUri(comment.image_url)}} style={{width:'100%',height:150,borderRadius:12}} resizeMode="contain"/>}
        <Action colors={colors} label="Responder" onPress={()=>setReplying(comment)}/>
      </View>)}
    </>}
    {quote && <Compose mode="quote" target={quote} colors={colors} close={()=>setQuote(undefined)} saved={()=>void post.refresh(true)}/>}
  </Page>;
}
