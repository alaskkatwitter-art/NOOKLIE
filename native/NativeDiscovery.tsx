import {Design,ExeBar,Stickers} from './ProfileStudio';
import {nativePalette, profileFontFamily } from './native-themes';
import { Alert, Timeline, Vertical } from './NativeChrome';
import React, { useRef, useState } from 'react';
import { AppState, useWindowDimensions, PanResponder, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Account, Colors, Navigate, Action, Avatar, Field, Glyph, Label, Page, RailTabs, Status, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';
import { NativeReport } from './NativeSafety';
import { MotionIn } from './NativeMotion';
import { Badge, PostCard, type Post } from './NativeFeed';
import { LinearGradient } from 'expo-linear-gradient';
import { profileThemeVariables, type ProfileTheme } from '../lib/profile/themes';
import { CoverFade, NativeProfileEditor, ProfileMedia, type EditableProfile } from './NativeProfileEditor';
import type { PostImage } from './PostImageViewer';

export type Book = { id:string;title:string;description?:string;cover_url?:string;cover_orientation?:string;rating?:string;genre?:string;author?:Account;is_saved?:boolean };
type Explore = { stories:Book[];users?:Account[];has_more?:boolean;tag?:{name:string} };
type Person = EditableProfile & { id:string; mood?:string; is_self?:boolean; is_private?:boolean; pinned_story_id?:string; staff_badges?:{title:string;description:string}[]; official_team_profile?:boolean };

export function Cover({ book, colors, height = 150 }: {book:Book;colors:Colors;height?:number}) {
  const uri=contentUri(book.cover_url);
  return uri ? <Image source={{uri}} style={{width:'100%',height,borderRadius:13,backgroundColor:colors.bg}} resizeMode="contain"/> :
    <View style={{height,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:colors.bg}}>
      <Ionicons name="book-outline" size={30} color={colors.accent}/>
    </View>;
}

export function NativeExplore({ colors, navigate, fandom, tag, initialSearch='' }: {initialSearch?:string;colors:Colors;navigate:Navigate;fandom?:string;tag?:string}) {
  const {width:screenWidth}=useWindowDimensions();
  const columns=Math.max(2,Math.min(5,Math.floor((screenWidth-16)/166)));
  const [input,setInput] = useState(initialSearch);
  const [term,setTerm] = useState(initialSearch);
  const [page,setPage] = useState(1);
  const [index,setIndex] = useState(0);
  const result=useResource<Explore>(tag ? '/api/tags/'+encodeURIComponent(tag) : queryPath('/api/explore',{q:term,fandom,page:String(page)}));
  const books=result.value?.stories ?? [];
  const featured = !term && !fandom && !tag && page===1 ? books.slice(0,7) : [];
  const active = featured[index % Math.max(1,featured.length)];
  const link = (book:Book)=>navigate('/historia/'+book.id);
  function search() {setTerm(input.trim());setPage(1);setIndex(0);}
  return <Timeline style={{flex:1,backgroundColor:colors.bg}} key={columns} data={books} numColumns={columns} keyExtractor={book=>book.id}
    contentContainerStyle={{padding:16,paddingBottom:32,gap:18}} columnWrapperStyle={{gap:12}}
    refreshing={result.busy && !!result.value} onRefresh={()=>void result.refresh()} keyboardShouldPersistTaps="handled"
    ListHeaderComponent={<View style={{gap:12}}>
      <MotionIn y={8} style={{gap:10,paddingBottom:10,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}>
        <Label colors={colors} title>{fandom || result.value?.tag?.name || tag || 'Explorar'}</Label>
        {!tag && <View style={[styles.row,{gap:3}]}>
          <Field colors={colors} placeholder="Histórias ou autores" accessibilityLabel="Buscar histórias ou autores"
            value={input} onChangeText={setInput} onSubmitEditing={search} returnKeyType="search" maxLength={120} style={{flex:1}}/>
          <Glyph colors={colors} label="Buscar" icon="search" onPress={search}/>
        </View>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row,{gap:15}]}>
          {([
            ['Fandoms','planet-outline','/fandoms'],
            ['Favoritos','heart-outline','/preferencias'],
            ['Jornal Nooklie','newspaper-outline','/noticias'],
          ] as const).map(([label,icon,path])=><Pressable key={path} accessibilityRole="button" onPress={()=>navigate(path)}
            style={[styles.row,{minHeight:44,gap:5}]}>
            <Ionicons name={icon} size={16} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:'700'}}>{label}</Text>
          </Pressable>)}
        </ScrollView>
      </MotionIn>
      {!!term && !!result.value?.users?.length && <>
        <Label colors={colors}>Pessoas</Label>
        <ScrollView horizontal contentContainerStyle={{gap:6}} showsHorizontalScrollIndicator={false}>
          {result.value.users.map(user=><Pressable key={user.id ?? user.username} onPress={()=>navigate('/perfil/'+encodeURIComponent(user.username ?? ''))}
            style={[styles.card,{borderColor:colors.border,alignItems:'center'}]}>
            <Avatar person={user} colors={colors}/><Label colors={colors}>{nameOf(user)}</Label>
          </Pressable>)}
        </ScrollView>
      </>}
      {active && <View style={{gap:10}}>
        <View style={[styles.row,{justifyContent:'space-between'}]}>
          <Text accessibilityRole="header" style={{color:colors.fg,fontWeight:'800',fontSize:21}}>Em destaque</Text>
          <View style={[styles.row,{gap:0}]}>
            <Glyph colors={colors} label="História anterior" icon="chevron-back" disabled={featured.length<2}
              onPress={()=>setIndex(value=>(value+featured.length-1)%featured.length)}/>
            <Glyph colors={colors} label="Próxima história" icon="chevron-forward" disabled={featured.length<2}
              onPress={()=>setIndex(value=>(value+1)%featured.length)}/>
          </View>
        </View>
        <MotionIn key={active.id} x={10} y={0} style={{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,
          borderRadius:13,padding:10}}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Ler ${active.title}`} onPress={()=>link(active)}
            style={{flexDirection:'row',alignItems:'center',gap:13}}>
            <View style={{width:'36%',maxWidth:160}}><Cover book={active} colors={colors} height={178}/></View>
            <View style={{flex:1,gap:7}}>
              <Text numberOfLines={1} style={{color:colors.accent,fontWeight:'800',fontSize:12}}>{[active.genre,active.rating].filter(Boolean).join(' · ')}</Text>
              <Text numberOfLines={3} style={{color:colors.fg,fontWeight:'800',fontSize:23,lineHeight:27}}>{active.title}</Text>
              {active.author && <Text numberOfLines={1} style={{color:colors.muted}}>por {nameOf(active.author)}</Text>}
              {!!active.description && <Text numberOfLines={3} style={{color:colors.fg,lineHeight:18}}>{active.description}</Text>}
              <Text style={{color:colors.accent,fontWeight:'800'}}>Ver história</Text>
            </View>
          </Pressable>
        </MotionIn>
      </View>}
      {!!books.length && <Text accessibilityRole="header" style={{color:colors.fg,fontSize:22,fontFamily:'nkoutfit'}}>{term ? 'Resultados' : 'Histórias'}</Text>}
    </View>}
    ListEmptyComponent={<Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()} empty="Nenhuma obra encontrada."/>}
    ListFooterComponent={page>1 || result.value?.has_more ? <View style={styles.row}>
      <Action colors={colors} label="Anterior" disabled={page===1} onPress={()=>setPage(value=>value-1)}/>
      <Text style={{color:colors.muted}}>Página {page}</Text>
      <Action colors={colors} label="Próxima" disabled={!result.value?.has_more} onPress={()=>setPage(value=>value+1)}/>
    </View> : null}
    renderItem={({item})=><Pressable accessibilityRole="button" style={({pressed})=>({width:(screenWidth-32-12*(columns-1))/columns,gap:5,opacity:pressed?.72:1})}
      onPress={()=>link(item)}>
      <View style={{aspectRatio:2/3,width:'100%',borderRadius:14,overflow:'hidden',backgroundColor:colors.surface,marginBottom:4}}>
        {contentUri(item.cover_url) ? <Image source={{uri:contentUri(item.cover_url)}} style={StyleSheet.absoluteFill}
          resizeMode={item.cover_orientation==='landscape'?'contain':'cover'}/> :
          <Ionicons style={{margin:'auto'}} name="book-outline" size={32} color={colors.accent}/>}
        {!!item.rating && <Text style={{position:'absolute',right:8,top:8,paddingHorizontal:7,paddingVertical:3,borderRadius:8,backgroundColor:'#100b14dc',color:'white',fontWeight:'700',fontSize:11}}>{item.rating}{/^\d+$/.test(item.rating)?'+':''}</Text>}
      </View>
      <Text numberOfLines={2} style={{color:colors.fg,fontFamily:'nkoutfit',fontSize:16,lineHeight:20}}>{item.title}</Text>
      {item.author && <Text numberOfLines={1} style={{color:colors.muted,fontSize:13}}>{nameOf(item.author)}</Text>}
    </Pressable>}/>;
}

type ProfileResponse = {
  user?:Person; stories?:Book[]; posts?:Post[];
  wall_messages?:{id:string;body:string;created_at:string;author:Account;pinned?:boolean}[];
  reading_lists?:{id:string;name:string;description?:string;items?:{story?:Book;story_id:string}[]}[];
  fic_clubs?:{id:string;name:string;story?:Book}[];
  theme?:ProfileTheme | null;
  restricted?:boolean;is_self?:boolean;can_write_wall?:boolean;
};
export function NativeProfile({ colors:baseColors, navigate, username, self, openImage, startEditing, back }: {
  colors:Colors;navigate:Navigate;username:string;self:Account;openImage:(image:PostImage)=>void;startEditing?:boolean;back:()=>void;
}) {
  const page=useResource<ProfileResponse>('/api/public-profile/'+encodeURIComponent(username.replace(/^@/,'')));
  const own=Boolean(page.value?.is_self || username.toLowerCase()===self.username?.toLowerCase());
  const user=page.value?.user ?? (own && self.id ? {...self,id:self.id} as Person : undefined);
  const design=useResource<Design>('/nookbusiness/studio?name='+encodeURIComponent(username.replace(/^@/,''))).value;
  const theme=design?.retro?undefined:page.value?.theme;
  const fontFamily=design?.retro?"monospace":profileFontFamily[theme?.font ?? 'dm'] ?? profileFontFamily.dm;
  const validTheme=theme && [theme.background,theme.surface,theme.text,theme.accent,theme.border,theme.gradient].every(value=>/^#[0-9a-f]{6}$/i.test(value));
  const colors=design?.retro?{...nativePalette('nooklie-exe'),fg:design.fontColor||'#17172c'}:validTheme ? {...baseColors,retro:false,bg:theme.background,surface:theme.surface,fg:theme.text,border:theme.border,
    accent:theme.accent,muted:theme.text+'CC',onAccent:profileThemeVariables(theme)['--profile-theme-accent-text']} : baseColors;
  const [working,setWorking]=useState(false);
  const [error,setError]=useState('');
  const [tab,setTab]=useState('Mural');
  const [wallTab,setWallTab]=useState('Publicações')
  const {width}=useWindowDimensions()
  const immersive=user?.header_layout==='immersive'
  const avatarSize=width>=720?116:immersive?94:78
  const profileTabs=['Obras','Mural','Listas','Republicados','Sobre']
  const swipe=React.useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.x0>32&&Math.abs(g.dx)>22&&Math.abs(g.dx)>2*Math.abs(g.dy),
    onPanResponderRelease:(_,g)=>{if(Math.abs(g.dx)>50){setTab(old=>profileTabs[profileTabs.indexOf(old)+(g.dx<0?1:-1)]||old);setLimit(6)}}
  }),[])

  const [limit,setLimit]=useState(6);
  const [wall,setWall]=useState('');
  const [listId,setListId]=useState<string>();
  const [playing,setPlaying]=useState<'avatar'|'cover'|null>(null);
  const animatedCover=contentUri(user?.cover_animation?.url);
  const coverPoster=contentUri(user?.cover_url);
  const cover=playing==='cover' ? animatedCover : coverPoster ?? animatedCover;
  const animation=contentUri(user?.avatar_animation?.url);
  const avatarPoster=contentUri(user?.avatar_url);
  const staticUser=user&&animation&&!avatarPoster ? {...user,avatar_url:animation} : user;
  React.useEffect(()=>{
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')setPlaying(null)});
    return ()=>sub.remove();
  },[]);
  const animate=(kind:'avatar'|'cover')=>setPlaying(prev=>prev===kind?null:kind);
  const right=user?.avatar_position==='right';
  const music=user?.spotify_link;
  const controls=useResource<{blocked:boolean;muted:boolean}>(user?.id && !own ? queryPath('/api/profile/control',{target:user.id}) : null);
  const follow=useResource<{is_following:boolean;requested:boolean;followers_count:number;following_count:number}>(user?.id ? queryPath('/api/follows',{user_id:user.id}) : null);
  const reposts=useResource<{posts:Post[]}>(tab==='Republicados' && user?.id && !page.value?.restricted
    ? queryPath('/api/nook-posts/reposts',{profile_id:user.id}) : null);
  const shareProfile=()=>{void Share.share({message:'https://nooklie.app/perfil/'+encodeURIComponent(username)}).catch(()=>{});};
  function profileOptions() {
    if (own) {
      navigate('/configuracoes');
      return;
    }
    const moderation = controls.value ? {
      text: controls.value.blocked ? 'Desbloquear' : 'Bloquear',
      onPress: () => {
        const action=controls.value?.blocked ? 'unblock' : 'block';
        if (action==='unblock') void updateProfile(()=>send('/api/profile/control',{target:user?.id,action}));
        else Alert.alert('Bloquear este perfil?', 'O perfil deixará de interagir com você.',[
          {text:'Cancelar',style:'cancel'},
          {text:'Bloquear',style:'destructive',onPress:()=>void updateProfile(()=>send('/api/profile/control',{target:user?.id,action}))},
        ]);
      },
    } : undefined;
    Alert.alert('Opções do perfil', undefined, [
      {text:'Cancelar',style:'cancel'},
      ...(moderation ? [moderation] : []),
      {text:'Mais opções',onPress:()=>Alert.alert('Interações do perfil',undefined,[
        {text:'Cancelar',style:'cancel'},
        ...(controls.value ? [{text:controls.value.muted ? 'Reativar perfil' : 'Silenciar perfil',onPress:()=>void updateProfile(()=>send('/api/profile/control',{target:user?.id,action:controls.value?.muted ? 'unmute' : 'mute'}))}] : []),
        {text:'Denunciar perfil',onPress:()=>setReport(true)},
      ])},
    ]);
  }
  const [report,setReport]=useState(false);
  const [editing,setEditing]=useState(Boolean(startEditing));

  async function updateProfile(task: () => Promise<unknown>) {
    if (working) return;
    setWorking(true);setError('');
    try {
      await task();
      await Promise.all([page.refresh(true),controls.refresh(true),follow.refresh(true)]);
    } catch (failure) {setError(messageOf(failure));}
    finally {setWorking(false);}
  }
  async function chat() {
    if (!user?.id || working) return;
    setWorking(true);setError('');
    try {const result=await send<{thread_id:string}>('/api/chat',{target:user.id});navigate(queryPath('/chat',{thread:result.thread_id}));}
    catch(failure){setError(messageOf(failure));}
    finally {setWorking(false);}
  }
  if (editing && own && page.value?.user && user) return <NativeProfileEditor colors={colors} person={user} navigate={navigate} onHeader={(header_layout,avatar_position)=>page.setValue(prev=>prev?.user?{...prev,user:{...prev.user,header_layout,avatar_position}}:prev)} close={()=>{
    setEditing(false);
    void page.refresh();
  }}/>;
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <Vertical style={{flex:1}} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{paddingBottom:26}}>
    {design?.retro&&<ExeBar/>}
    <View style={{height:immersive ? Math.min(400,Math.max(236,width*.65)) : Math.min(245,Math.max(120,width/3)),backgroundColor:validTheme ? theme.gradient : colors.surface,overflow:'hidden'}}>
       {validTheme && <LinearGradient colors={[theme.gradient,theme.background]} style={StyleSheet.absoluteFill}/>}
      {!!cover && <ProfileMedia key={cover} uri={cover} play={playing==='cover'} framing={cover===animatedCover ? user?.cover_animation : null}/>}
      <CoverFade background={colors.bg} immersive={immersive}/><Stickers design={design}/>
      {!!animatedCover&&<Pressable accessibilityRole="button" accessibilityLabel="Alternar GIF da capa" onPress={()=>animate('cover')}
        style={{position:'absolute',top:10,alignSelf:'center',padding:9,borderRadius:18,backgroundColor:'#0009',zIndex:2}}>
        <Text style={{color:'#fff',fontSize:12}}>{playing==='cover'?'Pausar GIF':'▶ GIF'}</Text>
      </Pressable>}
      <View style={[styles.row,{justifyContent:'space-between',padding:12,zIndex:2}]}>
        <Pressable accessibilityLabel="Voltar" accessibilityRole="button" onPress={back} style={profileStyles.coverButton}>
          <Ionicons name="arrow-back" size={21} color="#fff"/>
        </Pressable>
        {user && <Pressable accessibilityLabel={own ? 'Configurações' : 'Opções do perfil'} accessibilityRole="button"
          onPress={profileOptions} style={profileStyles.coverButton}>
          <Ionicons name={own ? 'settings-outline' : 'ellipsis-horizontal'} size={21} color="#fff"/>
        </Pressable>}
      </View>
    </View>
    <Status colors={colors} busy={page.busy && !user} error={page.error || error} retry={()=>void page.refresh()}/>
    {user && <>
      <View style={{paddingHorizontal:16,gap:11}}>
        <View style={{flexDirection:right?'row-reverse':'row',alignItems:'center',gap:10,marginTop:immersive?-avatarSize-8:-26}}>
          <View style={{width:avatarSize,height:avatarSize,overflow:'hidden',borderWidth:3,borderRadius:avatarSize/2,borderColor:colors.bg,backgroundColor:colors.bg}}>
            {animation?<Pressable style={{flex:1}} accessibilityRole="button" accessibilityLabel="Alternar GIF do avatar" onPress={()=>animate('avatar')}>
              {playing==='avatar'?<ProfileMedia uri={animation} play={playing==='avatar'} framing={user.avatar_animation}/>:<Avatar person={staticUser} colors={colors} size={avatarSize-6}/>}
              <Text style={{position:'absolute',bottom:4,alignSelf:'center',backgroundColor:'#0009',color:'#fff',fontSize:10,paddingHorizontal:6}}>{playing==='avatar'?'Pausar':'▶ GIF'}</Text>
            </Pressable>:<Avatar person={user} colors={colors} size={avatarSize-6}/>}
          </View>
          <View style={{flex:1,gap:3,paddingTop:immersive?22:30,alignItems:right?'flex-end':'flex-start'}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:5,maxWidth:'100%'}}>
            <Text accessibilityRole="header" style={{flexShrink:1,textAlign:right?'right':'left',color:colors.fg,fontSize:width>=720?28:22,letterSpacing:-.7,fontFamily}}>
              {nameOf(user)}</Text><Badge account={user} size="normal"/>{!!user.is_private&&<Ionicons name="lock-closed-outline" size={16} color={colors.muted}/>}
            </View>
            <Text style={{color:colors.muted,fontFamily}}>@{user.username}{user.pronouns?'  '+user.pronouns:''}</Text>
          </View>
        </View>
        <View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            {own?<Pressable accessibilityRole="button" disabled={!page.value?.user} onPress={()=>setEditing(true)} style={{borderRadius:24,borderWidth:1,borderColor:colors.accent+'88',paddingHorizontal:18,paddingVertical:9}}>
              <Text style={{fontSize:13,color:colors.fg,fontWeight:'700',textAlign:'center'}}>Editar perfil</Text></Pressable>:
              follow.value&&controls.value?.blocked===false&&<Action colors={colors} style={{paddingHorizontal:8,borderRadius:24}} label={follow.value.is_following?'Seguindo':follow.value.requested?'Solicitado':'Seguir'} primary={!follow.value.is_following&&!follow.value.requested} disabled={working} onPress={()=>void updateProfile(()=>send('/api/follows',{following_id:user.id},follow.value?.is_following||follow.value?.requested?'DELETE':'POST'))}/>}
            <View style={{flexDirection:'row'}}>
              {!own&&controls.value?.blocked===false&&<Glyph colors={colors} label="Conversar" icon="chatbubble-outline" disabled={working} onPress={()=>void chat()}/>}
              <Glyph colors={colors} label="Compartilhar perfil" icon="share-social-outline" onPress={shareProfile}/>
            </View>
        </View>
        <View style={{gap:5}}>
            {!!user.official_team_profile&&<Text style={{color:colors.accent,fontSize:12,fontWeight:'700'}}>Equipe oficial do Nooklie</Text>}
            {!page.value?.restricted&&!!user.bio&&<Text style={{color:colors.fg,fontSize:14,lineHeight:21,fontFamily}}>{user.bio}</Text>}<Stickers design={design} area={1}/><Stickers design={design} area={7}/>
            {user.staff_badges?.map((x,i)=><Text key={i} style={{color:colors.accent,fontSize:12}}>{x.title} · {x.description}</Text>)}
        </View>
        {!page.value?.restricted && !!music?.url && /^https:\/\/(?:open\.spotify\.com|(?:www\.)?youtube\.com|youtu\.be)\//i.test(music.url) &&
          <Action colors={colors} label={[music.title || 'Música do perfil',music.artists].filter(Boolean).join(' · ')} icon="musical-notes-outline"
            onPress={()=>void Linking.openURL(music.url).catch(()=>setError('Não foi possível abrir a música.'))}/>}

        {!page.value?.restricted && !!user.mood && <View style={[styles.row,{alignSelf:'flex-start',backgroundColor:colors.surface,borderRadius:10,paddingHorizontal:10,paddingVertical:own?0:7,maxWidth:'100%'}]}>
          <Ionicons name="sparkles-outline" size={15} color={colors.accent}/>
          <Text style={{color:colors.fg,fontFamily,fontSize:13,flexShrink:1}}>Mood · {user.mood}</Text>
          {own&&<Glyph colors={colors} label="Editar mood" icon="pencil-outline" onPress={()=>navigate('/configuracoes?area=mood')}/>}
        </View>}
        {own&&!user.mood&&<Pressable onPress={()=>navigate('/configuracoes?area=mood')} accessibilityRole="button"><Text style={{fontSize:12,paddingVertical:8,color:colors.accent,fontWeight:'700'}}>Adicionar mood</Text></Pressable>}
        {!page.value?.restricted && page.value && <View style={[profileStyles.stats,{borderColor:colors.border}]}>
          {[
            [page.value.stories?.length ?? 0,'Obras'],
            [follow.value?.followers_count,'Seguidores'],
            [follow.value?.following_count,'Seguindo'],
            [page.value.posts?.length ?? 0,'Posts'],
          ].map(([value,label],i)=><View key={label} style={{borderLeftWidth:i?1:0,borderColor:colors.border,minHeight:38,justifyContent:"center",gap:3,flex:1,alignItems:'center'}}>
            <Text style={{color:colors.fg,fontWeight:'800',fontSize:18}}>{value ?? '—'}</Text>
            <Text numberOfLines={1} style={{color:colors.muted,fontSize:11}}>{label}</Text>
          </View>)}
        </View>}
      </View>
      {report && <NativeReport colors={colors} type="profile" id={user.id} close={()=>setReport(false)}/>}
      <Status colors={colors} error={controls.error || follow.error} retry={()=>{void controls.refresh();void follow.refresh();}}/>
      {page.value?.restricted ? <View style={{padding:16}}><Label colors={colors} muted>Este perfil tem acesso restrito.</Label></View> : page.value && <>
        <View {...swipe.panHandlers}>
        <RailTabs colors={colors} items={profileTabs} value={tab} change={label=>{setTab(label);setLimit(6)}}/>
        <Stickers design={design} area={profileTabs.indexOf(tab)+2}/>
        {tab==='Mural'&&<RailTabs colors={colors} items={['Publicações','Recados']} value={wallTab} change={v=>{setWallTab(v);setLimit(6)}}/>}
        <View style={tab==='Mural'&&wallTab==='Publicações'||tab==='Republicados'?undefined:{padding:14,gap:10}}>
        {tab==='Mural'&&wallTab==='Publicações'&&<>
          {!page.value.posts?.length && <Label colors={colors} muted>Nenhuma publicação por aqui.</Label>}
          {page.value.posts?.slice(0,limit).map(post=><View key={post.id}><Stickers design={design} area={8}/><PostCard preview fontFamily={fontFamily} post={{...post,author:staticUser}} colors={colors}
            navigate={navigate} openImage={openImage} changed={()=>void page.refresh(true)}/></View>)}
          {(page.value.posts?.length ?? 0)>limit && <Action colors={colors} label="Ver mais publicações" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Republicados' && <>
          <Status colors={colors} busy={reposts.busy} error={reposts.error} retry={()=>void reposts.refresh()}
            empty={reposts.value && !reposts.value.posts.length ? 'Nenhuma nooklada pública.' : undefined}/>
          {reposts.value?.posts.slice(0,limit).map(post=><PostCard preview fontFamily={fontFamily} key={post.repost?.id ?? post.id} post={post} colors={colors}
            navigate={navigate} openImage={openImage} changed={()=>void reposts.refresh(true)}/>)}
          {(reposts.value?.posts.length ?? 0)>limit && <Action colors={colors} label="Ver mais nookladas" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Obras' && <>
          {!page.value.stories?.length && <Label colors={colors} muted>Nenhuma história publicada.</Label>}
          {[...(page.value.stories ?? [])].sort((left,right)=>Number(right.id===user.pinned_story_id)-Number(left.id===user.pinned_story_id))
            .map(book=><Pressable key={book.id} accessibilityRole="button" onPress={()=>navigate('/historia/'+book.id)}
              style={[styles.card,styles.row,{borderColor:colors.border}]}>
              <View style={{width:64}}><Cover book={book} colors={colors} height={86}/></View>
              <View style={{flex:1,gap:4}}>{book.id===user.pinned_story_id && <Label colors={colors} muted>História fixada</Label>}
                <Label colors={colors}>{book.title}</Label>{!!book.description && <Text numberOfLines={2} style={{color:colors.muted}}>{book.description}</Text>}</View>
            </Pressable>)}
        </>}
        {tab==='Mural' && wallTab==='Recados' && <>
          {page.value.can_write_wall && <View style={[styles.card,{borderColor:colors.border}]}>
            <Field colors={colors} accessibilityLabel="Mensagem no mural" placeholder="Deixe uma mensagem" multiline maxLength={5000} value={wall} onChangeText={setWall}/>
            <Action colors={colors} label="Publicar no mural" disabled={working || !wall.trim()} onPress={()=>void updateProfile(async()=>{
              await send('/api/profile/mural',{profile_id:user.id,body:wall.trim()});
              setWall('');
            })}/>
          </View>}
          {!page.value.wall_messages?.length && <Label colors={colors} muted>O mural está vazio.</Label>}
          {page.value.wall_messages?.slice(0,limit).map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border}]}>
            <View style={styles.row}><Avatar person={item.author} colors={colors} size={32}/><Label colors={colors}>{nameOf(item.author)}</Label>
              <Label colors={colors} muted>{item.pinned ? 'Fixada' : dateOf(item.created_at)}</Label></View>
            <Label colors={colors}>{item.body}</Label>
          </View>)}
          {(page.value.wall_messages?.length ?? 0)>limit && <Action colors={colors} label="Ver mais mensagens" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Listas' && <>
          {!page.value.reading_lists?.length && <Label colors={colors} muted>Nenhuma lista pública.</Label>}
          {page.value.reading_lists?.map(list=><View key={list.id} style={[styles.card,{borderColor:colors.border}]}>
            <Action colors={colors} label={list.name} icon="list-outline" onPress={()=>setListId(listId===list.id ? undefined : list.id)}/>
            {!!list.description && <Label colors={colors} muted>{list.description}</Label>}
            {listId===list.id && list.items?.flatMap(item=>item.story ? [<Action key={item.story_id} colors={colors}
              label={item.story.title} onPress={()=>navigate('/historia/'+item.story!.id)}/>] : [])}
          </View>)}
        </>}
        {tab==='Sobre' && <>
          <Label colors={colors} title>Sobre</Label>
          <Text style={{color:colors.fg,fontFamily,lineHeight:22}}>{user.bio || 'Sem biografia.'}</Text>
          <Label colors={colors}>Clubes de leitura</Label>
          {!page.value.fic_clubs?.length && <Label colors={colors} muted>Nenhum clube público.</Label>}
          {page.value.fic_clubs?.map(club=><Action key={club.id} colors={colors} label={club.name || club.story?.title || 'Clube de leitura'}
            onPress={()=>navigate(club.story ? '/historia/'+club.story.id : '/clubes')}/>)}
        </>}
        </View></View>
      </>}
    </>}
  </Vertical></View>;
}

const profileStyles=StyleSheet.create({
  coverButton:{backgroundColor:'#101223CC',height:44,width:44,borderRadius:24,alignItems:'center',justifyContent:'center'},
  stats:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth,borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:12},
});

export function NativeFavoriteFandoms({colors}:{colors:Colors}) {
  const result=useResource<{account_id:string;favorite_fandoms:string[];catalog:string[]}>('/api/discovery/preferences');
  const [chosen,setChosen]=useState<string[]>([]);
  const [query,setQuery]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  React.useEffect(()=>{if(result.value) setChosen(result.value.favorite_fandoms);},[result.value]);
  async function save() {
    if(!result.value || busy) return;
    setBusy(true);setFeedback('');
    try {
      await api('/api/discovery/preferences',{method:'PUT',account:result.value.account_id,body:JSON.stringify({favorite_fandoms:chosen})});
      setFeedback('Fandoms salvos.');
    } catch(failure) {setFeedback(messageOf(failure));}
    finally {setBusy(false);}
  }
  const names=[...new Set([...chosen,...(result.value?.catalog ?? [])])];
  const matches=names.filter(name=>query.trim() ? name.toLowerCase().includes(query.trim().toLowerCase()) : chosen.includes(name));
  return <Page colors={colors}>
    <Label colors={colors} title>Fandoms favoritos</Label>
    <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/>
    {result.value && <>
      <Field colors={colors} accessibilityLabel="Buscar fandom" placeholder="Busque para adicionar fandoms" value={query} onChangeText={setQuery}/>
      <Label colors={colors} muted>{chosen.length} de 30 selecionados</Label>
      <View style={styles.wrap}>{matches.slice(0,40).map(name=><Action key={name} colors={colors} label={name}
        primary={chosen.includes(name)} disabled={busy || (chosen.length>=30 && !chosen.includes(name))}
        onPress={()=>setChosen(old=>old.includes(name) ? old.filter(item=>item!==name) : [...old,name])}/>)}</View>
      {!!query && !matches.length && <Label colors={colors} muted>Nenhum fandom encontrado.</Label>}
      <Action colors={colors} label={busy ? 'Salvando…' : 'Salvar favoritos'} primary disabled={busy} onPress={()=>void save()}/>
      {!!feedback && <Label colors={colors}>{feedback}</Label>}
    </>}
  </Page>;
}


export function NativeFandoms({colors,navigate}:{colors:Colors;navigate:Navigate}) {
  const [name,setName]=useState('');
  const [query,setQuery]=useState('');
  const result=useResource<{tags:{id?:string;slug:string;name:string}[]}>(queryPath('/api/tags',{category:'fandom',q:query}));
  return <Page colors={colors}>
    <Label colors={colors} title>Fandoms</Label>
    <Field colors={colors} placeholder="Buscar fandom" value={name} onChangeText={setName} onSubmitEditing={()=>setQuery(name.trim())}/>
    <Action colors={colors} label="Buscar" icon="search" onPress={()=>setQuery(name.trim())}/>
    <Status colors={colors} busy={result.busy} error={result.error} empty={!result.value?.tags.length ? 'Nenhum fandom encontrado.' : undefined}/>
    {result.value?.tags.map(item=><Action key={item.id || item.slug} colors={colors} label={item.name} onPress={()=>navigate(queryPath('/explorar',{fandom:item.name}))}/>)}
  </Page>;
}
