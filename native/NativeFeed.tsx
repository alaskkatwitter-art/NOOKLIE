import {bevel,paper} from './native-themes';
import {createVideoPlayer,type VideoThumbnail} from 'expo-video';
import {Image as StillImage} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import { Alert, Timeline } from './NativeChrome';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert as SystemAlert, AppState, Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { type Account, type Colors, type Navigate, Action, Avatar, Field, Glyph, Label, NativeVideo, Page, Status, RailTabs, attach, dateOf, localUrl, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';
import type { PostImage } from './PostImageViewer';
import { NativeReport } from './NativeSafety';
import { normalizeMutedText } from './NativeAccount';

export type Post = {
  id:string; pinned?:boolean; body?:string; image_url?:string; story_id?:string; news_slug?:string; author?:Account;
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

export function Badge({account,size='small'}:{account?:Account;size?:'small'|'normal'}) {
  const enabled=(value:unknown)=>value===true || value===1 || value==='1' || value==='true';
  const official=enabled(account?.is_official);
  const verified=enabled(account?.display_verified ?? account?.verified ?? account?.is_verified);
  const group=account?.staff_group;
  if (!official && !verified && !group) return null;
  const diameter=size==='normal' ? 20 : 16;
  const iconSize=official ? diameter*.7 : size==='normal' ? 12 : 10;
  const staffColor=group==='support' ? '#7dd3fc' : group==='social' ? '#f0abfc' : '#ff78b933';
  return <View style={{flexDirection:'row',alignItems:'center',gap:4,flexShrink:0}}>
    {(official || verified) && <LinearGradient
      colors={official ? ['#8be8ff','#85b8ff'] : ['#ff78b9','#ff78b9']}
      start={{x:0,y:0}} end={{x:1,y:1}} accessible accessibilityRole="image"
      accessibilityLabel={official ? 'Conta oficial do Nooklie' : 'Conta verificada'}
      style={{width:diameter,height:diameter,borderRadius:diameter/2,alignItems:'center',justifyContent:'center'}}>
      <Image accessible={false} source={official ? require('./assets/account-official.png') : require('./assets/account-verified.png')}
        style={{width:iconSize,height:iconSize,tintColor:official ? '#10212a' : '#180d15'}}/>
    </LinearGradient>}
    <View accessible accessibilityRole="image"
      accessibilityLabel={group==='support' ? 'Equipe Nooklie · Suporte' : group==='social' ? 'Equipe Nooklie · Social' : 'Equipe Nooklie'}
      style={{width:16,height:16,borderRadius:8,alignItems:'center',justifyContent:'center',backgroundColor:staffColor}}>
      <Text allowFontScaling={false} style={{color:group==='support' ? '#082f49' : group==='social' ? '#4a044e' : '#ff78b9',fontSize:12,includeFontPadding:false,fontWeight:'900'}}>✦</Text>
    </View>
  </View>;
}

export function Mentions({body,navigate,colors}:{body:string;navigate:Navigate;colors:Colors}){
  return <>{body.split(/(@[a-zA-Z0-9_]+(?:[.-][a-zA-Z0-9_]+)*)/g).map((part,i,parts)=>i%2&&!/[a-zA-Z0-9._%+@-]$/.test(parts[i-1])?
    <Text key={i} accessibilityRole="link" style={{color:colors.accent,fontWeight:'700',textDecorationLine:"underline"}}
      onPress={e=>{e.stopPropagation();navigate('/perfil/'+encodeURIComponent(part.slice(1)))}}>{part}</Text>:part)}</>
}

export function PostCard({ preview=false, fontFamily, post, colors, navigate, openImage, changed, quote }: {
  preview?:boolean;fontFamily?:string;post:Post;colors:Colors;navigate:Navigate;openImage:(image:PostImage)=>void;changed:()=>void;quote?:(post:Post)=>void;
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
  const link=post.body?.match(/(?:^|\s)(https?:\/\/(?:www\.)?nooklie\.app\/(capitulo|historia|ler|capitulo-publicado)\/([a-z0-9_-]+))\s*$/i);
  const body=link?post.body?.slice(0,link.index).trimEnd():post.body;
  const pictures = post.media?.length ? post.media : post.image_url ? [{id:post.id,media_url:post.image_url,media_type:'image'}] : [];
  const photos = pictures.flatMap((item,index)=>{
    const url = item.media_type==='video' ? undefined : contentUri(item.media_url);
    return url ? [{id:post.id,url,number:index+1}] : [];
  });
  const profile = post.author?.username;
  const openPost = () => navigate(queryPath('/feed',{post:post.id}));
  const reposts = post.reposts_count ?? 0;
  const quotes = post.quotes_count ?? 0;
  const author = post.author;
  const share = () => { void Share.share({message:localUrl(queryPath('/feed',{post:post.id}))}).catch(()=>{}); };
  const liked = post.user_reactions?.includes(heart);
  function openAuthor() { if(profile) navigate('/perfil/'+encodeURIComponent(profile)); }
  function nooklar() {
    Alert.alert('Nooklar', `${reposts} sem comentário · ${quotes} com comentário`, [
      {text:'Cancelar',style:'cancel'},
      {text:post.viewer_reposted ? 'Desfazer nooklada' : 'Sem comentário',
        onPress:()=>void mutate('/api/nook-posts/reposts',post.viewer_reposted ? 'DELETE' : 'POST')},
      {text:'Com comentário',onPress:()=>quote ? quote(post) : setQuoting(true)},
    ]);
  }
  function options() {
    Alert.alert('Opções da publicação', undefined, [
      {text:'Cancelar',style:'cancel'},
      {text:'Compartilhar',onPress:share},
      {text:'Denunciar',onPress:()=>setReport(true)},
    ]);
  }

  return <View style={[feedStyles.post,{borderColor:colors.border},colors.retro&&{...paper,borderBottomWidth:2,margin:4}]}>
    {post.pinned && <View style={[styles.row,{paddingLeft:48}]}>
      <Ionicons name="pin-outline" size={14} color={colors.accent}/>
      <Text style={{color:colors.muted,fontSize:12,fontWeight:'700'}}>Fixado</Text>
    </View>}
    {post.repost && <View style={[styles.row,{paddingLeft:48}]}>
      <Ionicons name="repeat-outline" size={15} color={colors.accent}/>
      <Text style={{color:colors.muted,fontSize:12,fontWeight:'700',flexShrink:1}} numberOfLines={1}>{nameOf(post.repost.author)}</Text><Badge account={post.repost.author}/><Text style={{color:colors.muted,fontSize:12}}>nooklou</Text>
    </View>}
    <View style={feedStyles.postLayout}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Perfil de '+nameOf(author)} disabled={!profile} onPress={openAuthor}>
        <Avatar person={author} colors={colors} size={38}/>
      </Pressable>
      <View style={feedStyles.postContent}>
        <View style={feedStyles.byline}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Perfil de '+nameOf(author)} onPress={openAuthor}
            disabled={!profile} style={{flex:1,minWidth:0,gap:3}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:5}}>
              <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:15,flexShrink:1}}>{nameOf(author)}</Text>
              <Badge account={author}/>
              <Text style={{color:colors.muted,fontSize:11,marginLeft:'auto',flexShrink:0}}>{dateOf(post.created_at)}</Text>
            </View>
            {!!profile && <Text numberOfLines={1} style={{color:colors.muted,fontSize:12}}>@{profile}</Text>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Opções da publicação" onPress={options} style={feedStyles.more}>
            <Ionicons name="ellipsis-horizontal" size={19} color={colors.muted}/>
          </Pressable>
        </View>
        {!!body && <Pressable accessibilityRole={quote ? undefined : 'button'} accessibilityHint={quote ? undefined : 'Abre a publicação e suas respostas'}
          disabled={Boolean(quote)} onPress={openPost}>
          <Text selectable={Boolean(quote)} style={{fontFamily,color:colors.fg,fontSize:15,lineHeight:22}}><Mentions body={body} navigate={navigate} colors={colors}/></Text>
        </Pressable>}
        {!!pictures.length && <View style={feedStyles.mediaGrid}>
          {pictures.map((item,index)=>{
            const multiple=pictures.length>1;
            if (item.media_type==='video') return <View key={item.id} style={[feedStyles.media,{width:'100%',borderColor:colors.border}]}>
              {preview?<ProfileVideo colors={colors} id={item.id}/>:<FeedVideo colors={colors} id={item.id}/>}
            </View>;
            const uri=contentUri(item.media_url);
            return uri ? <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Abrir imagem '+(index+1)}
              onPress={()=>openImage({url:uri,id:post.id,number:index+1,photos})}
              style={[feedStyles.media,{width:multiple ? '49%' : '100%',aspectRatio:multiple ? 1.05 : 1.45,
                borderColor:colors.border,backgroundColor:colors.surface}]}>
              <StillImage source={uri} autoplay={!preview} cachePolicy="disk" allowDownscaling recyclingKey={uri} style={{width:'100%',height:'100%'}} contentFit="cover"/>
            </Pressable> : null;
          })}
        </View>}
        {post.quote && <Pressable accessibilityRole="button" accessibilityLabel="Abrir publicação citada"
          onPress={()=>navigate(queryPath('/feed',{post:post.quote!.id}))}
          style={[feedStyles.citation,{backgroundColor:colors.surface,borderColor:colors.border,borderLeftColor:colors.accent}]}>
          <View style={styles.row}>
            <Avatar colors={colors} person={post.quote.author} size={23}/>
            <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',flexShrink:1}}>{nameOf(post.quote.author)}</Text><Badge account={post.quote.author}/>
            <Ionicons name="arrow-up-outline" size={15} color={colors.accent}/>
          </View>
          {!!post.quote.body && <Text numberOfLines={3} style={{color:colors.muted,fontSize:14,lineHeight:20}}><Mentions body={post.quote.body} navigate={navigate} colors={colors}/></Text>}
        </Pressable>}
        {!!(link||post.story_id) && <Action label={link&&link[2].toLowerCase()!=='historia'?'Ler capítulo':'Ler história'} icon="book-outline" colors={colors}
          style={{backgroundColor:colors.surface,paddingHorizontal:14,borderWidth:0.7,borderRadius:15}}
          onPress={()=>navigate(link?'/'+link[2].toLowerCase()+'/'+link[3]:'/historia/'+post.story_id)}/>}
        {!!post.news_slug && <Action label="Ler matéria" icon="newspaper-outline" colors={colors} onPress={()=>navigate('/noticias/'+post.news_slug)}/>}
        <View style={feedStyles.actions}>
          <PostControl colors={colors} label="Comentários" icon="chatbubble-outline" count={post.comments_count} onPress={openPost}/>
          <PostControl colors={colors} label={`Nooklar · ${reposts} sem comentário e ${quotes} com comentário`}
            icon="repeat-outline" count={reposts+quotes} active={post.viewer_reposted} disabled={busy} onPress={nooklar}/>
          <PostControl colors={colors} label={liked ? 'Descurtir' : 'Curtir'} icon={liked ? 'cloud' : 'cloud-outline'}
            count={post.reaction_counts && Object.values(post.reaction_counts).reduce((total,count)=>total+count,0)} active={liked} disabled={busy} onPress={()=>void mutate('/api/nook-posts/reactions')}/>
          <PostControl colors={colors} label={post.saved ? 'Remover dos salvos' : 'Salvar'} icon={post.saved ? 'bookmark' : 'bookmark-outline'}
            active={post.saved} disabled={busy} onPress={()=>void mutate('/api/nook-posts/save')}/>
        </View>
        {!!error && <Status colors={colors} error={error}/>}
      </View>
    </View>
    {quoting && <Compose colors={colors} mode="quote" target={post} close={()=>setQuoting(false)} saved={changed}/>}
    {report && <NativeReport colors={colors} type="post" id={post.id} close={()=>setReport(false)}/>}
  </View>;
}

function PostControl({colors,label,icon,count,active,disabled,onPress}:{
  colors:Colors;label:string;icon:React.ComponentProps<typeof Ionicons>['name'];count?:number;active?:boolean;disabled?:boolean;onPress:()=>void;
}) {
  const tint=active ? colors.accent : colors.muted;
  return <Pressable accessibilityRole="button" accessibilityLabel={count !== undefined && !label.includes(' · ') ? `${label}, ${count}` : label}
    accessibilityState={{selected:active,disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[feedStyles.control,{opacity:disabled ? .55 : pressed ? .7 : 1}]}>
    <Ionicons name={icon} color={tint} size={18}/>
    {count !== undefined && <Text numberOfLines={1} style={{color:tint,fontSize:11,flexShrink:1}}>{compactCount.format(count)}</Text>}
  </Pressable>;
}

const compactCount=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1});
const feedStyles=StyleSheet.create({
  post:{paddingHorizontal:14,paddingTop:12,paddingBottom:3,gap:6,borderBottomWidth:StyleSheet.hairlineWidth},
  postLayout:{flexDirection:'row',alignItems:'flex-start',gap:10},
  postContent:{flex:1,minWidth:0,gap:7},
  byline:{flexDirection:'row',alignItems:'flex-start',gap:4},
  more:{width:44,minHeight:44,marginTop:-5,marginRight:-7,alignItems:'center',justifyContent:'center'},
  citation:{borderWidth:StyleSheet.hairlineWidth,borderLeftWidth:3,borderRadius:10,padding:10,gap:7},
  mediaGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4},
  media:{borderWidth:StyleSheet.hairlineWidth,borderRadius:12,overflow:'hidden'},
  actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  control:{minWidth:44,minHeight:44,flexShrink:1,flexDirection:'row',alignItems:'center',gap:4},
});

function Compose({ colors, mode, target, close, saved, account }: {account?:Account;colors:Colors;mode:Mode;target?:Post;close:()=>void;saved:()=>void}) {
  const [body,setBody] = useState('');
  const [files,setFiles] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [storyLink,setStoryLink] = useState('');
  const [poll,setPoll] = useState('');
  const [answers,setAnswers] = useState(['','']);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const lock = useRef(false);
  const story = mode==='story';
  const limit = story ? 180 : 5000;
  const [picking,setPicking] = useState(false);
  const disabled = busy || picking;
  const incomplete = story && files.length>0 && !!poll.trim() && answers.some(a=>!a.trim());
  function exit() {
    if (disabled) return;
    if (!body && !files.length && !poll && !storyLink && !answers.some(Boolean)) return close();
    SystemAlert.alert('Descartar publicação?', 'O que você preparou será perdido.', [
      {text:'Continuar editando',style:'cancel'}, {text:'Descartar',style:'destructive',onPress:close}
    ]);
  }
  function move(index:number, delta:number) {
    setFiles(old=>{
      const next=[...old];
      next.splice(index+delta,0,...next.splice(index,1));
      return next;
    });
  }
  async function choose() {
    if (disabled || files.length>=4) return;
    setPicking(true);setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images','videos'],
        allowsMultipleSelection: !story, selectionLimit: story ? 1 : 4-files.length, quality:1,
      });
      if (result.canceled) return;
      if (!story && result.assets.length+files.length>4) return setError('Escolha até quatro anexos por post.');
      setFiles(old=>story ? result.assets : [...old,...result.assets]);
    } catch (failure) { setError(messageOf(failure)); }
    finally { setPicking(false); }
  }
  async function publish() {
    if (lock.current || picking || incomplete || (!body.trim() && !files.length)) return;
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
  return <Modal visible animationType="slide" onRequestClose={exit}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <View style={[styles.row,{padding:10,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.border}]}>
        <Glyph colors={colors} label="Fechar" icon="close" disabled={disabled} onPress={exit}/>
        <View style={{flex:1}}><Text accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:19,color:colors.fg}}>
          {story ? 'Novo story' : target ? 'Citar post' : 'Criar post'}
        </Text></View>
        <Action colors={colors} label={busy?'Publicando…':'Publicar'} primary onPress={()=>void publish()}
          disabled={disabled || (!body.trim() && !files.length) || incomplete}/>
      </View>
      <Page colors={colors}>
        {account && <View style={styles.row}>
          <Avatar colors={colors} person={account}/>
          <View style={{flex:1}}>
            <View style={styles.row}><Label colors={colors}>{nameOf(account)}</Label><Badge account={account}/></View>
            <Text style={{color:colors.muted,fontSize:13}}>{story?'Seu story':'Feed'}</Text>
          </View>
        </View>}
        <Field colors={colors} multiline autoFocus accessibilityLabel="Texto da publicação"
          placeholder={story ? 'Seu pensamento…' : target ? 'Acrescente seu comentário…' : 'O que está acontecendo?'}
          style={{paddingHorizontal:2,minHeight:136,maxHeight:280,fontSize:18,lineHeight:26,borderWidth:0,backgroundColor:colors.bg}}
          value={body} onChangeText={setBody} maxLength={limit} editable={!busy}/>
        {target && <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border,padding:14}]}>
          <Label colors={colors}>{nameOf(target.author)}</Label>
          <Text numberOfLines={4} style={{color:colors.muted,lineHeight:21}}>{target.body || 'Publicação com mídia'}</Text>
        </View>}
        <View style={[styles.wrap,{justifyContent:'space-between',alignItems:'center',borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.border}]}>
          {!target && <Action colors={colors} icon="images-outline" label={story?(files.length?'Trocar mídia':'Foto ou vídeo'):'Mídia ('+files.length+'/4)'}
            onPress={()=>void choose()} disabled={disabled || files.length>=4}/>}
          <Text style={{color:body.length===limit?colors.accent:colors.muted,fontVariant:['tabular-nums']}}>{body.length} / {limit}</Text>
        </View>
        {!!files.length && <ScrollView horizontal keyboardShouldPersistTaps="handled" style={{flexGrow:0}} contentContainerStyle={{gap:10}}>
          {files.map((file,index)=><View key={file.uri+index} style={{width:168,borderRadius:18,overflow:'hidden',backgroundColor:colors.surface}}>
            {file.type==='video' ? <View style={{height:140,alignItems:'center',justifyContent:'center',padding:8}}>
              <Ionicons name="videocam-outline" size={34} color={colors.accent}/>
              <Text numberOfLines={1} style={{color:colors.fg}}>{file.fileName || 'Vídeo'}</Text>
            </View> : <Image source={{uri:file.uri}} style={{width:168,height:140}}/>}
            <View style={{flexDirection:'row',justifyContent:'space-evenly',alignItems:'center'}}>
              <Text style={{color:colors.muted}}>{index+1}</Text>
              {files.length>1 && <>
                <Glyph colors={colors} icon="chevron-back" label={'Mover anexo '+(index+1)+' para antes'} disabled={disabled||!index} onPress={()=>move(index,-1)}/>
                <Glyph colors={colors} icon="chevron-forward" label={'Mover anexo '+(index+1)+' para depois'} disabled={disabled||index===files.length-1} onPress={()=>move(index,1)}/>
              </>}
              <Glyph colors={colors} icon="trash-outline" label={'Remover anexo '+(index+1)} disabled={disabled}
                onPress={()=>{setFiles(old=>old.filter((_,i)=>i!==index));if(story){setPoll('');setAnswers(['','']);setStoryLink('')}}}/>
            </View>
          </View>)}
        </ScrollView>}
        {story && !!files.length && <>
          <Field colors={colors} placeholder="Link (opcional)" autoCapitalize="none" value={storyLink} onChangeText={setStoryLink}/>
          <Field colors={colors} placeholder="Pergunta da enquete (opcional)" value={poll} onChangeText={setPoll}/>
          {!!poll.trim() && answers.map((answer,index)=><Field key={index} colors={colors} placeholder={'Opção '+(index+1)} value={answer}
            onChangeText={text=>setAnswers(old=>old.map((value,i)=>i===index ? text : value))}/>)}
        </>}
        <Status colors={colors} error={error}/>
        {incomplete && <Label colors={colors} muted>Preencha as duas opções da enquete.</Label>}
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
      <View style={styles.row}><Glyph colors={colors} label="Fechar story" icon="close" onPress={close}/><Avatar person={item.user} colors={colors}/><Label colors={colors}>{nameOf(item.user)}</Label><Badge account={item.user}/></View>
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
  const [showSearch,setShowSearch] = useState(Boolean(search));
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
  const clubInfo = useResource<{club:{id:string;name:string;description?:string;cover_url?:string;members:number}}>(
    club ? queryPath('/api/writing-clubs',{id:club}) : null);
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
    void feed.refresh();void stories.refresh(true);void pins.refresh(true);void clubInfo.refresh(true);
  }
  const requested=useRef(false);
  async function more() {
    if (!next || paging || requested.current || feed.busy) return;
    requested.current=true;
    setPaging(true);setPagingError('');
    try {
      const result = await api<Posts>(queryPath('/api/feed',{scope,club,before:next}));
      if (active.current===endpoint) {setOlder(old=>[...old,...result.posts]);setCursor(result.next_cursor || '');}
    } catch (error) {if (active.current===endpoint) setPagingError(messageOf(error));}
    finally {requested.current=false;setPaging(false);}
  }
  function choose(tabName:string) {
    if (tabName==='Clubes') navigate('/clubes');else if (club) navigate(queryPath('/feed',{scope:tabName==='Seguindo' ? 'following' : undefined}));
    else setTab(tabName);
  }
  const users = [...new Map((stories.value?.stories ?? []).filter(s=>!s.expires_at || new Date(s.expires_at).getTime()>Date.now()).map(s=>[s.user_id,s])).values()];
  const selectMode = (value:Mode)=>{setPlus(false);setMode(value);};
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    {colors.retro && <LinearGradient pointerEvents="none" colors={['#464895','#a497d9','#f9c5e2']} style={StyleSheet.absoluteFill}>
      {[12,39,72].map((top,i)=><View key={top} style={{position:'absolute',top:(top+'%') as `${number}%`,left:i===1?'72%':'10%'}}>
        <Ionicons name="cloud" color="#ffffff55" size={62}/>
      </View>)}
    </LinearGradient>}
    <Timeline style={colors.retro?{marginHorizontal:8,backgroundColor:colors.surface}:undefined} onEndReachedThreshold={0.35} onEndReached={()=>{if(!pagingError&&!term&&filtered.length)void more()}} data={filtered} keyExtractor={item=>item.repost?.id || item.id} refreshing={feed.busy && !!feed.value} onRefresh={refresh}
      keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:86}}
      ListHeaderComponent={<View style={colors.retro?{...bevel(),backgroundColor:colors.surface,margin:4}:undefined}>
        <View style={[styles.row,{justifyContent:'space-between',paddingHorizontal:14}]}>
          <Text style={{color:colors.fg,fontSize:21,fontWeight:'800'}}>{club ? clubInfo.value?.club.name || pins.value?.clubs.find(item=>item.id===club)?.name || 'Feed do clube' : 'Feed'}</Text>
          <View style={[styles.row,{gap:1}]}>
            <Glyph colors={colors} label={showSearch ? 'Fechar busca' : 'Buscar no feed'} icon={showSearch ? 'close' : 'search-outline'}
              onPress={()=>{if(showSearch) setQuery('');setShowSearch(!showSearch);}}/>
            {!club && <Glyph colors={colors} label="Calendário" icon="calendar-outline" onPress={()=>navigate('/calendario')}/>}
            {!club && <Glyph colors={colors} label="NookView" icon="star-outline" onPress={()=>navigate('/nookview')}/>}
          </View>
        </View>
        {!!clubInfo.value?.club && <View style={{gap:8,padding:14}}>
          {!!contentUri(clubInfo.value.club.cover_url) && <Image source={{uri:contentUri(clubInfo.value.club.cover_url)}} style={{width:'100%',aspectRatio:3,borderRadius:14}}/>}
          <Label colors={colors} muted>{[clubInfo.value.club.description,clubInfo.value.club.members+' participantes'].filter(Boolean).join(' · ')}</Label>
        </View>}
        {showSearch && <View style={{paddingHorizontal:14,paddingBottom:6}}><Field colors={colors} placeholder="Buscar nas publicações carregadas"
          accessibilityLabel="Buscar nas publicações carregadas" autoFocus value={query} onChangeText={setQuery} returnKeyType="search"/></View>}
        <RailTabs colors={colors} items={['Feed','Seguindo','Clubes']} value={club ? 'Clubes' : tab} change={choose}/>
        {!club && !!users.length && <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{flexGrow:0,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}
          contentContainerStyle={{gap:10,paddingVertical:9,paddingHorizontal:14}}>
          {users.map(item=><Pressable key={item.id} onPress={()=>setSelected(item)} accessibilityRole="button" accessibilityLabel={'Story de '+nameOf(item.user)}
            style={{alignItems:'center',width:54,gap:3}}>
            <View style={{borderWidth:1,borderColor:colors.accent,padding:2,borderRadius:25}}><Avatar colors={colors} person={item.user} size={36}/></View>
            <View style={{flexDirection:"row",alignItems:"center",gap:2}}><Text numberOfLines={1} style={{flexShrink:1,color:colors.muted,maxWidth:'100%',fontSize:10}}>{nameOf(item.user)}</Text><Badge account={item.user}/></View>
          </Pressable>)}
        </ScrollView>}
        {!!pins.value?.clubs.length && <ScrollView horizontal contentContainerStyle={{gap:8}} showsHorizontalScrollIndicator={false}>
          {pins.value.clubs.map(item=><Action key={item.id} colors={colors} label={item.name} icon="pin-outline" primary={club===item.id}
            onPress={()=>navigate(queryPath('/feed',{clube:item.id}))}/>)}
        </ScrollView>}
      </View>}
      ListEmptyComponent={<Status colors={colors} busy={feed.busy} error={feed.error} retry={refresh} empty="Nenhuma publicação por aqui."/>}
      ListFooterComponent={<View style={{gap:8}}>
        {!!pagingError && <Status colors={colors} error={pagingError}/>}
        {paging?<Status colors={colors} busy/>:next?<Action colors={colors} icon="chevron-down" style={{alignSelf:'center',paddingHorizontal:18,backgroundColor:colors.surface}} label={pagingError?'Tentar novamente':'Ver mais publicações'} onPress={()=>void more()}/>:null}
      </View>}
      renderItem={({item})=><PostCard post={item} colors={colors} navigate={navigate} openImage={openImage} changed={()=>void feed.refresh(true)}/>}/>
    {!club && <>
      {plus && <View style={[styles.card,{padding:12,borderRadius:18,position:'absolute',bottom:82,right:16,backgroundColor:colors.bg,borderColor:colors.border,elevation:9}]}>
        <Action colors={colors} label="Criar post" icon="create-outline" onPress={()=>selectMode('post')}/>
        <Action colors={colors} label="Publicar story" icon="camera-outline" onPress={()=>selectMode('story')}/>
      </View>}
      <Pressable accessibilityRole="button" accessibilityLabel="Criar conteúdo" accessibilityState={{expanded:plus}} onPress={()=>setPlus(value=>!value)}
        style={[styles.fab,{backgroundColor:colors.accent,borderRadius:20}]}>
        <Ionicons name={plus ? 'close' : 'add'} size={29} color={colors.onAccent}/>
      </Pressable>
    </>}
    {mode && <Compose account={account} colors={colors} mode={mode} close={()=>setMode(undefined)} saved={refresh}/>}
    {selected && <StoryPopup item={selected} colors={colors} current={account.id} close={()=>setSelected(undefined)} update={setSelected}/>}
  </View>;
}

export function NativePost({ id, colors, navigate, openImage }: {id:string;colors:Colors;navigate:Navigate;openImage:(photo:PostImage)=>void}) {
  const post = useResource<{post:Post}>(queryPath('/api/nook-posts/detail',{id}));
  const input=useRef<TextInput>(null);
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
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <Timeline data={replies.value?.comments??[]} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<>
        <Status colors={colors} busy={post.busy} error={post.error} retry={()=>void post.refresh()}/>
        {post.value?.post&&<PostCard post={post.value.post} colors={colors} navigate={navigate} openImage={openImage} changed={()=>void post.refresh(true)} quote={setQuote}/>}
        <Text accessibilityRole="header" style={{paddingHorizontal:16,paddingVertical:12,fontFamily:'nkoutfit',fontSize:19,color:colors.fg}}>Comentários</Text>
        <Status colors={colors} busy={replies.busy} error={replies.error} retry={()=>void replies.refresh()} empty={!replies.value?.comments.length?'Seja a primeira pessoa a responder.':undefined}/>
      </>}
      renderItem={({item:comment})=><View style={{flexDirection:'row',gap:10,paddingTop:12,paddingRight:16,paddingLeft:comment.parent_id?40:16,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}>
        <Pressable disabled={!comment.author?.username} accessibilityLabel={'Perfil de '+nameOf(comment.author)}
          onPress={()=>navigate('/perfil/'+encodeURIComponent(comment.author!.username!))}>
          <Avatar colors={colors} person={comment.author} size={comment.parent_id?30:38}/>
        </Pressable>
        <View style={{flex:1,gap:4}}>
          <View style={styles.row}>
            <Text numberOfLines={1} style={{flexShrink:1,color:colors.fg,fontWeight:'800',fontSize:15}}>{nameOf(comment.author)}</Text><Badge account={comment.author}/>
            <Text style={{fontSize:11,color:colors.muted}}>{dateOf(comment.created_at)}</Text>
          </View>
          {!!comment.author?.username&&<Text numberOfLines={1} style={{color:colors.muted,fontSize:12}}>@{comment.author.username}</Text>}
          {!!comment.content&&<Text selectable style={{fontSize:15,lineHeight:22,color:colors.fg}}><Mentions body={comment.content} navigate={navigate} colors={colors}/></Text>}
          {!!contentUri(comment.image_url)&&<Image source={{uri:contentUri(comment.image_url)}} style={{width:'100%',height:150,borderRadius:12}} resizeMode="contain"/>}
          <Pressable accessibilityRole="button" accessibilityLabel={'Responder a '+nameOf(comment.author)} style={[styles.row,{minHeight:44,alignSelf:'flex-start'}]}
            onPress={()=>{setReplying(comment);input.current?.focus()}}>
            <Ionicons name="chatbubble-outline" color={colors.muted} size={16}/>
            <Text style={{color:colors.muted,fontWeight:'600',fontSize:13}}>Responder</Text>
          </Pressable>
        </View>
      </View>}/>
    {post.value?.post&&<View style={{paddingHorizontal:14,paddingVertical:8,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}>
      {!!error&&<Text accessibilityRole="alert" style={{color:colors.error}}>{error}</Text>}
      {replying&&<View style={styles.row}><Text numberOfLines={1} style={{flex:1,color:colors.accent}}>Respondendo a {nameOf(replying.author)}</Text>
        <Glyph colors={colors} label="Cancelar resposta" icon="close" onPress={()=>setReplying(undefined)}/></View>}
      <View style={styles.row}><TextInput ref={input} accessibilityLabel="Escrever resposta" placeholder="Escrever resposta" placeholderTextColor={colors.muted}
        multiline editable={!busy} value={text} onChangeText={setText} maxLength={5000} style={{flex:1,minHeight:44,maxHeight:112,borderRadius:22,paddingHorizontal:16,backgroundColor:colors.surface,color:colors.fg,fontSize:15}}/>
        <Glyph colors={colors} label="Enviar resposta" icon="send" disabled={busy || !text.trim()} onPress={()=>void reply()}/></View>
    </View>}
    {quote && <Compose mode="quote" target={quote} colors={colors} close={()=>setQuote(undefined)} saved={()=>void post.refresh(true)}/>}
  </View>;
}


// Keep one decoder running at a time so multiple posts cannot stall the profile.
let posterQueue=Promise.resolve();
const thumbnailCache=new Map<string,VideoThumbnail>();

function ProfileVideo({colors,id}:{colors:Colors;id:string}){
  const source=localUrl('/api/nook-posts/video/'+encodeURIComponent(id));
  const [poster,setPoster]=useState(()=>thumbnailCache.get(source));
  const [playing,setPlaying]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if (!playing) return;
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')setPlaying(false)});
    return ()=>sub.remove();
  },[playing]);
  useEffect(()=>{
    if (playing || poster) return;
    let active=true;
    const budget=setTimeout(()=>{active=false;setFailed(true)},8500);
    posterQueue=posterQueue.then(async()=>{
      if (!active) return;
      const cached=thumbnailCache.get(source);
      if (cached) {setPoster(cached);return;}
      const player=createVideoPlayer(source);
      let timeout:ReturnType<typeof setTimeout>|undefined;
      try {
        const [frame]=await Promise.race([
          player.generateThumbnailsAsync([0],{maxWidth:480,maxHeight:320}),
          new Promise<VideoThumbnail[]>(resolve=>{timeout=setTimeout(()=>resolve([]),3500)}),
        ]);
        if (frame) {
          if (thumbnailCache.size>=12) {
            const oldest=thumbnailCache.keys().next().value;
            if (oldest) thumbnailCache.delete(oldest);
          }
          thumbnailCache.set(source,frame);
          if (active) setPoster(frame);
        } else if (active) setFailed(true);
      } finally {
        clearTimeout(timeout);
        player.release();
      }
    }).catch(()=>{if(active)setFailed(true)}).finally(()=>clearTimeout(budget));
    return ()=>{active=false;clearTimeout(budget)};
  },[source,playing,poster]);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Reproduzir vídeo da publicação" onPress={()=>setPlaying(true)}
      style={{height:210,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'}}>
      {poster && <StillImage source={poster} style={StyleSheet.absoluteFill} contentFit="contain"/>}
      <View style={{backgroundColor:'#000b',padding:13,borderRadius:28}}><Ionicons name="play" size={26} color="#fff"/></View>
      {!poster && !failed && <Text style={{color:colors.muted,marginTop:8}}>Carregando prévia…</Text>}
    </Pressable>
    {playing && <Modal visible onRequestClose={()=>setPlaying(false)} animationType="fade" supportedOrientations={['portrait','landscape']}>
      <SafeAreaView style={{flex:1,justifyContent:'center',backgroundColor:colors.bg,padding:14}}>
        <Glyph colors={colors} label="Fechar vídeo" icon="close" onPress={()=>setPlaying(false)}/>
        <NativeVideo source={source} autoPlay/>
      </SafeAreaView>
    </Modal>}
  </>;
}

function FeedVideo({colors:c,id}:{colors:Colors;id:string}){
  const [playing,start]=useState(false);
  if(playing)return <NativeVideo autoPlay source={localUrl('/api/nook-posts/video/'+encodeURIComponent(id))}/>;
  return <Pressable accessibilityRole="button" accessibilityLabel="Reproduzir vídeo" onPress={()=>start(true)}
    style={({pressed})=>({flexDirection:'row',alignItems:'center',backgroundColor:c.surface,padding:14,gap:12,opacity:pressed?.7:1})}>
    <Ionicons name="play-circle" size={42} color={c.accent}/>
    <Text style={{fontFamily:'nkoutfit',fontSize:16,color:c.fg,flex:1}}>Reproduzir vídeo</Text>
    <Ionicons name="videocam-outline" size={21} color={c.muted}/>
  </Pressable>
}
