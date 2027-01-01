import {paper} from './native-themes';
import Ionicons from "@expo/vector-icons/Ionicons";
import { Alert, Timeline } from './NativeChrome';
import { MotionIn, useReducedMotion } from './NativeMotion';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { type Account, type Colors, type Navigate, Action, Avatar, Field, Glyph, Label, NativeAudio, Page, Status, Tabs, attach, dateOf, messageOf, nameOf, styles, useResource } from './NativeUI';
import { api, imageUri, queryPath, send } from './pilot-api';

type Thread = { id:string; kind:'direct'|'group'; initiator_id:string; recipient_id?:string; status:string; name?:string; avatar_path?:string;
  peer?:Account; updated_at?:string; blocked?:boolean; blocked_by_me?:boolean; last_message?:{sender_id:string;text:string;created_at:string} };
type Message = { id:string; sender_id:string; body:string; media_url?:string; media_type?:string; created_at:string;
  revoked_at?:string; edited_at?:string; reply_to?:string; reactions?:{ emoji:string;count:number;mine:boolean }[] };
type Inbox = { threads:Thread[]; me:string };
type Conversation = {members?:{profile_id:string;profile:Account|null}[];thread:Thread;messages:Message[];changes?:Message[];me:string;has_more:boolean};
type Notice = {notification_type?:string;id:string;title:string;body?:string;href?:string;read_at?:string;created_at:string;actor?:Account};

function threadName(thread:Thread) { return thread.kind==='group' ? thread.name || 'Grupo' : nameOf(thread.peer); }
function threadPath(id:string) { return queryPath('/chat',{thread:id}); }
function teamPhoto(thread:Thread) {
  return thread.kind==='group' && thread.avatar_path
    ? queryPath('/api/chat/groups/'+encodeURIComponent(thread.id)+'/avatar',{v:thread.avatar_path}) : undefined;
}

export function NativeInbox({ colors, navigate }: { colors:Colors; navigate:Navigate }) {
  const [search,setSearch]=useState('');
  const [tab,setTab] = useState('Conversas');
  const inbox = useResource<Inbox>('/api/chat?previews=1',12000);
  const coversPreviews = inbox.value?.threads.some(thread=>'last_message' in thread);
  const device = useResource<{items:{section:string;body:string;href?:string}[]}>(inbox.value && !coversPreviews ? '/api/notifications?device=1' : null,30000);
  const threads = (inbox.value?.threads ?? []).filter(thread=>{
    if(!threadName(thread).toLowerCase().includes(search.trim().toLowerCase()))return false;
    const initiated = thread.kind==='direct' && thread.initiator_id===inbox.value?.me;
    return tab==='Spam' ? thread.status==='spam' :
      tab==='Convites' ? ['pending','invited'].includes(thread.status) && !initiated :
      thread.status==='accepted' || (initiated && thread.status==='pending');
  });
  return <MotionIn style={{flex:1,backgroundColor:colors.bg}} y={8}>
    <View style={{paddingHorizontal:16,paddingTop:8,gap:4}}>
      <View style={[styles.row,{justifyContent:'space-between'}]}>
        <Label colors={colors} title>Mensagens</Label>
        <Glyph colors={colors} label="Nova conversa ou grupo" icon="add" onPress={()=>navigate('/chat/novo')}/>
      </View>
      <Field colors={colors} placeholder="Buscar conversa" value={search} onChangeText={setSearch} style={{borderRadius:24,borderWidth:0,paddingHorizontal:18}}/>
      <Tabs colors={colors} items={['Conversas','Convites','Spam']} value={tab} change={setTab}/>
    </View>
    <Timeline data={threads} keyExtractor={item=>item.id} refreshing={inbox.busy && !!inbox.value} onRefresh={()=>void inbox.refresh()}
      contentContainerStyle={{paddingBottom:12,flexGrow:1}}
      ListEmptyComponent={<Status colors={colors} error={inbox.error} busy={inbox.busy} retry={()=>void inbox.refresh()}
        empty={tab==='Convites' ? 'Seus novos convites aparecem aqui.' : 'Nenhuma conversa por aqui.'}/>}
      renderItem={({item})=>{
        const fallback = device.value?.items.find(message=>message.section==='messages' && message.href===threadPath(item.id));
        const preview = item.last_message?.text ? (item.last_message.sender_id===inbox.value?.me ? 'Você: ' : '') + item.last_message.text : fallback?.body;
        return <Pressable accessibilityRole="button" onPress={()=>navigate(threadPath(item.id))} style={({pressed})=>[styles.row,{
          minHeight:76,paddingHorizontal:16,paddingVertical:12,borderBottomWidth:0.6,borderColor:colors.border,backgroundColor:pressed ? colors.surface : colors.bg,
        }]}>
          <Avatar colors={colors} person={item.peer} source={teamPhoto(item)} size={52}/>
          <View style={{flex:1,gap:4}}>
            <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:16}}>{threadName(item)}</Text>
            <Text numberOfLines={1} style={{color:colors.muted}}>{preview || (item.status==='accepted' ? 'Abra a conversa' : 'Convite para conversar')}</Text>
          </View>
          <Text style={{color:colors.muted,fontSize:11}}>{dateOf(item.last_message?.created_at ?? item.updated_at)}</Text>
        </Pressable>;
      }}/>
  </MotionIn>;
}

export function NativeNewChat({ colors, navigate }: {colors:Colors;navigate:Navigate}) {
  const [tab,setTab] = useState('Conversa');
  const [query,setQuery] = useState('');
  const [term,setTerm] = useState('');
  const [name,setName] = useState('');
  const [people,setPeople] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const matches = useResource<{people:(Account & {id:string})[]}>(term.length>=2 ? queryPath('/api/chat/people',{q:term}) : null);
  async function create(target?:string) {
    if (busy) return;
    setBusy(true);setError('');
    try {
      const result = target ? await send<{thread_id:string}>('/api/chat',{target}) :
        await send<{thread_id:string}>('/api/chat/groups',{name:name.trim(),usernames:people.toLowerCase().split(/[\s,;]+/).map(x=>x.replace(/^@/,'')).filter(Boolean)});
      navigate(threadPath(result.thread_id));
    } catch (failure) {setError(messageOf(failure));}
    finally {setBusy(false);}
  }
  return <Page colors={colors}>
    <Label colors={colors} title>Nova conversa</Label>
    <Tabs colors={colors} items={['Conversa','Grupo']} value={tab} change={setTab}/>
    {tab==='Grupo' ? <>
      <Field colors={colors} placeholder="Nome do grupo" value={name} onChangeText={setName} maxLength={80}/>
      <Field colors={colors} placeholder="Usuários separados por vírgula" value={people} onChangeText={setPeople} autoCapitalize="none" autoCorrect={false}/>
      <Action colors={colors} label="Criar grupo" primary disabled={busy || !name.trim() || !people.trim()} onPress={()=>void create()}/>
    </> : <>
      <View style={styles.row}><Field colors={colors} placeholder="Buscar por @usuário" value={query} onChangeText={setQuery} autoCapitalize="none"
        style={{flex:1}} returnKeyType="search" onSubmitEditing={()=>setTerm(query.trim().replace(/^@/,''))}/>
        <Glyph colors={colors} label="Buscar" icon="search" onPress={()=>setTerm(query.trim().replace(/^@/,''))}/></View>
      <Status colors={colors} busy={matches.busy} error={matches.error} empty={matches.value && !matches.value.people.length ? 'Nenhuma pessoa encontrada.' : undefined}/>
      {matches.value?.people.map(item=><Pressable key={item.id} disabled={busy} onPress={()=>void create(item.id)} style={[styles.card,{borderColor:colors.border}]}>
        <View style={styles.row}><Avatar colors={colors} person={item}/><Label colors={colors}>{nameOf(item)}</Label></View>
      </Pressable>)}
    </>}
    <Status colors={colors} busy={busy} error={error}/>
  </Page>;
}

export function NativeConversation({ id, colors, back }: {id:string;colors:Colors;back:()=>void}) {
  const since = useRef(new Date().toISOString());
  const [first,setFirst] = useState<string>();
  const data = useResource<Conversation>(queryPath('/api/chat',{thread:id,visible_since:first,changed_since:since.current}),4500);
  const inbox = useResource<Inbox>('/api/chat');
  const [messages,setMessages] = useState<Message[]>([]);
  const [olderPage,setOlderPage] = useState<boolean>();
  const [text,setText] = useState('');
  const [target,setTarget] = useState<Message>();
  const [editing,setEditing] = useState<Message>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const lock = useRef(false);
  const list = useRef<FlatList<Message>>(null);
  const autoScroll = useRef(true);
  const thread = data.value?.thread;
  const display = {...thread,...inbox.value?.threads.find(item=>item.id===id)} as Thread;
  const me = data.value?.me;
  const members = React.useMemo(() => new Map(data.value?.members?.map(m => [m.profile_id,m.profile])), [data.value?.members]);
  useEffect(()=>{
    const value = data.value;
    if (!value) return;
    if (!first && value.messages.length) setFirst(value.messages[0].created_at);
    setMessages(old=>[...new Map([...old,...value.messages,...(value.changes ?? [])].map(item=>[item.id,item])).values()]
      .sort((a,b)=>a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)));
  },[data.value,first]);

  async function execute(work:()=>Promise<unknown>, after?:()=>void) {
    if (lock.current) return;
    lock.current=true;setBusy(true);setError('');
    try {await work();after?.();void data.refresh(true);}
    catch (failure){setError(messageOf(failure));}
    finally {lock.current=false;setBusy(false);}
  }
  function sendMessage(file?:ImagePicker.ImagePickerAsset) {
    if (!file && !text.trim()) return;
    autoScroll.current = true;
    if (editing) {
      void execute(()=>send('/api/chat/messages/'+editing.id,{thread_id:id,body:text.trim()},'PATCH'),()=>{setText('');setEditing(undefined);});
      return;
    }
    const form=new FormData();form.append('thread_id',id);form.append('body',text.trim());
    if (target) form.append('reply_to',target.id);
    if (file) attach(form,'file',file);
    void execute(()=>send('/api/chat',form),()=>{setText('');setTarget(undefined);});
  }
  async function media() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:.9});
      if (!picked.canceled) sendMessage(picked.assets[0]);
    } catch (failure) {setError(messageOf(failure));}
  }
  function action(actionName:string) {
    void execute(()=>send('/api/chat',{thread_id:id,action:actionName},'PATCH'),actionName==='leave' ? back : undefined);
  }
  function options(message:Message) {
    if (message.revoked_at) return;
    Alert.alert('Mensagem',undefined,[
      {text:'Responder',onPress:()=>{setEditing(undefined);setTarget(message);}},
      ...(message.sender_id===me ? [
        {text:'Editar',onPress:()=>{setTarget(undefined);setEditing(message);setText(message.body);}},
        {text:'Cancelar envio',style:'destructive' as const,onPress:()=>Alert.alert('Cancelar envio para todos?','',[
          {text:'Voltar',style:'cancel'},
          {text:'Cancelar envio',style:'destructive',onPress:()=>void execute(()=>send('/api/chat/messages/'+message.id,{thread_id:id},'DELETE'))},
        ])},
      ] : [{text:'Reagir ❤️',onPress:()=>void execute(()=>send('/api/chat/messages/'+message.id+'/reactions',{thread_id:id,emoji:'❤️'}))}]),
      {text:'Fechar',style:'cancel'},
    ]);
  }
  function older() {
    if (!messages[0]) return;
    autoScroll.current=false;
    void execute(async()=>{
      const result=await api<Conversation>(queryPath('/api/chat',{thread:id,before:messages[0].created_at}));
      setOlderPage(result.has_more);setFirst(result.messages[0]?.created_at || first);
      setMessages(old=>[...result.messages.filter(item=>!old.some(message=>message.id===item.id)),...old]);
    });
  }
  return <MotionIn x={20} y={0} style={{flex:1,backgroundColor:colors.bg}}>
    <View style={[styles.row,{paddingHorizontal:8,minHeight:66,borderBottomWidth:1,borderColor:colors.border,backgroundColor:colors.surface}]}>
      <Glyph colors={colors} label="Voltar às conversas" icon="arrow-back" onPress={back}/>
      <Avatar colors={colors} person={display.peer} source={display.kind ? teamPhoto(display) : undefined}/>
      <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:17,flex:1}}>{thread?.id ? threadName(display) : 'Conversa'}</Text>
      {thread && <Glyph colors={colors} icon="ellipsis-vertical" label="Opções da conversa" onPress={()=>Alert.alert('Opções da conversa',undefined,[
        thread.kind==='group' ? {text:'Sair do grupo',style:'destructive',onPress:()=>action('leave')} :
          {text:thread.blocked_by_me ? 'Desbloquear' : 'Bloquear',onPress:()=>action(thread.blocked_by_me ? 'unblock' : 'block')},
        {text:'Fechar',style:'cancel'},
      ])}/>}
    </View>
    <FlatList ref={list} data={messages} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{padding:14,gap:9,flexGrow:1}} maintainVisibleContentPosition={{minIndexForVisible:0}}
      onScroll={({nativeEvent:{contentOffset,contentSize,layoutMeasurement}})=>{autoScroll.current=contentSize.height-layoutMeasurement.height-contentOffset.y<90;}}
      scrollEventThrottle={100} onContentSizeChange={()=>{ if(autoScroll.current && messages.length) list.current?.scrollToEnd({animated:false}); }}
      ListHeaderComponent={(olderPage ?? data.value?.has_more) ? <Action colors={colors} label="Carregar mensagens anteriores" disabled={busy} onPress={older}/> : null}
      ListEmptyComponent={<Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()} empty="Ainda não há mensagens nesta conversa."/>}
      renderItem={({item,index})=>{
        const mine = item.sender_id===me;
        const group = display.kind === 'group';
        const sender = members.get(item.sender_id);
        const byline = sender ? nameOf(sender) : mine ? 'Você' : 'Participante';
        const uri = imageUri(item.media_url);
        const day=new Date(item.created_at).toLocaleDateString('pt-BR');
        const split=!index||day!==new Date(messages[index-1].created_at).toLocaleDateString('pt-BR');
        const ink=mine&&!colors.retro?colors.onAccent:colors.fg;
        return <View>{split&&<Text style={{textAlign:'center',marginVertical:10,color:colors.muted,fontSize:12}}>{day}</Text>}
        {group && <View style={{alignSelf:mine?'flex-end':'flex-start',flexDirection:mine?'row-reverse':'row',alignItems:'center',gap:7,marginTop:6,marginBottom:4,maxWidth:'90%'}}>
          <Avatar person={sender} colors={colors} size={28}/>
          <Text numberOfLines={1} style={{color:colors.accent,fontWeight:'700',fontSize:13,flexShrink:1}}>{byline}</Text>
        </View>}
        <Pressable accessibilityLabel={item.revoked_at ? 'Mensagem removida' : item.body || 'Mensagem com anexo'} onLongPress={()=>options(item)}
          style={{alignSelf:mine ? 'flex-end' : 'flex-start',maxWidth:'86%',borderRadius:18,borderBottomRightRadius:mine ? 5 : 18,borderBottomLeftRadius:mine ? 18 : 5,borderWidth:1,borderColor:mine ? colors.accent+'30' : colors.border,
            paddingHorizontal:15,paddingVertical:10,gap:4,backgroundColor:mine ? colors.accent : colors.surface,...(colors.retro?{...paper,borderBottomRightRadius:0,borderBottomLeftRadius:0}:{})}}>
          {item.reply_to && <Text numberOfLines={1} style={{color:ink,borderLeftWidth:2,borderColor:ink,paddingLeft:8,opacity:.85}}>{messages.find(message=>message.id===item.reply_to)?.body || 'Resposta a uma mensagem'}</Text>}
          {!!item.body && !item.revoked_at && <Text selectable style={{color:ink,fontSize:16,lineHeight:22}}>{item.body}</Text>}
          {item.revoked_at && <Text style={{color:ink}}>Mensagem removida</Text>}
          {uri && !item.revoked_at && (item.media_type?.startsWith('audio/') ? <View style={{width:225}}><NativeAudio source={uri}/></View> :
            <Image source={{uri}} style={{width:210,height:160,borderRadius:10}} resizeMode="contain"/>)}
          {!!item.reactions?.length && <Text style={{color:ink}}>{item.reactions.map(r=>r.emoji+' '+r.count).join('  ')}</Text>}
          <Text style={{color:ink,opacity:.78,fontSize:11,alignSelf:'flex-end'}}>{new Date(item.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}{item.edited_at ? ' · editada' : ''}</Text>
        </Pressable></View>;
      }}/>
    {!!error && <Status colors={colors} error={error}/>}
    {thread?.status==='accepted' && !thread.blocked ? <View style={{padding:10,gap:6,borderColor:colors.border,borderTopWidth:1,backgroundColor:colors.surface}}>
      {(target || editing) && <Action colors={colors} label={editing ? 'Editando · Cancelar' : 'Respondendo · Cancelar'}
        onPress={()=>{setTarget(undefined);if(editing) setText('');setEditing(undefined);}}/>}
      <View style={styles.row}>
        {!editing && <Glyph colors={colors} label="Anexar imagem" icon="image-outline" disabled={busy} onPress={()=>void media()}/>}
        <Field colors={colors} placeholder="Escrever mensagem" value={text} onChangeText={setText} multiline maxLength={4000} style={{flex:1,minHeight:44,maxHeight:128,borderRadius:23,backgroundColor:colors.bg,paddingHorizontal:16,textAlignVertical:"center"}}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Enviar" disabled={!text.trim()||busy} onPress={()=>sendMessage()} style={{width:44,height:44,borderRadius:22,backgroundColor:colors.accent,alignItems:"center",justifyContent:"center",opacity:busy||!text.trim()?0.45:1}}><Ionicons name="arrow-up" color={colors.onAccent} size={24}/></Pressable>
      </View>
    </View> : thread && !thread.blocked && (thread.status==='invited' || (thread.status==='pending' && thread.initiator_id!==me))
      ? <View style={[styles.wrap,{padding:12}]}><Action colors={colors} label="Aceitar" primary disabled={busy} onPress={()=>action('accept')}/>
        <Action colors={colors} label="Recusar" disabled={busy} onPress={()=>action('deny')}/></View>
      : thread ? <View style={{padding:12}}><Label colors={colors} muted>{thread.blocked ? 'Conversa bloqueada.' : 'Aguardando aceitação da conversa.'}</Label></View> : null}
  </MotionIn>;
}

export function NativeNotices({ colors, navigate, changed }: {colors:Colors;navigate:Navigate;changed:()=>void}) {
  const [tab,setTab] = useState('Geral');
  const [unreadOnly,setUnreadOnly] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const section = tab==='Mensagens' ? 'messages' : 'general';
  const entries = useResource<{notifications:Notice[]}>(queryPath('/api/notifications',{section,unread:unreadOnly?'1':'0'}));
  const items = (entries.value?.notifications ?? []).filter(item=>!unreadOnly || !item.read_at);
  const unread = items.some(item=>!item.read_at);
  const lock=useRef(false);
  async function mark(item?:Notice) {
    if(lock.current) return;
    lock.current=true;setBusy(true);setError('');
    try {
      await send('/api/notifications',item ? {id:item.id,section} : {all:true,section},'PATCH');
      entries.setValue(old=>old && ({notifications:old.notifications.map(row=>
        !row.read_at && (!item || row.id===item.id) ? {...row,read_at:new Date().toISOString()} : row)}));
      changed();
      await entries.refresh(true);
    } catch(failure) {setError(messageOf(failure));}
    finally {lock.current=false;setBusy(false);}
  }
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <View style={[styles.row,{paddingHorizontal:16,paddingTop:8}]}>
      <View style={{flex:1}}><Label title colors={colors}>Notificações</Label></View>
      <Glyph colors={colors} icon="shield-outline" label="Minhas repreensões" onPress={()=>navigate('/minhas-repreensoes')}/>
      <Glyph colors={colors} icon="options-outline" label="Configurar alertas" onPress={()=>navigate('/configuracoes?area=notificacoes')}/>
    </View>
    <Tabs colors={colors} items={['Geral','Mensagens']} value={tab} change={v=>{if(!busy){setTab(v);setError('')}}}/>
    <View style={[styles.wrap,{alignItems:'center',paddingHorizontal:14,justifyContent:'space-between'}]}>
      <Pressable accessibilityRole="switch" accessibilityState={{checked:unreadOnly,disabled:busy}} disabled={busy}
        style={[styles.row,{minHeight:46}]} onPress={()=>{setUnreadOnly(v=>!v);setError('')}}>
        <Ionicons name={unreadOnly?'checkbox':'square-outline'} color={unreadOnly?colors.accent:colors.muted} size={19}/>
        <Text style={{color:colors.fg,fontSize:14}}>Só não lidas</Text>
      </Pressable>
      {unread && <Action colors={colors} icon="checkmark-done" label="Ler todas" disabled={busy||entries.busy}
        onPress={()=>Alert.alert('Marcar todas como lidas?', 'Isso vale para todas as notificações da aba '+tab+'.',[
          {text:'Cancelar',style:'cancel'},{text:'Marcar como lidas',onPress:()=>void mark()}
        ])}/>}
    </View>
    <Status colors={colors} error={error||entries.error} retry={()=>{setError('');void entries.refresh()}}/>
    <Timeline key={section+String(unreadOnly)} style={{flex:1}} data={items} keyExtractor={item=>item.id}
      refreshing={entries.busy && !!entries.value} onRefresh={busy?undefined:()=>void entries.refresh()}
      contentContainerStyle={{paddingBottom:24,paddingHorizontal:12}}
      ListEmptyComponent={<View style={{padding:36,alignItems:'center',gap:12}}>
        {!entries.busy && !entries.error && <Ionicons name={unreadOnly?'checkmark-circle-outline':'notifications-outline'} size={42} color={colors.accent}/>}
        <Status colors={colors} busy={entries.busy} empty={entries.error?undefined:unreadOnly?'Você está em dia.':'Nenhuma notificação por aqui.'}/>
        {unreadOnly && !entries.busy && !entries.error && <Action colors={colors} style={{alignSelf:'center'}} label="Ver todas" onPress={()=>setUnreadOnly(false)}/>}
      </View>}
      renderItem={({item})=>{
        const warning=item.notification_type==='moderation_warning'||item.href==='/minhas-repreensoes';
        const tint=warning?'#e29335':colors.accent;
        const stamp=new Date(item.created_at);
        return <View style={{flexDirection:'row',gap:10,padding:12,paddingRight:6,borderRadius:18,marginBottom:8,
          borderWidth:1,borderColor:warning?tint:colors.border,backgroundColor:item.read_at?colors.bg:colors.surface,...(colors.retro&&!warning?paper:{})}}>
          {item.actor?.username ? <Pressable accessibilityRole="button" accessibilityLabel={'Perfil de '+item.actor.username}
            onPress={()=>navigate('/perfil/'+encodeURIComponent(item.actor!.username!))}><Avatar colors={colors} person={item.actor} size={40}/></Pressable>
            : <View style={{width:40,height:40,borderRadius:20,backgroundColor:colors.bg,alignItems:'center',justifyContent:'center'}}>
              <Ionicons name={warning?'shield-outline':section==='messages'?'chatbubble-outline':'notifications-outline'} size={21} color={tint}/>
            </View>}
          <Pressable accessibilityRole="button" accessibilityHint={item.read_at?'Lida':'Não lida'} style={{flex:1,gap:4}}
            onPress={()=>{
              if (!item.read_at) void mark(item);
              if (item.href) navigate(item.href);
            }}>
            <View style={styles.row}>
              {!item.read_at && <View style={{height:7,width:7,borderRadius:4,backgroundColor:tint}}/>}
              <Text style={{color:colors.muted,fontSize:12}}>{dateOf(item.created_at)}{!isNaN(stamp.getTime())?' · '+stamp.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):''}</Text>
            </View>
            <Text style={{color:colors.fg,fontFamily:'nkoutfit',fontSize:16,lineHeight:21}}>{item.title}</Text>
            {!!item.body && <Label colors={colors} muted>{item.body}</Label>}
          </Pressable>
          {!item.read_at && <Glyph colors={colors} label={'Marcar como lida — '+item.title} icon="close" disabled={busy||entries.busy} onPress={()=>void mark(item)}/>}
        </View>
      }}/>
  </View>
}
