import { Vertical } from './NativeChrome';
import {Intro,Banner} from './NativePanels';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import type { Colors } from './NativeUI';
import { RailTabs } from './NativeUI';
import { imageUri, pilotRequest, queryPath } from './pilot-api';

type Club = {
  id: string; name: string; description: string; cover_url?: string | null;
  status: 'active' | 'invited' | 'available'; pinned: number; owner: number; members: number; discoverable?: number;
};
type ClubForm = { id?: string; name: string; description: string; discoverable: boolean; cover?: ImagePicker.ImagePickerAsset };
const clubScopes = {'Todos':'','Meus clubes':'mine','Convites':'invited','Descobrir':'discover'} as const;
const emptyForm: ClubForm = { name:'', description:'', discoverable:false };

function Action({ label, onPress, colors, primary, disabled }: {
  label: string; onPress: () => void; colors: Colors; primary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,{ backgroundColor:primary ? colors.accent : colors.surface, borderColor:colors.border,
      opacity:disabled ? .45 : pressed ? .72 : 1 }]}>
    <Text style={{ color:primary ? colors.onAccent : colors.fg,fontWeight:'700' }}>{label}</Text>
  </Pressable>;
}

export function NativeWriting({ colors, navigate }: { colors: Colors; navigate: (path: string) => void }) {
  const actions = [
    {title:'Criar AU',description:'Monte uma história com posts, mensagens e perfis fictícios.',icon:'chatbubbles-outline' as const,route:'/criar?au=1'},
    {title:'Apply Fics',description:'Abra inscrições, envie fichas e escolha seu elenco.',icon:'people-outline' as const,route:'/nookcast'},
    {title:'NookMe',description:'Sua estante de obras privadas. Só você pode ler.',icon:'lock-closed-outline' as const,route:'/nookme'},
    {title:'NookStudio',description:'Personalize seu perfil com adesivos e Nooklie.exe.',icon:'color-palette-outline' as const,route:'/nookstudio'},
    { title:'NookDocs', description:'Escreva, organize e compartilhe seus manuscritos.', icon:'document-text-outline' as const, route:'/nookdocs' },
    { title:'Minhas histórias', description:'Retome seus rascunhos e gerencie os capítulos publicados.', icon:'library-outline' as const, route:'/minhas-historias' },
    { title:'Leitura beta',description:'Encontre leitores para revisar sua história.',icon:'reader-outline' as const,route:'/leitura-beta' },
    { title:'Designers e serviços',description:'Procure capas, ilustrações, revisão e tradução.',icon:'brush-outline' as const,route:'/designers-e-servicos' },
    { title:'Desafios de escrita',description:'Explore as propostas da comunidade.',icon:'trophy-outline' as const,route:'/desafios' },
  ];
  return <Vertical style={{flex:1,backgroundColor:colors.bg}} contentContainerStyle={styles.page}>
    <Banner colors={colors}><Intro title="Escrever" colors={colors} icon="create-outline"/>
      <Action colors={colors} label="Criar nova história" primary onPress={()=>navigate('/criar')}/></Banner>
    {actions.map(({title,description,icon,route},index)=><Pressable key={route} accessibilityRole="button" onPress={()=>navigate(route)}
      style={({pressed})=>[styles.writingCard,{backgroundColor:colors.surface,borderColor:index===0 ? colors.accent : colors.border,opacity:pressed ? .75 : 1}]}>
      <View style={[styles.glyph,{backgroundColor:index===0 ? colors.accent : colors.bg}]}>
        <Ionicons name={icon} size={23} color={index===0 ? colors.onAccent : colors.accent} />
      </View>
      <View style={{flex:1,gap:5}}>
        <Text style={[styles.cardTitle,{color:colors.fg}]}>{title}</Text>
        <Text style={[styles.description,{color:colors.muted}]}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.accent} />
    </Pressable>)}
  </Vertical>;
}

async function clubRequest(path = '', options?: Parameters<typeof pilotRequest>[1]) {
  const response = await pilotRequest('/api/writing-clubs'+path,options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Não foi possível acessar os clubes.');
  return data;
}

export function NativeClubs({ colors, navigate }: { colors: Colors; navigate: (path: string) => void }) {
  const [scope,setScope] = useState<keyof typeof clubScopes>('Todos');
  const [clubs,setClubs] = useState<Club[]>([]);
  const [form,setForm] = useState<ClubForm | null>(null);
  const [nameFilter,setNameFilter] = useState('');
  const [loadedFilter,setLoadedFilter] = useState('');
  const [page,setPage] = useState(1);
  const [hasMore,setHasMore] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [catalog,setCatalog] = useState<boolean | null>(null);
  const [inviting,setInviting] = useState<string | null>(null);
  const [username,setUsername] = useState('');
  const requestId = useRef(0);

  async function load(query = '', target = 1, selected = scope) {
    const id = ++requestId.current;
    const result = await clubRequest(queryPath('',{browse:'1',q:query,page:String(target),scope:clubScopes[selected]})).catch((cause: Error) => {
      if (id === requestId.current) setError(cause.message);
      return null;
    });
    if (!result || id !== requestId.current) return;
    const available = typeof result.has_more === 'boolean';
    const items: Club[] = Array.isArray(result.clubs) ? result.clubs : [];
    const matching = available ? items : items.filter(item =>
      item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) &&
      (selected==='Todos' || (selected==='Meus clubes' && item.status==='active') || (selected==='Convites' && item.status==='invited')));
    setCatalog(available);
    setLoadedFilter(query);
    setClubs(current => target === 1 ? matching : [...current, ...matching.filter(item => !current.some(club => club.id === item.id))]);
    setHasMore(Boolean(result.has_more));
    setPage(target);
  }

  useEffect(()=>{
    void load().finally(()=>setLoading(false));
    return () => { requestId.current++; };
  },[]);

  async function mutate(payload: object, success: string, open?: string) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await clubRequest('',{ method:'POST',body:JSON.stringify(payload) });
      if (open) navigate('/feed?clube='+encodeURIComponent(open));
      else { await load(loadedFilter); setNotice(success); }
      setInviting(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o clube.');
    } finally { setBusy(false); }
  }

  async function pickCover() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[3,1],quality:.8});
      if (result.canceled) return;
      const cover = result.assets[0];
      if (cover.fileSize && cover.fileSize > 3 * 1024 * 1024) throw new Error('Escolha uma imagem de até 3 MB.');
      setForm(current => current && { ...current,cover });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Informe uma capa válida.');
    }
  }

  async function save() {
    if (!form || busy || !form.name.trim()) return;
    setBusy(true); setError(''); setNotice('');
    let savedId = form.id;
    try {
      const editing = !!form.id;
      const record = await clubRequest('',{method:'POST',body:JSON.stringify({
        action: editing ? 'edit' : 'create',club:form.id,name:form.name,description:form.description,discoverable:form.discoverable,
      })});
      savedId = form.id || record.club?.id;
      if (form.cover && savedId) {
        const data = new FormData();
        data.append('cover',{ uri:form.cover.uri,name:form.cover.fileName || 'capa.jpg',type:form.cover.mimeType || 'image/jpeg' } as unknown as Blob);
        await clubRequest('/'+encodeURIComponent(savedId)+'/cover',{method:'PUT',body:data});
      }
      setForm(null); await load(loadedFilter); setNotice(editing ? 'Clube atualizado.' : 'Clube criado.');
    } catch (cause) {
      if (savedId && savedId !== form.id) setForm({...form,id:savedId});
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o clube.');
    } finally { setBusy(false); }
  }

  const pinned = clubs.filter(club=>club.pinned && club.status==='active');
  const openClub = (id: string) => navigate('/feed?clube='+encodeURIComponent(id));
  return <Vertical style={{flex:1,backgroundColor:colors.bg}} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} colors={[colors.accent]} onRefresh={()=>{
      setRefreshing(true); setError(''); void load(loadedFilter).finally(()=>setRefreshing(false));
    }} />}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title,{color:colors.fg,flex:1}]}>Clubes de leitura</Text>
      {!form && <Action label="Criar clube" colors={colors} onPress={()=>{setError('');setForm(emptyForm);}} disabled={loading || busy} />}
    </View>
    {!!error && <Text accessibilityRole="alert" style={{color:colors.error}}>{error}</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
    {form ? <View style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Text style={[styles.cardTitle,{color:colors.fg}]}>{form.id ? 'Editar clube' : 'Novo clube'}</Text>
      <Text style={{color:colors.fg}}>Nome</Text>
      <TextInput accessibilityLabel="Nome" style={[styles.input,{color:colors.fg,borderColor:colors.border}]} maxLength={60}
        editable={!busy} value={form.name} onChangeText={name=>setForm({...form,name})} />
      <Text style={{color:colors.fg}}>Descrição</Text>
      <TextInput accessibilityLabel="Descrição" style={[styles.input,{color:colors.fg,borderColor:colors.border,minHeight:100,textAlignVertical:'top'}]}
        maxLength={500} editable={!busy} multiline value={form.description} onChangeText={description=>setForm({...form,description})} />
      {catalog && <>
        {!!form.cover && <Image accessibilityLabel="Prévia da capa" source={{uri:form.cover.uri}} style={styles.cover} />}
        <Action label={form.cover ? 'Trocar imagem' : 'Escolher imagem de capa'} colors={colors} disabled={busy} onPress={()=>void pickCover()} />
        <View style={styles.heading}>
          <View style={{flex:1,gap:4}}>
            <Text style={{color:colors.fg,fontWeight:'700'}}>Entrada aberta</Text>
            <Text style={{color:colors.muted}}>Exibe o clube na lista e permite entrar pelo app.</Text>
          </View>
          <Switch accessibilityLabel="Entrada aberta" disabled={busy} value={form.discoverable} trackColor={{true:colors.accent}}
            onValueChange={discoverable=>setForm({...form,discoverable})} />
        </View>
      </>}
      <View style={styles.actionRow}>
        <Action label="Salvar clube" primary colors={colors} disabled={busy || !form.name.trim()} onPress={()=>void save()} />
        <Action label="Cancelar" colors={colors} disabled={busy} onPress={()=>setForm(null)} />
      </View>
    </View> : <>
      <RailTabs colors={colors} items={Object.keys(clubScopes)} value={scope} change={value=>{
        const selected=value as keyof typeof clubScopes;
        setScope(selected);setError('');setLoading(true);void load(nameFilter.trim(),1,selected).finally(()=>setLoading(false));
      }}/>
      {pinned.length>0 && !loadedFilter && <View style={{gap:8}}>
        <Text accessibilityRole="header" style={[styles.cardTitle,{color:colors.fg}]}>Fixados</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7}}>
          {pinned.map(club=><Action key={club.id} label={club.name} colors={colors} onPress={()=>openClub(club.id)} />)}
        </ScrollView>
      </View>}
      <View style={[styles.heading,styles.search,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Ionicons name="search" size={20} color={colors.accent} />
        <TextInput accessibilityLabel="Buscar clubes" autoCorrect={false} autoCapitalize="none" placeholder="Buscar clubes"
          placeholderTextColor={colors.muted} returnKeyType="search" value={nameFilter} onChangeText={setNameFilter} maxLength={60}
          style={{flex:1,minHeight:46,color:colors.fg}} onSubmitEditing={()=>{setError('');void load(nameFilter.trim());}} />
        {nameFilter !== loadedFilter && <Action label="Buscar" colors={colors} onPress={()=>{setError('');void load(nameFilter.trim());}} />}
      </View>
      {loading && <ActivityIndicator color={colors.accent} />}
      {!loading && !error && clubs.length===0 && <Text style={{color:colors.muted}}>{loadedFilter ? 'Nenhum clube com esse nome.' : scope==='Convites' ? 'Você não tem convites pendentes.' : 'Nenhum clube nesta área.'}</Text>}
      {!loading && !error && catalog===false && <Text style={{color:colors.muted}}>Mostrando seus clubes e convites.</Text>}
      {clubs.map(club=><View key={club.id} style={[styles.club,{backgroundColor:colors.bg,borderColor:colors.border}]}>
        {club.cover_url && imageUri(club.cover_url) ? <Image source={{uri:imageUri(club.cover_url)}} style={styles.cover} resizeMode="cover" />
          : <View style={[styles.cover,styles.coverPlaceholder,{backgroundColor:colors.bg}]}>
              <Ionicons name="book-outline" size={30} color={colors.accent} />
            </View>}
        <View style={styles.card}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.cardTitle,{color:colors.fg,flex:1}]}>{club.name}</Text>
            {club.status==='active' && <Pressable accessibilityRole="button" accessibilityLabel={club.pinned ? 'Desafixar clube' : 'Fixar clube'}
              accessibilityState={{selected:Boolean(club.pinned),disabled:busy}} disabled={busy} style={styles.pin}
              onPress={()=>void mutate({action:'pin',club:club.id,pinned:!club.pinned},club.pinned ? 'Clube desafixado.' : 'Clube fixado no Feed.')}>
              <Ionicons name={club.pinned ? 'pin' : 'pin-outline'} size={23} color={colors.accent} />
            </Pressable>}
          </View>
          <Text style={{color:colors.muted}}>{club.members} {club.members===1 ? 'participante' : 'participantes'}</Text>
          {!!club.description && <Text style={[styles.description,{color:colors.fg}]}>{club.description}</Text>}
          <View style={styles.actionRow}>
            {club.status==='active' ? <Action label="Abrir feed" colors={colors} primary onPress={()=>openClub(club.id)} />
              : <Action label={club.status==='invited' ? 'Aceitar convite' : 'Entrar no clube'} colors={colors} primary disabled={busy}
                  onPress={()=>void mutate({action:club.status==='invited' ? 'accept' : 'join',club:club.id},'',club.id)} />}
            {Boolean(club.owner) && catalog && <Action label="Editar" colors={colors} disabled={busy} onPress={()=>{setError('');
              setForm({id:club.id,name:club.name,description:club.description,discoverable:Boolean(club.discoverable)});}} />}
            {Boolean(club.owner) && <Action label="Convidar" colors={colors} disabled={busy} onPress={()=>{
              setUsername('');setInviting(current=>current===club.id ? null : club.id);
            }} />}
            {!club.owner && club.status!=='available' && <Action label={club.status==='invited' ? 'Recusar convite' : 'Sair do clube'}
              colors={colors} disabled={busy} onPress={()=>void mutate({action:'leave',club:club.id},club.status==='invited' ? 'Convite recusado.' : 'Você saiu do clube.')} />}
          </View>
          {inviting===club.id && <View style={styles.heading}>
            <TextInput accessibilityLabel="Usuário a convidar" placeholder="@usuário" placeholderTextColor={colors.muted}
              style={[styles.input,{flex:1,color:colors.fg,borderColor:colors.border}]} autoCapitalize="none" value={username} onChangeText={setUsername} maxLength={31} />
            <Action label="Enviar convite" colors={colors} disabled={busy || !username.trim()}
              onPress={()=>void mutate({action:'invite',club:club.id,username},'Convite enviado.')} />
          </View>}
        </View>
      </View>)}
      {hasMore && <Action label="Carregar mais clubes" colors={colors} disabled={busy} onPress={()=>void load(loadedFilter,page+1)} />}
    </>}
  </Vertical>;
}

const styles = StyleSheet.create({
  page:{padding:16,paddingBottom:24,gap:15,flexGrow:1},
  title:{fontSize:23,fontFamily:'nkoutfit',letterSpacing:-.65},
  heading:{flexDirection:'row',alignItems:'center',gap:9},
  writingCard:{flexDirection:'row',alignItems:'center',gap:13,borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:12,minHeight:68},
  glyph:{width:44,height:44,borderRadius:14,alignItems:'center',justifyContent:'center'},
  card:{borderRadius:18,gap:9,padding:13},
  cardTitle:{fontSize:18,fontWeight:'800'},
  description:{lineHeight:20,fontSize:14},
  actionRow:{flexDirection:'row',flexWrap:'wrap',gap:8},
  action:{minHeight:43,paddingHorizontal:12,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},
  input:{minHeight:46,padding:9,borderWidth:1,borderRadius:12},
  search:{borderWidth:1,borderRadius:14,paddingLeft:12,paddingRight:4},
  club:{borderBottomWidth:StyleSheet.hairlineWidth,borderRadius:8,overflow:'hidden'},
  cover:{width:'100%',aspectRatio:3},
  coverPlaceholder:{alignItems:'center',justifyContent:'center'},
  pin:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
});
