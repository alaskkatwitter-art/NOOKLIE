import React, { useRef, useState } from 'react';
import { Alert, FlatList, Image, Pressable, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Account, Colors, Navigate, Action, Avatar, Field, Glyph, Label, Page, Status, attach, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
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
      <MotionIn y={12} style={{gap:12}}>
        <View style={{gap:8,borderRadius:26,padding:18,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
          <View style={styles.row}>
            <View style={{height:38,width:38,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:colors.accent+'18'}}>
              <Ionicons name="compass-outline" size={22} color={colors.accent}/>
            </View>
            <Label colors={colors} title>{fandom || result.value?.tag?.name || tag || 'Explorar'}</Label>
          </View>
          {!tag && <View style={styles.row}><Field colors={colors} placeholder="Buscar histórias ou autores" accessibilityLabel="Buscar histórias ou autores"
            value={input} onChangeText={setInput} onSubmitEditing={search} returnKeyType="search" maxLength={120} style={{flex:1}}/>
            <Glyph colors={colors} label="Buscar" icon="search" onPress={search}/></View>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          <Action colors={colors} label="Fandoms" icon="planet-outline" onPress={()=>navigate('/fandoms')}/>
          <Action colors={colors} label="Favoritos" icon="heart-outline" onPress={()=>navigate('/preferencias')}/>
          <Action colors={colors} label="Jornal Nooklie" icon="newspaper-outline" onPress={()=>navigate('/noticias')}/>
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
          borderRadius:24,padding:13}}>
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
    renderItem={({item})=><Pressable accessibilityRole="button" style={[styles.card,{flex:1,maxWidth:'49%',borderColor:colors.border,backgroundColor:colors.surface,padding:7,borderRadius:18}]}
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
export function NativeProfile({ colors:baseColors, navigate, username, self, openImage, startEditing }: {
  colors:Colors;navigate:Navigate;username:string;self:Account;openImage:(image:PostImage)=>void;startEditing?:boolean;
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
  return <Page colors={colors}>
    <Status colors={colors} busy={page.busy} error={page.error || error} retry={()=>void page.refresh()}/>
    {user && <>
      <View style={{borderRadius:24,overflow:'hidden',backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
        <View style={{height:172,backgroundColor:validTheme ? theme.gradient : colors.border}}>
          {!!cover && <Image source={{uri:cover}} accessibilityLabel="Capa do perfil" style={{width:'100%',height:'100%'}} resizeMode="cover"/>}
        </View>
        <View style={{paddingHorizontal:16,paddingBottom:17,gap:8}}>
          <View style={{marginTop:-32,alignSelf:'flex-start',borderRadius:44,borderWidth:4,borderColor:colors.surface}}><Avatar person={user} colors={colors} size={74}/></View>
          <View style={styles.row}><View style={{flex:1}}>
            <Label colors={colors} title>{nameOf(user)}</Label>
            <Label colors={colors} muted>@{user.username}{user.pronouns ? ' · '+user.pronouns : ''}</Label>
          </View>{(user.verified || user.is_official) && <Ionicons name="checkmark-circle" size={24} color={colors.accent} accessibilityLabel="Perfil verificado"/>}</View>
          {!!user.official_team_profile && <Label colors={colors}>Equipe oficial do Nooklie</Label>}
          {!!user.mood && <Label colors={colors}>{user.mood}</Label>}
          {!!user.bio && <Label colors={colors}>{user.bio}</Label>}
          {follow.value && !page.value?.restricted && <Label colors={colors} muted>
            {follow.value.followers_count} seguidores · {follow.value.following_count} seguindo
          </Label>}
        </View>
      </View>
      <View style={styles.wrap}>
        {own ? <>
          <Action colors={colors} label="Editar perfil" icon="create-outline" onPress={()=>setEditing(true)}/>
          <Action colors={colors} label="Configurações" icon="settings-outline" onPress={()=>navigate('/configuracoes')}/>
        </> : <>
          {controls.value?.blocked===false && <Action colors={colors} label="Conversar" icon="chatbubble-outline" disabled={working} onPress={()=>void chat()}/>}
          {follow.value && controls.value?.blocked===false && <Action colors={colors}
            label={follow.value.is_following ? 'Deixar de seguir' : follow.value.requested ? 'Cancelar solicitação' : 'Seguir'}
            disabled={working} onPress={()=>void updateProfile(()=>send('/api/follows',{following_id:user.id},
              follow.value?.is_following || follow.value?.requested ? 'DELETE' : 'POST'))}/>}
          {controls.value && <Action colors={colors} label={controls.value.muted ? 'Reativar perfil' : 'Silenciar perfil'} disabled={working}
            onPress={()=>void updateProfile(()=>send('/api/profile/control',{target:user.id,action:controls.value?.muted ? 'unmute' : 'mute'}))}/>}
          {controls.value && <Action colors={colors} label={controls.value.blocked ? 'Desbloquear' : 'Bloquear'} disabled={working}
            onPress={()=>{
              if (controls.value?.blocked) {
                void updateProfile(()=>send('/api/profile/control',{target:user.id,action:'unblock'}));
                return;
              }
              Alert.alert('Bloquear este perfil?', 'O perfil deixará de interagir com você.', [
                {text:'Cancelar',style:'cancel'},
                {text:'Bloquear',style:'destructive',onPress:()=>void updateProfile(()=>send('/api/profile/control',{target:user.id,action:'block'}))},
              ]);
            }}/>}
          <Action colors={colors} label="Denunciar perfil" icon="flag-outline" onPress={()=>setReport(true)}/>
        </>}
      </View>
      {report && <NativeReport colors={colors} type="profile" id={user.id} close={()=>setReport(false)}/>}
      <Status colors={colors} error={controls.error || follow.error} retry={()=>{void controls.refresh();void follow.refresh();}}/>
      {page.value?.restricted ? <Label colors={colors} muted>Este perfil tem acesso restrito.</Label> : page.value && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {['Publicações','Histórias','Mural','Listas','Clubes'].map(label=><Action key={label} colors={colors} label={label}
            primary={tab===label} onPress={()=>{setTab(label);setLimit(12);}}/>)}
        </ScrollView>
        {tab==='Publicações' && <>
          {!page.value.posts?.length && <Label colors={colors} muted>Nenhuma publicação por aqui.</Label>}
          {page.value.posts?.slice(0,limit).map(post=><PostCard key={post.id} post={{...post,author:user}} colors={colors}
            navigate={navigate} openImage={openImage} changed={()=>void page.refresh(true)}/>)}
          {(page.value.posts?.length ?? 0)>limit && <Action colors={colors} label="Ver mais publicações" onPress={()=>setLimit(value=>value+12)}/>}
        </>}
        {tab==='Histórias' && <>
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
      </>}
    </>}
  </Page>;
}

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
    <Label colors={colors} title>Editar perfil</Label>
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
    <Action colors={colors} label="Voltar ao perfil" disabled={busy} onPress={close}/>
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
