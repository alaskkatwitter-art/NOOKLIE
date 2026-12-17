import React, { useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Account, Colors, Navigate, Action, Avatar, Field, Glyph, Label, Page, Status, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
import { contentUri, queryPath, send } from './pilot-api';
import { themes } from './native-themes';

export type Book = { id:string;title:string;description?:string;cover_url?:string;cover_orientation?:string;rating?:string;genre?:string;author?:Account;is_saved?:boolean };
type Explore = { stories:Book[];users?:Account[];has_more:boolean };
type Person = Account & { id:string; bio?:string; cover_url?:string; pronouns?:string; mood?:string; is_self?:boolean; is_private?:boolean };

export function Cover({ book, colors, height = 150 }: {book:Book;colors:Colors;height?:number}) {
  const uri=contentUri(book.cover_url);
  return uri ? <Image source={{uri}} style={{width:'100%',height,borderRadius:13,backgroundColor:colors.bg}} resizeMode="contain"/> :
    <View style={{height,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:colors.bg}}>
      <Ionicons name="book-outline" size={30} color={colors.accent}/>
    </View>;
}

export function NativeExplore({ colors, navigate, fandom }: {colors:Colors;navigate:Navigate;fandom?:string}) {
  const [input,setInput] = useState('');
  const [term,setTerm] = useState('');
  const [page,setPage] = useState(1);
  const [index,setIndex] = useState(0);
  const result=useResource<Explore>(queryPath('/api/explore',{q:term,fandom,page:String(page)}));
  const books=result.value?.stories ?? [];
  const featured = !term && !fandom && page===1 ? books.slice(0,7) : [];
  const active = featured[index % Math.max(1,featured.length)];
  const link = (book:Book)=>navigate('/historia/'+book.id);
  function search() {setTerm(input.trim());setPage(1);setIndex(0);}
  return <FlatList style={{flex:1,backgroundColor:colors.bg}} data={books} numColumns={2} keyExtractor={book=>book.id}
    contentContainerStyle={{padding:14,paddingBottom:25,gap:10}} columnWrapperStyle={{gap:10}}
    refreshing={result.busy && !!result.value} onRefresh={()=>void result.refresh()} keyboardShouldPersistTaps="handled"
    ListHeaderComponent={<View style={{gap:12}}>
      <View style={[styles.wrap]}>
        <Action colors={colors} label="Fandoms" icon="planet-outline" onPress={()=>navigate('/fandoms')}/>
        <Action colors={colors} label="Jornal Nooklie" icon="newspaper-outline" onPress={()=>navigate('/noticias')}/>
      </View>
      <View style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Label colors={colors} title>{fandom || 'Encontre sua próxima história'}</Label>
        <View style={styles.row}><Field colors={colors} placeholder="Histórias ou autores" accessibilityLabel="Buscar histórias ou autores"
          value={input} onChangeText={setInput} onSubmitEditing={search} returnKeyType="search" maxLength={120} style={{flex:1}}/>
          <Glyph colors={colors} label="Buscar" icon="search" onPress={search}/></View>
      </View>
      {!!term && !!result.value?.users?.length && <>
        <Label colors={colors}>Pessoas</Label>
        <ScrollView horizontal contentContainerStyle={{gap:6}} showsHorizontalScrollIndicator={false}>
          {result.value.users.map(user=><Pressable key={user.id ?? user.username} onPress={()=>navigate('/perfil/'+encodeURIComponent(user.username ?? ''))}
            style={[styles.card,{borderColor:colors.border,alignItems:'center',backgroundColor:colors.surface}]}>
            <Avatar person={user} colors={colors}/><Label colors={colors}>{nameOf(user)}</Label>
          </Pressable>)}
        </ScrollView>
      </>}
      {active && <View style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <View style={[styles.row,{justifyContent:'space-between'}]}>
          <Text style={{color:colors.fg,fontWeight:'800',fontSize:20}}>Em destaque</Text>
          <View style={styles.row}>
            <Glyph colors={colors} label="História anterior" icon="chevron-back" disabled={featured.length<2}
              onPress={()=>setIndex(value=>(value+featured.length-1)%featured.length)}/>
            <Glyph colors={colors} label="Próxima história" icon="chevron-forward" disabled={featured.length<2}
              onPress={()=>setIndex(value=>(value+1)%featured.length)}/>
          </View>
        </View>
        <Cover book={active} colors={colors} height={205}/>
        <Text style={{color:colors.accent,textAlign:'center',fontWeight:'700'}}>{[active.genre,active.rating].filter(Boolean).join(' · ')}</Text>
        <Text style={{color:colors.fg,textAlign:'center',fontWeight:'800',fontSize:22}}>{active.title}</Text>
        {active.author && <Text style={{color:colors.muted,textAlign:'center'}}>por {nameOf(active.author)}</Text>}
        {!!active.description && <Text numberOfLines={3} style={{color:colors.fg,lineHeight:21,textAlign:'center'}}>{active.description}</Text>}
        <Action colors={colors} label="Ver história" primary onPress={()=>link(active)}/>
      </View>}
      {!!books.length && <Text accessibilityRole="header" style={{color:colors.fg,fontSize:20,fontWeight:'800'}}>{term ? 'Resultados' : 'Histórias'}</Text>}
    </View>}
    ListEmptyComponent={<Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()} empty="Nenhuma obra encontrada."/>}
    ListFooterComponent={page>1 || result.value?.has_more ? <View style={styles.row}>
      <Action colors={colors} label="Anterior" disabled={page===1} onPress={()=>setPage(value=>value-1)}/>
      <Text style={{color:colors.muted}}>Página {page}</Text>
      <Action colors={colors} label="Próxima" disabled={!result.value?.has_more} onPress={()=>setPage(value=>value+1)}/>
    </View> : null}
    renderItem={({item})=><Pressable accessibilityRole="button" style={[styles.card,{flex:1,maxWidth:'50%',borderColor:colors.border,backgroundColor:colors.surface}]}
      onPress={()=>link(item)}>
      <Cover book={item} colors={colors}/>
      <Text numberOfLines={2} style={{color:colors.fg,fontWeight:'800',fontSize:16}}>{item.title}</Text>
      {item.author && <Text numberOfLines={1} style={{color:colors.muted}}>{nameOf(item.author)}</Text>}
    </Pressable>}/>;
}

export function NativeProfile({ colors, navigate, username, self }: {colors:Colors;navigate:Navigate;username:string;self:Account}) {
  const page=useResource<{user?:Person;stories?:Book[];restricted?:boolean;is_self?:boolean}>('/api/public-profile/'+encodeURIComponent(username));
  const user=page.value?.user;
  const [working,setWorking]=useState(false);
  const [error,setError]=useState('');
  const own=Boolean(page.value?.is_self || username===self.username);
  const cover=contentUri(user?.cover_url);
  async function chat() {
    if (!user?.id || working) return;
    setWorking(true);setError('');
    try {const result=await send<{thread_id:string}>('/api/chat',{target:user.id});navigate(queryPath('/chat',{thread:result.thread_id}));}
    catch(failure){setError(messageOf(failure));}
    finally {setWorking(false);}
  }
  return <Page colors={colors}>
    <Status colors={colors} busy={page.busy} error={page.error || error} retry={()=>void page.refresh()}/>
    {user && <>
      {cover && <Image source={{uri:cover}} style={{width:'100%',height:130,borderRadius:17}} resizeMode="cover"/>}
      <View style={styles.row}>
        <Avatar person={user} colors={colors} size={65}/>
        <View style={{flex:1}}><Label colors={colors} title>{nameOf(user)}</Label><Label colors={colors} muted>@{user.username}</Label></View>
      </View>
      {!!user.pronouns && <Label colors={colors} muted>{user.pronouns}</Label>}
      {!!user.mood && <Label colors={colors}>{user.mood}</Label>}
      {!!user.bio && <Label colors={colors}>{user.bio}</Label>}
      <View style={styles.wrap}>
        {own ? <Action colors={colors} label="Configurações" icon="settings-outline" onPress={()=>navigate('/configuracoes')}/> :
          <Action colors={colors} label="Conversar" icon="chatbubble-outline" disabled={working} onPress={()=>void chat()}/>}
      </View>
      {page.value?.restricted ? <Label colors={colors} muted>Este perfil tem acesso restrito.</Label> : <>
        <Text style={{color:colors.fg,fontSize:20,fontWeight:'800'}}>Histórias</Text>
        {page.value?.stories?.map(item=><Action key={item.id} colors={colors} label={item.title} icon="book-outline" onPress={()=>navigate('/historia/'+item.id)}/>)}
      </>}
    </>}
  </Page>;
}

export function NativeSettings({ colors, theme, change }: {colors:Colors;theme:string;change:(theme:string)=>void}) {
  return <Page colors={colors}>
    <Label colors={colors} title>Configurações</Label>
    <Text accessibilityRole="header" style={{color:colors.fg,fontWeight:'800',fontSize:19}}>Tema do aplicativo</Text>
    <View style={styles.wrap}>{themes.map(item=><Action key={item.id} colors={colors} label={item.label} primary={theme===item.id} onPress={()=>change(item.id)}/>)}</View>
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
