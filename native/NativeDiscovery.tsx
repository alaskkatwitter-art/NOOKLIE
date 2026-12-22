import React, { useRef, useState } from 'react';
import { Alert, FlatList, Image, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Account, Colors, Navigate, Action, Avatar, Field, Glyph, Label, Page, RailTabs, Status, attach, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';
import { NativeReport } from './NativeSafety';
import { MotionIn } from './NativeMotion';
import { PostCard, type Post } from './NativeFeed';
import type { PostImage } from './PostImageViewer';

export type Book = { id:string;title:string;description?:string;cover_url?:string;cover_orientation?:string;rating?:string;genre?:string;author?:Account;is_saved?:boolean };
type Explore = { stories:Book[];users?:Account[];has_more?:boolean;tag?:{name:string} };
type Person = Account & { id:string; bio?:string; cover_url?:string; pronouns?:string; mood?:string; is_self?:boolean; is_private?:boolean; pinned_story_id?:string; official_team_profile?:boolean };

export function Cover({ book, colors, height = 150 }: {book:Book;colors:Colors;height?:number}) {
  const uri=contentUri(book.cover_url);
  return uri ? <Image source={{uri}} style={{width:'100%',height,borderRadius:13,backgroundColor:colors.bg}} resizeMode="contain"/> :
    <View style={{height,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:colors.bg}}>
      <Ionicons name="book-outline" size={30} color={colors.accent}/>
    </View>;
}

export function NativeExplore({ colors, navigate, fandom, tag }: {colors:Colors;navigate:Navigate;fandom?:string;tag?:string}) {
  const [input,setInput] = useState('');
  const [term,setTerm] = useState('');
  const [page,setPage] = useState(1);
  const [index,setIndex] = useState(0);
  const result=useResource<Explore>(tag ? '/api/tags/'+encodeURIComponent(tag) : queryPath('/api/explore',{q:term,fandom,page:String(page)}));
  const books=result.value?.stories ?? [];
  const featured = !term && !fandom && !tag && page===1 ? books.slice(0,7) : [];
  const active = featured[index % Math.max(1,featured.length)];
  const link = (book:Book)=>navigate('/historia/'+book.id);
  function search() {setTerm(input.trim());setPage(1);setIndex(0);}
  return <FlatList style={{flex:1,backgroundColor:colors.bg}} data={featured.length ? books.slice(1) : books} numColumns={2} keyExtractor={book=>book.id}
    contentContainerStyle={{padding:14,paddingBottom:25,gap:10}} columnWrapperStyle={{gap:10}}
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
            style={[styles.card,{borderColor:colors.border,alignItems:'center',backgroundColor:colors.surface}]}>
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
      {!!books.length && <Text accessibilityRole="header" style={{color:colors.fg,fontSize:20,fontWeight:'800'}}>{term ? 'Resultados' : 'Histórias'}</Text>}
    </View>}
    ListEmptyComponent={<Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()} empty="Nenhuma obra encontrada."/>}
    ListFooterComponent={page>1 || result.value?.has_more ? <View style={styles.row}>
      <Action colors={colors} label="Anterior" disabled={page===1} onPress={()=>setPage(value=>value-1)}/>
      <Text style={{color:colors.muted}}>Página {page}</Text>
      <Action colors={colors} label="Próxima" disabled={!result.value?.has_more} onPress={()=>setPage(value=>value+1)}/>
    </View> : null}
    renderItem={({item})=><Pressable accessibilityRole="button" style={{flex:1,maxWidth:'49%',gap:6,paddingBottom:7}}
      onPress={()=>link(item)}>
      <Cover book={item} colors={colors}/>
      <Text numberOfLines={2} style={{color:colors.fg,fontWeight:'800',fontSize:16}}>{item.title}</Text>
      {item.author && <Text numberOfLines={1} style={{color:colors.muted}}>{nameOf(item.author)}</Text>}
    </Pressable>}/>;
}

type ProfileResponse = {
  user?:Person; stories?:Book[]; posts?:Post[];
  wall_messages?:{id:string;body:string;created_at:string;author:Account;pinned?:boolean}[];
  reading_lists?:{id:string;name:string;description?:string;items?:{story?:Book;story_id:string}[]}[];
  fic_clubs?:{id:string;name:string;story?:Book}[];
  theme?:{background:string;surface:string;text:string;accent:string;border:string;gradient:string};
  restricted?:boolean;is_self?:boolean;can_write_wall?:boolean;
};
export function NativeProfile({ colors:baseColors, navigate, username, self, openImage, startEditing, back }: {
  colors:Colors;navigate:Navigate;username:string;self:Account;openImage:(image:PostImage)=>void;startEditing?:boolean;back:()=>void;
}) {
  const page=useResource<ProfileResponse>('/api/public-profile/'+encodeURIComponent(username.replace(/^@/,'')));
  const own=Boolean(page.value?.is_self || username.toLowerCase()===self.username?.toLowerCase());
  const user=page.value?.user ?? (own && self.id ? {...self,id:self.id} as Person : undefined);
  const theme=page.value?.theme;
  const validTheme=theme && [theme.background,theme.surface,theme.text,theme.accent,theme.border,theme.gradient].every(value=>/^#[0-9a-f]{6}$/i.test(value));
  const colors=validTheme ? {...baseColors,bg:theme.background,surface:theme.surface,fg:theme.text,border:theme.border,
    accent:theme.accent,muted:theme.text+'CC'} : baseColors;
  const [working,setWorking]=useState(false);
  const [error,setError]=useState('');
  const [tab,setTab]=useState('Publicações');
  const [limit,setLimit]=useState(12);
  const [wall,setWall]=useState('');
  const [listId,setListId]=useState<string>();
  const cover=contentUri(user?.cover_url);
  const controls=useResource<{blocked:boolean;muted:boolean}>(user?.id && !own ? queryPath('/api/profile/control',{target:user.id}) : null);
  const follow=useResource<{is_following:boolean;requested:boolean;followers_count:number;following_count:number}>(user?.id ? queryPath('/api/follows',{user_id:user.id}) : null);
  const reposts=useResource<{posts:Post[]}>(tab==='Nookladas' && user?.id && !page.value?.restricted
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
  if (editing && own && page.value?.user && user) return <EditProfile colors={colors} person={user} close={()=>{
    setEditing(false);
    void page.refresh();
  }}/>;
  return <ScrollView style={{flex:1,backgroundColor:colors.bg}} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{paddingBottom:26}}>
    <View style={{height:175,backgroundColor:validTheme ? theme.gradient : colors.surface,overflow:'hidden'}}>
      {!!cover && <Image source={{uri:cover}} accessibilityLabel="Capa do perfil" style={StyleSheet.absoluteFill} resizeMode="cover"/>}
      <View style={[styles.row,{justifyContent:'space-between',padding:12}]}>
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
        <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-end',gap:8}}>
          <View style={{marginTop:-28,borderRadius:48,borderWidth:4,borderColor:colors.bg,backgroundColor:colors.bg}}>
            <Avatar person={user} colors={colors} size={78}/>
          </View>
          <View style={[styles.wrap,{flex:1,justifyContent:'flex-end'}]}>
            {own ? <Action colors={colors} label="Editar perfil" icon="create-outline" disabled={!page.value?.user} onPress={()=>setEditing(true)}/> :
              <>{follow.value && controls.value?.blocked===false && <Action colors={colors}
                label={follow.value.is_following ? 'Seguindo' : follow.value.requested ? 'Solicitado' : 'Seguir'}
                primary={!follow.value.is_following && !follow.value.requested} disabled={working}
                onPress={()=>void updateProfile(()=>send('/api/follows',{following_id:user.id},
                  follow.value?.is_following || follow.value?.requested ? 'DELETE' : 'POST'))}/>}
              {controls.value?.blocked===false && <Glyph colors={colors} label="Conversar" icon="chatbubble-outline" disabled={working}
                onPress={()=>void chat()}/>}</>}
            <Glyph colors={colors} label="Compartilhar perfil" icon="share-social-outline" onPress={shareProfile}/>
          </View>
        </View>
        <View style={{gap:4}}>
          <View style={[styles.row,{flexWrap:'wrap'}]}>
            <Text accessibilityRole="header" style={{color:colors.fg,fontSize:28,fontWeight:'900'}}>{nameOf(user)}</Text>
            {(user.verified || user.is_official) && <Ionicons name="checkmark-circle" size={21} color={colors.accent} accessibilityLabel="Verificado"/>}
            {!!user.is_private && <Ionicons name="lock-closed-outline" size={17} color={colors.muted} accessibilityLabel="Perfil privado"/>}
          </View>
          <Text style={{color:colors.muted,fontSize:14}}>@{user.username}{user.pronouns ? ' · '+user.pronouns : ''}</Text>
          {!!user.official_team_profile && <Text style={{color:colors.accent,fontSize:13,fontWeight:'700'}}>Equipe oficial do Nooklie</Text>}
        </View>
        {!!user.bio && <Text style={{color:colors.fg,fontSize:15,lineHeight:22}}>{user.bio}</Text>}
        {!!user.mood && <View style={[styles.row,{alignSelf:'flex-start',backgroundColor:colors.surface,borderRadius:10,paddingHorizontal:10,paddingVertical:7}]}>
          <Ionicons name="sparkles-outline" size={15} color={colors.accent}/>
          <Text style={{color:colors.fg,fontSize:13,flexShrink:1}}>{user.mood}</Text>
        </View>}
        {!page.value?.restricted && page.value && <View style={[profileStyles.stats,{borderColor:colors.border}]}>
          {[
            [page.value.stories?.length ?? 0,'Obras'],
            [follow.value?.followers_count,'Seguidores'],
            [follow.value?.following_count,'Seguindo'],
            [page.value.posts?.length ?? 0,'Posts'],
          ].map(([value,label])=><View key={label} style={{gap:3,flex:1,alignItems:'center'}}>
            <Text style={{color:colors.fg,fontWeight:'800',fontSize:18}}>{value ?? '—'}</Text>
            <Text numberOfLines={1} style={{color:colors.muted,fontSize:11}}>{label}</Text>
          </View>)}
        </View>}
      </View>
      {report && <NativeReport colors={colors} type="profile" id={user.id} close={()=>setReport(false)}/>}
      <Status colors={colors} error={controls.error || follow.error} retry={()=>{void controls.refresh();void follow.refresh();}}/>
      {page.value?.restricted ? <View style={{padding:16}}><Label colors={colors} muted>Este perfil tem acesso restrito.</Label></View> : page.value && <>
        <RailTabs colors={colors} items={['Publicações','Mural','Obras','Listas','Nookladas','Clubes']} value={tab}
          change={label=>{setTab(label);setLimit(12);}}/>
        <View style={tab==='Publicações' || tab==='Nookladas' ? undefined : {padding:14,gap:10}}>
        {tab==='Publicações' && <>
          {!page.value.posts?.length && <Label colors={colors} muted>Nenhuma publicação por aqui.</Label>}
          {page.value.posts?.slice(0,limit).map(post=><PostCard key={post.id} post={{...post,author:user}} colors={colors}
            navigate={navigate} openImage={openImage} changed={()=>void page.refresh(true)}/>)}
          {(page.value.posts?.length ?? 0)>limit && <Action colors={colors} label="Ver mais publicações" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Nookladas' && <>
          <Status colors={colors} busy={reposts.busy} error={reposts.error} retry={()=>void reposts.refresh()}
            empty={reposts.value && !reposts.value.posts.length ? 'Nenhuma nooklada pública.' : undefined}/>
          {reposts.value?.posts.slice(0,limit).map(post=><PostCard key={post.repost?.id ?? post.id} post={post} colors={colors}
            navigate={navigate} openImage={openImage} changed={()=>void reposts.refresh(true)}/>)}
          {(reposts.value?.posts.length ?? 0)>limit && <Action colors={colors} label="Ver mais nookladas" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Obras' && <>
          {!page.value.stories?.length && <Label colors={colors} muted>Nenhuma história publicada.</Label>}
          {[...(page.value.stories ?? [])].sort((left,right)=>Number(right.id===user.pinned_story_id)-Number(left.id===user.pinned_story_id))
            .map(book=><Pressable key={book.id} accessibilityRole="button" onPress={()=>navigate('/historia/'+book.id)}
              style={[styles.card,styles.row,{borderColor:colors.border,backgroundColor:colors.surface}]}>
              <View style={{width:64}}><Cover book={book} colors={colors} height={86}/></View>
              <View style={{flex:1,gap:4}}>{book.id===user.pinned_story_id && <Label colors={colors} muted>História fixada</Label>}
                <Label colors={colors}>{book.title}</Label>{!!book.description && <Text numberOfLines={2} style={{color:colors.muted}}>{book.description}</Text>}</View>
            </Pressable>)}
        </>}
        {tab==='Mural' && <>
          {page.value.can_write_wall && <View style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
            <Field colors={colors} accessibilityLabel="Mensagem no mural" placeholder="Deixe uma mensagem" multiline maxLength={5000} value={wall} onChangeText={setWall}/>
            <Action colors={colors} label="Publicar no mural" disabled={working || !wall.trim()} onPress={()=>void updateProfile(async()=>{
              await send('/api/profile/mural',{profile_id:user.id,body:wall.trim()});
              setWall('');
            })}/>
          </View>}
          {!page.value.wall_messages?.length && <Label colors={colors} muted>O mural está vazio.</Label>}
          {page.value.wall_messages?.slice(0,limit).map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
            <View style={styles.row}><Avatar person={item.author} colors={colors} size={32}/><Label colors={colors}>{nameOf(item.author)}</Label>
              <Label colors={colors} muted>{item.pinned ? 'Fixada' : dateOf(item.created_at)}</Label></View>
            <Label colors={colors}>{item.body}</Label>
          </View>)}
          {(page.value.wall_messages?.length ?? 0)>limit && <Action colors={colors} label="Ver mais mensagens" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Listas' && <>
          {!page.value.reading_lists?.length && <Label colors={colors} muted>Nenhuma lista pública.</Label>}
          {page.value.reading_lists?.map(list=><View key={list.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
            <Action colors={colors} label={list.name} icon="list-outline" onPress={()=>setListId(listId===list.id ? undefined : list.id)}/>
            {!!list.description && <Label colors={colors} muted>{list.description}</Label>}
            {listId===list.id && list.items?.flatMap(item=>item.story ? [<Action key={item.story_id} colors={colors}
              label={item.story.title} onPress={()=>navigate('/historia/'+item.story!.id)}/>] : [])}
          </View>)}
        </>}
        {tab==='Clubes' && <>
          {!page.value.fic_clubs?.length && <Label colors={colors} muted>Nenhum clube público.</Label>}
          {page.value.fic_clubs?.map(club=><Action key={club.id} colors={colors} label={club.name || club.story?.title || 'Clube de leitura'}
            onPress={()=>navigate(queryPath('/feed',{clube:club.id}))}/>)}
        </>}
        </View>
      </>}
    </>}
  </ScrollView>;
}

const profileStyles=StyleSheet.create({
  coverButton:{backgroundColor:'#101223CC',height:44,width:44,borderRadius:16,alignItems:'center',justifyContent:'center'},
  stats:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth,borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:12},
});

function EditProfile({colors,person,close}:{colors:Colors;person:Person;close:()=>void}) {
  const [name,setName]=useState(person.display_name || '');
  const [bio,setBio]=useState(person.bio || '');
  const [pronouns,setPronouns]=useState(person.pronouns || '');
  const [avatar,setAvatar]=useState(person.avatar_url);
  const [cover,setCover]=useState(person.cover_url);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  async function run(task:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try { await task(); }
    catch (failure) { setError(messageOf(failure)); }
    finally { lock.current=false;setBusy(false); }
  }
  async function upload(kind:'avatar'|'cover') {
    await run(async ()=>{
      const result=await ImagePicker.launchImageLibraryAsync({
        mediaTypes:['images'],allowsEditing:true,aspect:kind==='avatar' ? [1,1] : [3,1],quality:.85,
      });
      if (result.canceled) return;
      const payload=new FormData();
      attach(payload,'file',result.assets[0]);
      if (kind==='avatar') {
        const response=await send<{avatar_url:string}>('/api/profile/avatar',payload);
        setAvatar(response.avatar_url);
      } else {
        const response=await send<{cover_url:string}>('/api/profile/cover',payload);
        setCover(response.cover_url);
      }
      setNotice('Imagem atualizada.');
    });
  }
  const coverUri=contentUri(cover);
  return <Page colors={colors}>
    <View style={styles.row}>
      <Glyph colors={colors} label="Voltar ao perfil" icon="arrow-back" disabled={busy} onPress={close}/>
      <Label colors={colors} title>Editar perfil</Label>
    </View>
    {!!coverUri && <Image source={{uri:coverUri}} style={{width:'100%',height:120,borderRadius:15}} resizeMode="cover"/>}
    <Avatar person={{...person,avatar_url:avatar}} colors={colors} size={70}/>
    <View style={styles.wrap}>
      <Action colors={colors} label="Trocar foto" icon="image-outline" disabled={busy} onPress={()=>void upload('avatar')}/>
      <Action colors={colors} label="Trocar capa" icon="image-outline" disabled={busy} onPress={()=>void upload('cover')}/>
    </View>
    <Label colors={colors}>Nome de exibição</Label>
    <Field colors={colors} accessibilityLabel="Nome de exibição" value={name} onChangeText={setName} maxLength={50} editable={!busy}/>
    <Label colors={colors}>Biografia</Label>
    <Field colors={colors} accessibilityLabel="Biografia" value={bio} onChangeText={setBio} maxLength={500} multiline editable={!busy}/>
    <Label colors={colors}>Pronomes</Label>
    <Field colors={colors} accessibilityLabel="Pronomes" value={pronouns} onChangeText={setPronouns} maxLength={40} editable={!busy}/>
    <Status colors={colors} busy={busy} error={error}/>
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
    <Action colors={colors} label="Salvar perfil" primary disabled={busy} onPress={()=>void run(async ()=>{
      await send('/api/profile/update',{display_name:name.trim(),bio:bio.trim(),pronouns:pronouns.trim() || null},'PATCH');
      close();
    })}/>
  </Page>;
}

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

type Event = {id:string;title:string;description?:string;starts_at?:string;ends_at?:string;cover_url?:string};
export function NativeCalendar({ colors }: {colors:Colors}) {
  const events=useResource<{events:Event[]}>('/api/events');
  const [open,setOpen]=useState<string>();
  return <Page colors={colors}>
    <Label colors={colors} title>Calendário</Label>
    <Status colors={colors} busy={events.busy} error={events.error} retry={()=>void events.refresh()} empty={!events.value?.events.length ? 'Nenhum evento disponível.' : undefined}/>
    {events.value?.events.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Label colors={colors}>{item.title}</Label>
      {(item.starts_at || item.ends_at) && <Label colors={colors} muted>{[dateOf(item.starts_at),dateOf(item.ends_at)].filter(Boolean).join(' a ')}</Label>}
      {open===item.id && !!item.description && <Label colors={colors}>{item.description}</Label>}
      {!!item.description && <Action colors={colors} label={open===item.id ? 'Fechar detalhes' : 'Ver evento'} onPress={()=>setOpen(open===item.id ? undefined : item.id)}/>}
    </View>)}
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
