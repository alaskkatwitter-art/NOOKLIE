import {AuthFrame,Button,Entry,look,rose} from './AccessDesign';
import { Alert, Sheets } from './NativeChrome';
import {Editorial} from './NativeEditorial'
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Modal, Pressable, Switch, Text, View } from 'react-native';
import { Action, Field, Label, Page, Status, messageOf, styles, useResource, type Colors, type Navigate } from './NativeUI';
import Ionicons from '@expo/vector-icons/Ionicons';
import { send } from './pilot-api';
import type { Icon } from './NooklieShell';
import { themes,nativePalette,bevel } from './native-themes';

const policies = [
  ['Termos de uso', '/termos'],
  ['Políticas da comunidade', '/politicas'],
  ['Política de privacidade', '/privacidade'],
];

function PolicyLinks({ colors }: { colors: Colors }) {
  const [doc,open]=useState<string>();
  return <View style={styles.wrap}>{policies.map(([label,path])=>
    <Action key={path} colors={colors} label={label} onPress={()=>open(path.slice(1))}/>)}
    <Modal visible={!!doc} onRequestClose={()=>open(undefined)} animationType="slide">
      <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
        <Action colors={colors} label="Fechar" onPress={()=>open(undefined)}/>
        {doc && <Editorial colors={colors} id={doc} query={()=>undefined} navigate={()=>open(undefined)} standalone/>}
      </SafeAreaView>
    </Modal></View>;
}

export function NativePolicyGate({ account, colors, children, onExit }: React.PropsWithChildren<{
  account: string; colors: Colors; onExit: () => void;
}>) {
  const key = 'nooklie:community-terms:v1:' + account;
  const [accepted, setAccepted] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key).then(value => {
      if (active) setAccepted(value === 'accepted');
    }).catch(() => {
      if (active) setAccepted(false);
    });
    return () => { active = false; };
  }, [key]);

  async function accept() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await AsyncStorage.setItem(key, 'accepted');
      setAccepted(true);
    } catch {
      setError('Não foi possível registrar o aceite. Tente novamente.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (accepted) return children;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Sheets colors={colors}/><Page colors={colors}>
    {accepted === undefined ? <Status colors={colors} busy/> : <>
      <Label colors={colors} title>Termos da comunidade</Label>
      <Label colors={colors}>Para participar do Nooklie, leia e aceite os termos de uso e as políticas da comunidade.</Label>
      <PolicyLinks colors={colors}/>
      <Status colors={colors} busy={busy} error={error}/>
      <Action colors={colors} label="Aceitar e continuar" primary disabled={busy} onPress={() => void accept()}/>
      <Action colors={colors} label="Voltar à entrada" disabled={busy} onPress={onExit}/>
    </>}
  </Page></SafeAreaView>;
}

export function NativeRegistration({ colors, recover, back, done,login }: {login:()=>void;
  colors: Colors; recover: boolean; back: () => void; done: (username: string) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newKey, setNewKey] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const enabled = /^[a-z0-9_]{3,30}$/.test(username.trim().toLowerCase()) && password.length >= 8 &&
    password === confirmation && (recover ? Boolean(recoveryKey.trim()) : accepted);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!lock.current && !newKey) back();
      return true;
    });
    return () => subscription.remove();
  }, [back, newKey]);

  async function submit() {
    if (!enabled || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    const name = username.trim().toLowerCase();
    try {
      const result = await send<{ recoveryKey: string }>(recover ? '/api/auth/recover' : '/api/auth/signup', recover
        ? { username: name, recoveryKey: recoveryKey.trim(), newPassword: password }
        : { username: name, password });
      if (!result.recoveryKey) throw new Error('O Nooklie não recebeu a chave de recuperação.');
      setPassword('');
      setConfirmation('');
      setRecoveryKey('');
      setNewKey(result.recoveryKey);
    } catch (failure) { setError(messageOf(failure)); }
    finally { lock.current = false; setBusy(false); }
  }

  if(!recover&&!newKey)return <AuthFrame signup back={back} change={login} busy={busy}>
    <Entry label="Nome de usuário" placeholder="como vão te chamar" value={username} maxLength={30} editable={!busy} onChangeText={setUsername}/>
    {!!username&&!/^[a-z0-9_]{3,30}$/.test(username.trim().toLowerCase())&&<Text style={look.small}>Use de 3 a 30 letras sem acentos, números ou _.</Text>}
    <Entry label="Senha" placeholder="mínimo de 8 caracteres" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} editable={!busy}/>
    <Entry label="Confirme a senha" placeholder="repita sua senha" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} editable={!busy}/>
    {!!confirmation&&password!==confirmation&&<Text style={look.small}>As senhas precisam ser iguais.</Text>}
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted}} disabled={busy} onPress={()=>setAccepted(!accepted)} style={[look.row,{minHeight:44}]}>
      <Ionicons name={accepted?'checkbox':'square-outline'} color={accepted?rose.accent:rose.fg} size={24}/>
      <Text style={[look.small,{flex:1}]}>Li e aceito os termos de uso e as políticas da comunidade.</Text>
    </Pressable>
    <Status colors={colors} busy={busy} error={error}/>
    <Button primary round label="Criar conta" disabled={busy||!enabled} press={()=>void submit()}/>
    <PolicyLinks colors={colors}/>
  </AuthFrame>
  return <Page colors={colors}>
    <Label colors={colors} title>{newKey ? 'Guarde sua chave de recuperação' : recover ? 'Recuperar conta' : 'Criar conta'}</Label>
    {newKey ? <>
      <Label colors={colors}>Guarde esta chave em um lugar seguro. Você vai precisar dela se esquecer sua senha.</Label>
      <Text selectable accessibilityLabel="Nova chave de recuperação" style={{ color: colors.fg, fontSize: 18 }}>{newKey}</Text>
      <Action colors={colors} label="Já guardei a chave" primary onPress={() => done(username.trim().toLowerCase())}/>
    </> : <>
      <Action colors={colors} label="Voltar" icon="arrow-back" disabled={busy} onPress={back}/>
      <Field colors={colors} accessibilityLabel="Nome de usuário" placeholder="Nome de usuário" autoCapitalize="none" autoCorrect={false} maxLength={30} value={username} onChangeText={setUsername} editable={!busy}/>
      {recover && <Field colors={colors} accessibilityLabel="Chave de recuperação" placeholder="Chave de recuperação" autoCapitalize="none" autoCorrect={false} secureTextEntry value={recoveryKey} onChangeText={setRecoveryKey} editable={!busy}/>}
      <Field colors={colors} accessibilityLabel="Nova senha" placeholder="Senha com pelo menos 8 caracteres" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} editable={!busy}/>
      <Field colors={colors} accessibilityLabel="Confirme a senha" placeholder="Confirme a senha" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} editable={!busy}/>
      {!!confirmation && password !== confirmation && <Label colors={colors} muted>As senhas precisam ser iguais.</Label>}
      <Status colors={colors} busy={busy} error={error}/>
      <Action colors={colors} label={recover ? 'Alterar senha' : 'Criar conta'} primary disabled={!enabled || busy} onPress={() => void submit()}/>
    </>}
  </Page>;
}

export function NativeSettings({ appearanceFirst, colors, theme, change, navigate, moodFirst,alertsFirst,expired }: { appearanceFirst?:boolean; alertsFirst?:boolean; moodFirst?:boolean; expired:()=>void;
  colors: Colors; theme: string; change: (theme: string) => void; navigate: Navigate;
}) {
  const access=useResource<{id:string}>('/nookbusiness/access');
  const [expanded,setExpanded]=useState(Boolean(appearanceFirst));
  function row(label:string,icon:Icon,press:()=>void,detail?:string,isExpanded?:boolean) {
    return <Pressable accessibilityRole="button" accessibilityState={isExpanded===undefined ? undefined : {expanded:isExpanded}}
      onPress={press} style={({pressed})=>[styles.row,{paddingVertical:10,minHeight:54,backgroundColor:pressed ? colors.surface : colors.bg}]}>
      <View style={{width:28,alignItems:'center'}}>
        <Ionicons name={icon} size={18} color={colors.accent}/>
      </View>
      <View style={{flex:1}}><Text style={{color:colors.fg,fontWeight:'700'}}>{label}</Text>
        {!!detail && <Text style={{color:colors.muted,fontSize:12,marginTop:3}}>{detail}</Text>}</View>
      <Ionicons name={isExpanded===undefined ? 'chevron-forward' : isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted}/>
    </Pressable>;
  }
  const prefs=useResource<Privacy>('/api/profile/privacy')
  const bio=useResource<{age:number|null;mood:string}>('/api/auth/account/preferences')
  const [age,A]=useState<string>(),[mood,M]=useState<string>(),[password,P]=useState(false)
  const [current,C]=useState(''),[next,N]=useState(''),[confirm,F]=useState('')
  const [busy,B]=useState(false),[notice,S]=useState('')
  async function run(fn:()=>Promise<void>){
    if(busy)return
    B(true);S('')
    try{await fn()}catch(e){Alert.alert('Configurações',messageOf(e))}finally{B(false)}
  }
  function toggle(key:keyof Privacy){
    const value=!!prefs.value?.[key]
    return <View key={key} style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:52,paddingVertical:6}}>
      <Text style={{flex:1,color:colors.fg,fontWeight:'600'}}>{privacyLabels[key]}</Text>
      <Switch accessibilityLabel={privacyLabels[key]} trackColor={{true:colors.accent,false:colors.border}} disabled={busy||!prefs.value} value={value}
        onValueChange={v=>void run(async()=>{await send('/api/profile/privacy',{[key]:v},'PUT');prefs.setValue(old=>old&&{...old,[key]:v})})}/>
    </View>
  }
  function section(title:string,icon:Icon,children:React.ReactNode,danger=false){
    const ink=danger?'#db515d':colors.accent
    return <View style={{borderTopWidth:0.6,borderColor:colors.border,paddingTop:10}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:9,minHeight:36}}>
        <Ionicons name={icon} size={18} color={ink}/>
        <Text accessibilityRole="header" style={{flex:1,fontWeight:'700',fontSize:16,color:ink}}>{title}</Text>
      </View>
      {children}
    </View>
  }
  const ageValue=age??String(bio.value?.age??'')
  const moodValue=mood??bio.value?.mood??''
  const alerts=section('Notificações','notifications-outline',<>{toggle('chapter_notifications')}{toggle('social_notifications')}</>)
  const moodPanel=section('Idade e mood','happy-outline',<View style={{padding:14,gap:10}}>
    <Status colors={colors} busy={bio.busy} error={bio.error} retry={()=>void bio.refresh()}/>
    <Label colors={colors}>Idade (opcional, só você vê)</Label>
    <Field colors={colors} accessibilityLabel="Idade" keyboardType="number-pad" value={ageValue} editable={!!bio.value&&!busy} onChangeText={v=>A(v.replace(/[^0-9]/g,''))} maxLength={3}/>
    <Label colors={colors}>Meu mood (visível no seu perfil)</Label>
    <Field colors={colors} accessibilityLabel="Meu mood" value={moodValue} editable={!!bio.value&&!busy} onChangeText={M} maxLength={80}/>
    <Action colors={colors} primary label="Salvar idade e mood" disabled={!bio.value||busy} onPress={()=>void run(async()=>{
      if(ageValue&&(Number(ageValue)<1||Number(ageValue)>120))throw Error('Digite uma idade entre 1 e 120.')
      const result=await send<{mood:string}>('/api/auth/account/preferences',{age:ageValue?Number(ageValue):null,mood:moodValue},'PATCH')
      M(result.mood||'');S('Idade e mood salvos.')
    })}/>
    {!!notice&&<Label colors={colors}>{notice}</Label>}
  </View>)
  const appearance=section('Aparência','color-palette-outline',<>
      {row('Tema do aplicativo','contrast-outline',()=>setExpanded(!expanded),themes.find(item=>item.id===theme)?.label,expanded)}
      {expanded&&<View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',padding:10,gap:10}}>{themes.map(t=>{
        const palette=nativePalette(t.id)
        if(palette.retro) return <Pressable key={t.id} accessibilityRole="button" accessibilityLabel="Nooklie.exe"
          accessibilityState={{selected:theme===t.id}} onPress={()=>change(t.id)}
          style={({pressed})=>[bevel(pressed || theme===t.id),{width:'100%',backgroundColor:palette.surface,padding:5}]}>
          <View style={[styles.row,{backgroundColor:palette.accent,paddingHorizontal:10,minHeight:44}]}>
            <Ionicons name="cloud" color="#ff78b9" size={22}/>
            <Text style={{flex:1,color:'#fff',fontFamily:'monospace',fontWeight:'bold',fontSize:16}}>Nooklie.exe</Text>
            <Ionicons name={theme===t.id?'checkmark-circle':'desktop-outline'} color="#fff" size={21}/>
          </View>
        </Pressable>
        return <Pressable key={t.id} accessibilityRole="button" accessibilityState={{selected:theme===t.id}} onPress={()=>change(t.id)} style={{width:'47%',borderRadius:12,borderWidth:2,borderColor:theme===t.id?colors.accent:colors.border,backgroundColor:palette.bg,padding:12,gap:8}}>
          <View style={{flexDirection:'row',gap:4}}>{[palette.accent,palette.surface,palette.fg].map((v,i)=><View key={i} style={{backgroundColor:v,width:20,height:20,borderRadius:10}}/>)}</View>
          <Text style={{color:palette.fg,fontWeight:'700'}}>{t.label}</Text>
        </Pressable>})}</View>}
    </>);
  return <Page colors={colors}>
    <Label colors={colors} title>Configurações</Label>
    {appearanceFirst&&appearance}
    {alertsFirst&&alerts}
    {moodFirst&&moodPanel}
    {section('Minha conta','person-outline',<>
      {row('Personalizar perfil','create-outline',()=>navigate('/configuracoes/perfil'),'Fotos, temas, cabeçalho e música')}
      {!!access.value?.id&&row('NookBusiness','sparkles-outline',()=>navigate('/nookbusiness'))}
      {row('Alterar senha','key-outline',()=>{P(!password);C('');N('');F('')},undefined,password)}
      {password&&<View style={{padding:14,gap:10}}>
        <Field colors={colors} secureTextEntry autoCapitalize="none" placeholder="Senha atual" value={current} onChangeText={C} maxLength={1024}/>
        <Field colors={colors} secureTextEntry autoCapitalize="none" placeholder="Nova senha" value={next} onChangeText={N} maxLength={72}/>
        <Field colors={colors} secureTextEntry autoCapitalize="none" placeholder="Confirme a nova senha" value={confirm} onChangeText={F} maxLength={72}/>
        <Action colors={colors} label="Salvar nova senha" disabled={busy||!current||!next||!confirm} onPress={()=>void run(async()=>{
          if(next.length<8||next!==confirm)throw Error('Confira a confirmação e use ao menos 8 caracteres.')
          const r=await send<{changed:boolean}>('/api/auth/account/password',{currentPassword:current,newPassword:next},'PATCH')
          if(!r.changed)throw Error('Não foi possível alterar a senha.')
          expired()
        })}/>
      </View>}
      {row('Conexões e convites','people-outline',()=>navigate('/conexoes'))}
    </>)}
    <Status colors={colors} busy={prefs.busy} error={prefs.error} retry={()=>void prefs.refresh()}/>
    {!alertsFirst&&alerts}
    {!appearanceFirst&&appearance}
    {section('Feed','newspaper-outline',<>
      {row('Palavras silenciadas','volume-mute-outline',()=>navigate('/configuracoes/palavras-silenciadas'))}
      {row('Fandoms favoritos','heart-outline',()=>navigate('/preferencias'))}
      {row('Preferências de conteúdo','options-outline',()=>navigate('/configuracoes/conteudo'),'Filtro de fanfics com IA')}
    </>)}
    {section('Privacidade','lock-closed-outline',<>{toggle('is_private')}{toggle('reposts_private')}{row('Minhas repreensões','shield-outline',()=>navigate('/minhas-repreensoes'))}</>)}
    {section('Vídeos','play-circle-outline',toggle('video_autoplay'))}
    {!moodFirst&&moodPanel}
    {section('Ajuda e termos','help-circle-outline',<>{row('Central de ajuda','help-buoy-outline',()=>navigate('/ajuda'))}<View style={{padding:10}}><PolicyLinks colors={colors}/></View></>)}
    {section('Zona de perigo','warning-outline',row('Excluir conta','trash-outline',()=>navigate('/configuracoes/excluir-conta')),true)}
  </Page>
}

type Privacy = { video_autoplay:boolean; is_private: boolean; social_notifications: boolean; chapter_notifications: boolean; reposts_private: boolean };
const privacyLabels: Record<keyof Privacy, string> = {
  video_autoplay:"Reprodução automática de vídeos",is_private: 'Perfil privado',
  social_notifications: 'Notificações de interações',
  chapter_notifications: 'Notificações de capítulos',
  reposts_private: 'Republicações privadas',
};

export function NativeContentSettings({ colors }: { colors: Colors }) {
  const content = useResource<{ accountId: string; hideAiFanfiction: boolean }>('/api/reader/content-preferences');
  const privacy = useResource<Privacy>('/api/profile/privacy');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function save(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    try { await task(); }
    catch (failure) { setError(messageOf(failure)); }
    finally { lock.current = false; setSaving(false); }
  }
  function setting(label: string, value: boolean, update: (checked: boolean) => void) {
    return <View key={label} style={[styles.row, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }}><Label colors={colors}>{label}</Label></View>
      <Switch accessibilityLabel={label} value={value} onValueChange={update} disabled={saving}/>
    </View>;
  }
  const filter = content.value;
  return <Page colors={colors}>
    <Label colors={colors} title>Conteúdo e privacidade</Label>
    <Status colors={colors} busy={content.busy} error={content.error} retry={() => void content.refresh()}/>
    {filter && setting('Ocultar fanfics feitas com IA', filter.hideAiFanfiction, hideAiFanfiction => void save(async () => {
      const result = await send<{ hideAiFanfiction: boolean }>('/api/reader/content-preferences', { accountId: filter.accountId, hideAiFanfiction }, 'PUT');
      content.setValue({ ...filter, ...result });
    }))}
    <Status colors={colors} busy={privacy.busy} error={privacy.error} retry={() => void privacy.refresh()}/>
    {privacy.value && (Object.keys(privacyLabels) as (keyof Privacy)[]).map(key =>
      setting(privacyLabels[key], Boolean(privacy.value?.[key]), value => void save(async () => {
        await send('/api/profile/privacy', { [key]: value }, 'PUT');
        privacy.setValue(previous => previous && { ...previous, [key]: value });
      })))}
    <Status colors={colors} busy={saving} error={error}/>
  </Page>;
}

export function NativeDeleteAccount({ colors, onDeleted }: { colors: Colors; onDeleted: () => void }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function submit() {
    if (lock.current || !password || confirmation !== 'EXCLUIR') return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await send<{ deleted: boolean }>('/api/auth/account', { password, confirmation }, 'DELETE');
      if (result.deleted !== true) throw new Error('Não foi possível confirmar a exclusão.');
      setPassword('');
      onDeleted();
    } catch (failure) { setError(messageOf(failure)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Page colors={colors}>
    <Label colors={colors} title>Excluir conta</Label>
    <Label colors={colors}>A exclusão encerra permanentemente o acesso à conta. Alguns registros podem permanecer armazenados. Confirme sua senha e digite EXCLUIR para continuar.</Label>
    <Field colors={colors} accessibilityLabel="Senha atual" placeholder="Senha atual" secureTextEntry autoComplete="current-password" editable={!busy} value={password} onChangeText={setPassword}/>
    <Field colors={colors} accessibilityLabel="Confirmação de exclusão" placeholder="EXCLUIR" autoCapitalize="characters" editable={!busy} value={confirmation} onChangeText={setConfirmation}/>
    <Status colors={colors} busy={busy} error={error}/>
    <Action colors={colors} label="Excluir minha conta" icon="trash-outline" disabled={busy || !password || confirmation !== 'EXCLUIR'} onPress={() => {
      Alert.alert('Excluir sua conta?', 'A exclusão é permanente.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir conta', style: 'destructive', onPress: () => void submit() },
      ]);
    }}/>
  </Page>;
}

export function NativeMutedWords({ colors, words, save }: {
  colors: Colors; words: string[]; save: (words: string[]) => Promise<void>;
}) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const word = input.trim().replace(/\s+/g, ' ');
  async function update(next: string[], clear = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await save(next);
      if (clear) setInput('');
    } catch { setError('Não foi possível salvar suas palavras silenciadas.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const alreadyMuted = words.some(item => normalizeMutedText(item) === normalizeMutedText(word));
  function add() {
    if (word && !alreadyMuted && words.length < 100) void update([...words, word], true);
  }
  return <Page colors={colors}>
    <Label colors={colors} title>Silenciar palavras no feed</Label>
    <Label colors={colors} muted>Publicações do feed com essas palavras ou frases ficam ocultas neste aparelho.</Label>
    <Field colors={colors} accessibilityLabel="Palavra ou frase" placeholder="Palavra ou frase" value={input} onChangeText={setInput} maxLength={80} editable={!busy} onSubmitEditing={add}/>
    <Action colors={colors} label="Silenciar" primary disabled={busy || !word || alreadyMuted || words.length >= 100} onPress={add}/>
    {words.length >= 100 && <Label colors={colors} muted>Remova um termo para adicionar outro.</Label>}
    {alreadyMuted && <Label colors={colors} muted>Este termo já está silenciado.</Label>}
    <Status colors={colors} error={error}/>
    {words.map(item => <Action key={item} colors={colors} label={`Remover “${item}”`} icon="close-outline"
      disabled={busy} onPress={() => void update(words.filter(word => word !== item))}/>)}
  </Page>;
}

export function normalizeMutedText(text: string) {
  return text.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
}
