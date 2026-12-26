import {Editorial} from './NativeEditorial'
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Modal, Pressable, Switch, Text, View } from 'react-native';
import { Action, Field, Label, Page, Status, messageOf, styles, useResource, type Colors, type Navigate } from './NativeUI';
import Ionicons from '@expo/vector-icons/Ionicons';
import { send } from './pilot-api';
import type { Icon } from './NooklieShell';
import { themes } from './native-themes';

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
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Page colors={colors}>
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

export function NativeRegistration({ colors, recover, back, done }: {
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
      {!recover && <>
        <PolicyLinks colors={colors}/>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}><Label colors={colors}>Li e aceito os termos de uso e as políticas da comunidade.</Label></View>
          <Switch accessibilityLabel="Aceitar termos e políticas" value={accepted} onValueChange={setAccepted} disabled={busy}/>
        </View>
      </>}
      <Status colors={colors} busy={busy} error={error}/>
      <Action colors={colors} label={recover ? 'Alterar senha' : 'Criar conta'} primary disabled={!enabled || busy} onPress={() => void submit()}/>
    </>}
  </Page>;
}

export function NativeSettings({ colors, theme, change, navigate }: {
  colors: Colors; theme: string; change: (theme: string) => void; navigate: Navigate;
}) {
  const access=useResource<{id:string}>('/nookbusiness/access');
  const [expanded,setExpanded]=useState(false);
  function row(label:string,icon:Icon,press:()=>void,detail?:string,isExpanded?:boolean) {
    return <Pressable accessibilityRole="button" accessibilityState={isExpanded===undefined ? undefined : {expanded:isExpanded}}
      onPress={press} style={({pressed})=>[styles.row,{padding:14,minHeight:58,borderRadius:12,backgroundColor:pressed ? colors.bg : colors.surface}]}>
      <View style={{width:34,height:34,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:colors.accent+'17'}}>
        <Ionicons name={icon} size={18} color={colors.accent}/>
      </View>
      <View style={{flex:1}}><Text style={{color:colors.fg,fontWeight:'700'}}>{label}</Text>
        {!!detail && <Text style={{color:colors.muted,fontSize:12,marginTop:3}}>{detail}</Text>}</View>
      <Ionicons name={isExpanded===undefined ? 'chevron-forward' : isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted}/>
    </Pressable>;
  }
  const group=[styles.card,{borderColor:colors.border,backgroundColor:colors.surface,padding:4,gap:0}];
  return <Page colors={colors}>
    <Label colors={colors} title>Configurações</Label>
    <Label colors={colors}>Sua conta</Label>
    <View style={group}>
      {!!access.value?.id && row('NookBusiness','sparkles-outline',()=>navigate('/nookbusiness'))}
      {row('Minhas repreensões','shield-outline',()=>navigate('/minhas-repreensoes'))}
      {row('Conexões e convites','people-outline',()=>navigate('/conexoes'))}
      {row('Personalizar perfil','person-outline',()=>navigate('/configuracoes/perfil'),'Fotos, temas, cabeçalho e música')}
      {row('Fandoms favoritos','heart-outline',()=>navigate('/preferencias'),'Preferências de leitura')}
    </View>
    <Label colors={colors}>Privacidade e conteúdo</Label>
    <View style={group}>
      {row('Privacidade e notificações','shield-outline',()=>navigate('/configuracoes/conteudo'),'Visibilidade do perfil, notificações e filtro de IA')}
      {row('Palavras silenciadas','volume-mute-outline',()=>navigate('/configuracoes/palavras-silenciadas'),'Filtrar publicações neste aparelho')}
    </View>
    <Label colors={colors}>Aparência</Label>
    <View style={group}>
      {row('Tema do aplicativo','color-palette-outline',()=>setExpanded(value=>!value),themes.find(item=>item.id===theme)?.label,expanded)}
      {expanded && <View style={[styles.wrap,{padding:10}]}>{themes.map(item=><Action key={item.id} colors={colors}
        label={item.label} primary={theme===item.id} onPress={()=>change(item.id)}/>)}</View>}
    </View>
    <Label colors={colors}>Ajuda e termos</Label>
    <View style={group}>
      {row('Central de ajuda','help-circle-outline',()=>navigate('/ajuda'))}
      <View style={{padding:10}}><PolicyLinks colors={colors}/></View>
    </View>
    <View style={group}>{row('Excluir conta','trash-outline',()=>navigate('/configuracoes/excluir-conta'))}</View>
  </Page>;
}

type Privacy = { is_private: boolean; social_notifications: boolean; chapter_notifications: boolean; reposts_private: boolean };
const privacyLabels: Record<keyof Privacy, string> = {
  is_private: 'Perfil privado',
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
