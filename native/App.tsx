import {rose} from './AccessDesign';
import {send as saveRequest} from './pilot-api';
import { Alert, Chrome, Sheets } from './NativeChrome';
import {Home,History,Team,Agreement,Donations,Guides} from './NativeHome'
import {Requests,Invites,Video,Join,Support,Jobs,Challenges,Characters,Services,Beta,Entre} from './NativeCommunity'
import {Editorial,Connections} from './NativeEditorial'
import {Business} from './NativeBusiness'
import {Labs,Room} from './NativeLabs'
import {Care} from './NativeCare'
import type {Props} from './CommunityUI'
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Keyboard, PanResponder, Pressable, StatusBar, Text, View } from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import { NativeLibrary } from './NativeLibrary';
import { NooklieAccountMenu, NooklieDock, NooklieDrawer, NooklieTopBar, NativeDirectory } from './NooklieShell';
import { PilotConnectionError, PilotError, loadPilot, pilotRequest } from './pilot-api';

import { SignInScreen, WelcomeScreen } from './WelcomeAccess';
import { NativeClubs, NativeWriting } from './NativeSections';
import { PostImageViewer, type PostImage } from './PostImageViewer';
import { enableDeviceNotices, nooklieDevice } from './nooklie-device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeFeed, NativePost } from './NativeFeed';
import { NativeConversation, NativeInbox, NativeNewChat, NativeNotices } from './NativeChat';
import { NativeCalendar } from './NativeCalendar';
import { NativeExplore, NativeFandoms, NativeFavoriteFandoms, NativeProfile } from './NativeDiscovery';
import { NativeChapterEditor, NativeCreateStory, NativeManageStory, NativeMyStories } from './NativeWritingFlow';
import {NookMe, Cast} from './PrivateWriting';
import {Studio} from './ProfileStudio';
import { NativeDocs, NativeDocument } from './NativeDocs';
import { NativeHelp, NativeNews, NativeReadingLists, NativeReviewEditor, NativeReviews, NativeSavedPosts, NativeSavedReplies } from './NativeExtras';
import { Action, Label, Page, Status, useResource } from './NativeUI';
import { NativeAdmin, NativeModeration, NativeTeamWork, type StaffAccess } from './NativeStaff';
import { MotionIn } from './NativeMotion';
import { nativePalette } from './native-themes';
import { NativeContentSettings, NativeDeleteAccount, NativeMutedWords, NativePolicyGate, NativeRegistration, NativeSettings } from './NativeAccount';

type Profile = {
  id?: string;
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
};

type PilotSession = { user: Profile };

function displayName(profile?: Profile | null) {
  return profile?.display_name || profile?.username;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ocorreu um erro. Tente novamente.';
}

const communityScreens: Record<string,React.ComponentType<Props>> = {inicio:Home,'minhas-repreensoes':History,doacoes:Donations,'leitura-beta':Beta,'desafios':Challenges,'designers-e-servicos':Services,'conexoes':Connections,'entre-nooks':Entre,'personagens':Characters,'nookroom':Room,'labs':Labs,'oportunidades':Jobs,'ouvidoria':Support,'medidas-de-imagens':Editorial,'sobre':Editorial,'politicas':Editorial,'termos':Editorial,'privacidade':Editorial,'solicitacoes':Requests,'convites':Invites,'video':Video,'nookbusiness':Business};
const rootPaths = new Set(['/feed','/explorar','/biblioteca','/chat','/escrever']);
const themeKey = 'nooklie:android-theme';

function route(value: string) {
  if (value.length>2048 || /[\\\s]/.test(value)) return null;
  try {
    const url = new URL(value,'https://nooklie.app');
    if (url.origin!=='https://nooklie.app' || url.username || url.password) return null;
    return url.pathname + url.search;
  } catch { return null; }
}

function ChapterRoute({ reading,id, colors, back, onExit, queue, navigate }: {
  reading:(v:boolean)=>void;id:string;colors:ReturnType<typeof nativePalette>;navigate:(path:string)=>void;back:()=>void;onExit:(message:string)=>void;queue:React.RefObject<Promise<void>>;
}) {
  const result=useResource<{chapter:{story_id:string}}>(id ? '/api/chapters/'+encodeURIComponent(id) : null);
  if (result.value?.chapter?.story_id) return <NativeLibrary reading={reading} key={id} colors={colors} onBack={back} onExit={onExit}
    navigate={navigate} initialStory={result.value.chapter.story_id} initialChapter={id} queue={queue}/>;
  return <Page colors={colors}><Label colors={colors}>{result.busy?'Abrindo capítulo…':result.error||'Capítulo indisponível.'}</Label>
    {!result.busy&&<><Action colors={colors} primary label="Tentar novamente" onPress={()=>void result.refresh()}/>
    <Action colors={colors} label="Voltar" onPress={back}/></>}</Page>;
}

function decodePart(value:string) {
  try {return decodeURIComponent(value);} catch {return undefined;}
}

function PilotHome({ session, onExit, saveStory }: { saveStory?:string;session: PilotSession; onExit: (message: string) => void }) {
  const [reading,setReading]=useState(false);
  const [theme,setTheme] = useState('dark');
  const themeRevision=useRef(0);
  const themeWrites=useRef(Promise.resolve());
  const [mutedWords,setMutedWords] = useState<string[]>([]);
  const mutedKey = 'nooklie:muted-feed:' + (session.user.id || session.user.username || '');
  const colors = nativePalette(theme);
  const [logoutError,setLogoutError] = useState('');
  const [stack,setStack] = useState(()=>saveStory?['/feed','/historia/'+saveStory]:['/feed']);
  const handledSave=useRef(false);
  useEffect(()=>{
    if(!saveStory||handledSave.current)return;
    handledSave.current=true;
    void saveRequest('/api/library',{story_id:saveStory}).then(()=>Alert.alert('História salva na Biblioteca.')).catch(()=>Alert.alert('Não foi possível salvar.','Tente novamente no resumo da obra.'));
  },[saveStory]);
  const [drawer,setDrawer] = useState(false);
  const [unread,setUnread] = useState(0);
  const [noticeRevision,setNoticeRevision] = useState(0);
  const [accountMenu,setAccountMenu] = useState(false);
  const openDrawer = React.useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      // PanResponder sets x0 only after the view becomes responder.
      const startX = gesture.moveX - gesture.dx;
      return gesture.numberActiveTouches===1 && startX>=14 && startX<=46 &&
        gesture.dx>18 && gesture.dx>Math.abs(gesture.dy)*1.65;
    },
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx>32 && gesture.dx>Math.abs(gesture.dy)*1.3) {Keyboard.dismiss();setDrawer(true);}
    },
  }),[]);
  const [image,setImage] = useState<PostImage | null>(null);
  const readingSaves = useRef(Promise.resolve());
  const writing = useRef(false);
  const loggingOut = useRef(false);
  const navigation = useRef<(path:string)=>void>(()=>{});
  const current = stack[stack.length-1];
  const url = new URL('https://nooklie.app'+current);
  const activePath = url.pathname;
  const query = (name:string) => url.searchParams.get(name) || undefined;
  const [, section, piece, third] = activePath.split('/');
  const id = piece ? decodePart(piece) : undefined;
  const name = displayName(session.user);

  function leaveDraft(proceed:()=>void) {
    if (!writing.current) {
      proceed();
      return;
    }
    Alert.alert('Alterações ainda não salvas', section==='editar-historia'?'Se sair agora, você perderá as alterações da obra.':'Aguarde o salvamento ou saia sem manter as últimas alterações neste documento.', [
      {text:'Continuar editando',style:'cancel'},
      {text:section==='editar-historia'?'Descartar e sair':'Sair do documento',style:'destructive',onPress:()=>{
        writing.current=false;
        proceed();
      }},
    ]);
  }

  function navigate(destination: string) {
    let path = route(destination);
    if(path==='/excluir-conta') path='/configuracoes/excluir-conta';
    if(path==='/chat/auditoria') path='/moderacao';
    if(path==='/designers-e-servicos?tab=beta') path='/leitura-beta';
    if(path?.startsWith('/convite/')) path='/perfil/'+path.split('/')[2];
    setDrawer(false);
    if (!path) return;
    const target = path==='/' ? '/feed' : path;
    if (target===current) return;
    leaveDraft(()=>{
      setDrawer(false);setLogoutError('');
      setStack(old=>{
        if (old.at(-1)===target) return old;
        if (rootPaths.has(target)) return target==='/feed' ? [target] : ['/feed',target];
        const existing = old.lastIndexOf(target);
        return existing===-1 ? [...old,target] : old.slice(0,existing+1);
      });
    });
  }
  navigation.current = navigate;

  function goBack() {
    if (stack.length<2) return false;
    leaveDraft(()=>setStack(old=>old.length>1 ? old.slice(0,-1) : old));
    return true;
  }

  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(themeKey).then(value=>{if(active && value && !themeRevision.current) setTheme(value);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(mutedKey).then(value => {
      const words: unknown = value && JSON.parse(value);
      if (active && Array.isArray(words)) setMutedWords(words.filter((item): item is string =>
        typeof item === 'string' && item.trim().length > 0 && item.length <= 80).slice(0, 100));
    }).catch(() => {});
    return () => { active = false; };
  }, [mutedKey]);

  async function saveMutedWords(words: string[]) {
    await AsyncStorage.setItem(mutedKey, JSON.stringify(words));
    setMutedWords(words);
  }

  function changeTheme(value:string) {
    setTheme(value);
    const revision=++themeRevision.current;
    themeWrites.current=themeWrites.current.then(()=>AsyncStorage.setItem(themeKey,value)).catch(()=>{
      if(themeRevision.current===revision) Alert.alert('Tema aplicado','Não foi possível salvar o tema neste aparelho. Selecione novamente para tentar salvar.');
    });
  }

  useEffect(()=>{
    if (drawer || accountMenu || activePath==='/biblioteca' || ['historia','ler','capitulo-publicado'].includes(section) || (section==='capitulo' && !query('historia'))) return;
    const listener=BackHandler.addEventListener('hardwareBackPress',goBack);
    return ()=>listener.remove();
  },[stack.length,activePath,section,drawer,accountMenu]);

  useEffect(()=>{
    let active = true;
    let pending = false;
    let lastUnread: number | undefined;
    async function refresh() {
      if (pending || AppState.currentState!=='active') return;
      pending = true;
      try {
        const path = await nooklieDevice?.takeNoticePath().catch(()=>null);
        if (active && typeof path==='string') navigation.current(path);
        const response = await pilotRequest('/api/notifications?summary=1',{timeoutMs:10000});
        if (response.status===401 && active && !loggingOut.current) {
          await nooklieDevice?.clearNotices().catch(()=>{});
          onExit('Sua sessão expirou. Entre novamente.');
          return;
        }
        if (!response.ok) return;
        const data = await response.json();
        if (active && Number.isFinite(data.unread_count)) {
          const count = Math.max(0,Math.floor(data.unread_count));
          setUnread(count);
          if (lastUnread !== undefined && count !== lastUnread) void nooklieDevice?.scheduleNotices().catch(()=>{});
          lastUnread = count;
        }
      } catch {
        // Keep the previous badge while offline.
      } finally { pending = false; }
    }
    void refresh();
    const timer = setInterval(()=>void refresh(),12000);
    const change = AppState.addEventListener('change',state=>{
      if (state!=='active') return;
      void refresh();
      void nooklieDevice?.scheduleNotices().catch(()=>{});
    });
    void enableDeviceNotices().catch(()=>{});
    return ()=>{active=false;clearInterval(timer);change.remove();};
  },[]);

  useEffect(()=>{
    if (activePath!=='/notificacoes') return;
    const timer=setTimeout(()=>{
      void pilotRequest('/api/notifications?summary=1').then(async response=>{
        if (!response.ok) return;
        const data=await response.json();
        if (Number.isFinite(data.unread_count)) setUnread(Math.max(0,Math.floor(data.unread_count)));
        await nooklieDevice?.scheduleNotices();
      }).catch(()=>{});
    },2200);
    return ()=>clearTimeout(timer);
  },[activePath,noticeRevision]);

  async function logout() {
    if (loggingOut.current) return;
    loggingOut.current=true;
    setLogoutError('');
    try {
      const response = await pilotRequest('/api/auth/logout',{method:'POST'});
      if (!response.ok && response.status!==401) throw new Error();
      await nooklieDevice?.clearNotices().catch(()=>{});
      onExit('');
    } catch {
      setLogoutError('Não foi possível encerrar a sessão. Tente novamente.');
    } finally { loggingOut.current=false; }
  }

  const staffAccess = useResource<StaffAccess>('/api/admin/access?native=1');
  const staff = staffAccess.value ?? {};
  const staffScreen = section==='admin' || section==='moderacao' || activePath==='/equipe/central' || activePath==='/equipe/documentos';
  const thread = activePath==='/chat' && query('thread');
  const needsBack = !rootPaths.has(activePath) || (activePath==='/feed' && Boolean(query('post')));
  const profileName = (section==='perfil' ? id : undefined) ?? session.user.username ?? '';
  const bookId = section==='historia' && !third ? id : undefined;
  const post = query('post');
  const Extra=Object.hasOwn(communityScreens,section)?communityScreens[section]:undefined;
  const props={colors,navigate,id,query};
  let screen: React.ReactNode;
  if(activePath==='/equipe'||activePath==='/oportunidades/cargos') screen=<Team {...props}/>;
  else if(activePath==='/admin/termo-de-nomeacao' && staff.allowed && staff.applications_view) screen=<Agreement {...props}/>;
  else if(Extra) screen=<Extra key={current} {...props} id={Extra===Editorial?section:id}/>;
  else if(section==='chat' && id==='convite' && third) screen=<Join key={current} {...props} id={decodePart(third)}/>;
  else if (activePath==='/feed') screen = post
    ? <NativePost key={current} id={post} colors={colors} navigate={navigate} openImage={setImage}/>
    : <NativeFeed key={current} colors={colors} navigate={navigate} account={session.user} mutedWords={mutedWords} club={query('clube')}
        search={query('buscar')==='1'} following={query('scope')==='following'} openImage={setImage}/>;
  else if (activePath==='/explorar' || (section==='tag' && id)) screen = <NativeExplore key={current} colors={colors} navigate={navigate} initialSearch={query('q')} fandom={query('fandom')} tag={section==='tag' ? id : undefined}/>;
  else if (activePath==='/biblioteca' || bookId) screen = <NativeLibrary reading={setReading} key={current} colors={colors} account={session.user.id || session.user.username} onExit={onExit}
    onBack={goBack} navigate={navigate} queue={readingSaves} initialStory={bookId}/>;
  else if ((section==='ler' || section==='capitulo-publicado' || section==='capitulo' && !query('historia')) && id) screen = <ChapterRoute reading={setReading} key={current} id={id} colors={colors} navigate={navigate} back={goBack} onExit={onExit} queue={readingSaves}/>;
  else if (staffScreen && (staffAccess.busy || staffAccess.error)) screen = <Page colors={colors}>
    <Status colors={colors} busy={staffAccess.busy} error={staffAccess.error} retry={()=>void staffAccess.refresh()}/></Page>;
  else if (section==='admin' && staff.allowed) screen = <NativeAdmin colors={colors} navigate={navigate} access={staff}/>;
  else if(activePath==='/moderacao/nookcare' && staff.moderation_allowed) screen=<Care {...props}/>;
  else if (section==='moderacao' && staff.moderation_allowed) screen = <NativeModeration key={current} reprimands={id==='repreensoes'} colors={colors} navigate={navigate} access={staff}/>;
  else if(activePath==='/equipe/documentos' && staff.workspace_allowed) screen=<Guides {...props}/>;
  else if (activePath==='/equipe/central' && staff.workspace_allowed) screen = <NativeTeamWork key={current} colors={colors} navigate={navigate}
    area={query('area')} item={query('item')}/>;
  else if (staffScreen) screen = <Page colors={colors}><Label colors={colors} title>Acesso restrito à equipe</Label></Page>;
  else if (activePath==='/clubes') screen = <NativeClubs colors={colors} navigate={navigate}/>;
  else if (activePath==='/chat') screen = thread
    ? <NativeConversation key={thread} colors={colors} id={thread} back={()=>navigate('/chat')}/>
    : <NativeInbox colors={colors} navigate={navigate}/>;
  else if (activePath==='/chat/novo') screen = <NativeNewChat colors={colors} navigate={navigate}/>;
  else if (activePath==='/notificacoes') screen = <MotionIn y={-34} style={{flex:1}}><NativeNotices colors={colors} navigate={navigate} changed={()=>setNoticeRevision(value=>value+1)}/></MotionIn>;
  else if (activePath==='/comunidade' || activePath==='/informacoes') screen=<NativeDirectory colors={colors} navigate={navigate} section={activePath==='/comunidade' ? 'Comunidade' : 'Informações'}/>;
  else if (activePath==='/escrever') screen = <NativeWriting colors={colors} navigate={navigate}/>;
  else if(section==='nookme') screen=<NookMe key={current} colors={colors} navigate={navigate} id={id} writing={writing}/>;
  else if(section==='nookcast') screen=<Cast key={current} colors={colors} navigate={navigate} id={id??query('id')} tab={query('tab')} offset={Number(query('offset'))||0}/>;
  else if(section==='nookstudio') screen=<Studio colors={colors} navigate={navigate}/>;
  else if (activePath==='/criar') screen = <NativeCreateStory key={current} au={query('au')==='1'} colors={colors} navigate={navigate}/>;
  else if (activePath==='/minhas-historias') screen = <NativeMyStories colors={colors} navigate={navigate}/>;
  else if (section==='editar-historia' && id) screen = <NativeManageStory writing={writing} key={current} id={id} colors={colors} navigate={navigate}/>;
  else if (section==='historia' && id && third==='novo-capitulo') screen = <NativeChapterEditor key={current} story={id} colors={colors} navigate={navigate}/>;
  else if (section==='capitulo' && id && query('historia')) screen = <NativeChapterEditor au={query("au")==="1"} key={current} story={query('historia')!}
    id={id==='novo' ? undefined : id} colors={colors} navigate={navigate}/>;
  else if ((section==='perfil' || activePath==='/configuracoes/perfil') && profileName) screen = <NativeProfile key={current} back={()=>{if(!goBack()) navigate('/feed');}} openImage={setImage} startEditing={query('editar')==='1' || activePath==='/configuracoes/perfil'} colors={colors} navigate={navigate} self={session.user} username={profileName}/>;
  else if (activePath==='/configuracoes') screen = <NativeSettings appearanceFirst={query('area')==='aparencia'} alertsFirst={query('area')==='notificacoes'} moodFirst={query('area')==='mood'} expired={()=>onExit('Senha alterada. Entre com a nova senha.')} colors={colors} theme={theme} change={changeTheme} navigate={navigate}/>;
  else if (activePath==='/configuracoes/conteudo') screen = <NativeContentSettings colors={colors}/>;
  else if (activePath==='/configuracoes/palavras-silenciadas') screen = <NativeMutedWords colors={colors} words={mutedWords} save={saveMutedWords}/>;
  else if (activePath==='/configuracoes/excluir-conta') screen = <NativeDeleteAccount colors={colors} onDeleted={()=>{
    void nooklieDevice?.clearNotices().catch(()=>{});
    onExit('Sua conta foi excluída.');
  }}/>;
  else if (activePath==='/calendario' || section==='eventos') screen = <NativeCalendar colors={colors} navigate={navigate} eventsFirst={section==='eventos'}/>;
  else if (activePath==='/preferencias') screen = <NativeFavoriteFandoms colors={colors}/>;
  else if (activePath==='/fandoms') screen = <NativeFandoms colors={colors} navigate={navigate}/>;
  else if (section==='noticias') screen = <NativeNews key={current} colors={colors} navigate={navigate} workspace={Boolean(staff.workspace_allowed)} id={id==='materia' ? third : id}/>;
  else if (activePath==='/nookview') screen = <NativeReviews key={current} colors={colors} navigate={navigate} diary={query('diario')==='1'}/>;
  else if (activePath==='/nookview/editar' && query('historia')) screen = <NativeReviewEditor key={current} colors={colors} navigate={navigate} story={query('historia')!}/>;
  else if (section==='nookdocs') {
    const doc = id ?? query('documento');
    const account = session.user.id || session.user.username || '';
    screen = doc ? <NativeDocument back={()=>{if(!goBack())navigate('/nookdocs')}} key={current} colors={colors} id={doc} writing={writing} account={account} offline={query('offline')==='1'}/>
      : <NativeDocs name={name||'N'} colors={colors} navigate={navigate} account={account}/>;
  }
  else if (section==='listas-de-leitura' || activePath==='/ler-depois') screen = <NativeReadingLists key={current} colors={colors} navigate={navigate} id={id} story={query('story')}/>;
  else if (activePath==='/publicacoes-salvas') screen = <NativeSavedPosts colors={colors} navigate={navigate}/>;
  else if (activePath==='/respostas-salvas') screen = <NativeSavedReplies colors={colors} navigate={navigate}/>;
  else if (activePath==='/ajuda') screen = <NativeHelp colors={colors} navigate={navigate}/>;
  else screen = <Page colors={colors}><Label colors={colors} title>Área indisponível</Label>
    <Label colors={colors} muted>Esta área ainda está em desenvolvimento para Android.</Label>
    <Action colors={colors} label="Voltar ao Feed" onPress={()=>navigate('/feed')}/></Page>;

  return (
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}} {...(!reading && !thread && !drawer && !accountMenu && section!=='nookdocs' ? openDrawer.panHandlers : {})}>
      <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
      {!reading && !thread && section!=='nookdocs' && section!=='perfil' && activePath!=='/configuracoes/perfil' && <NooklieTopBar colors={colors} avatar={session.user.avatar_url} name={name} navigate={navigate} unread={unread}
        openMenu={()=>{Keyboard.dismiss();setDrawer(true)}} openAccount={()=>setAccountMenu(true)} back={needsBack ? goBack : undefined}/>}
      {!!logoutError && <View style={{padding:16,gap:8}}>
        <Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{logoutError}</Text>
        <Pressable accessibilityRole="button" onPress={logout}>
          <Text style={{color:colors.accent}}>Tentar sair novamente</Text>
        </Pressable>
      </View>}
      <Sheets colors={colors}/>
      <Chrome dock={!reading && !thread && !(section==='nookdocs'&&(id||query('documento'))) ? <NooklieDock active={activePath} colors={colors} navigate={navigate} /> : null}>{["escrever","nookstudio",'nookcast','nookme','biblioteca','explorar','criar','configuracoes'].includes(section)?<MotionIn key={current} y={7} style={{flex:1}}>{screen}</MotionIn>:screen}</Chrome>
      <NooklieDrawer open={drawer} close={()=>setDrawer(false)} navigate={navigate} colors={colors}
        name={name} username={session.user.username} staff={staff} avatar={session.user.avatar_url} active={activePath} logout={()=>{
          setDrawer(false);
          leaveDraft(()=>void logout());
        }}/>
      <NooklieAccountMenu open={accountMenu} close={()=>setAccountMenu(false)} colors={colors} username={session.user.username}
        navigate={navigate} logout={()=>leaveDraft(()=>void logout())}/>
      <PostImageViewer image={image} colors={colors} close={()=>setImage(null)} />
    </SafeAreaView>
  );
}

export default function App() {
  const colors=rose;
  const [saveStory,setSaveStory]=useState<string>();
  const [showLogin, setShowLogin] = useState(false);
  const [accountFlow, setAccountFlow] = useState<'signup' | 'recover'>();
  const [restoring, setRestoring] = useState(Boolean(nooklieDevice));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authenticatorCode, setAuthenticatorCode] = useState('');
  const [authenticatorRequired, setAuthenticatorRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [pendingProfile, setPendingProfile] = useState(false);
  const [session, setSession] = useState<PilotSession | null>(null);
  const loggingIn = useRef(false);
  const canLogin = (pendingProfile || Boolean(username.trim() && password && (!authenticatorRequired || /^\d{6}$/.test(authenticatorCode)))) && !busy;

  useEffect(() => {
    if (!nooklieDevice) return;
    let active = true;
    void (async () => {
      try {
        if (!await nooklieDevice.hasSession()) return;
        const profile = await loadPilot('profile',{}, {timeoutMs:6000});
        if (active && profile?.authenticated && profile.user && typeof profile.user==='object') {
          setSession({user:profile.user});
        }
      } catch {
        // The welcome screen stays available if the existing session cannot be restored.
      } finally { if (active) setRestoring(false); }
    })();
    return () => { active = false; };
  }, []);

  function goBackToWelcome() {
    Keyboard.dismiss();
    setPassword('');
    setAuthenticatorCode('');
    setAuthenticatorRequired(false);
    setError('');
    setSaveStory(undefined);setShowLogin(false);
  }

  useEffect(() => {
    if (!showLogin || session || accountFlow) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) goBackToWelcome();
      return true;
    });
    return () => back.remove();
  }, [showLogin, busy, session, accountFlow]);

  async function login() {
    if (!canLogin || loggingIn.current) return;
    loggingIn.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    let signedIn = pendingProfile;

    try {
      if (!signedIn) {
        const response = await pilotRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: username.trim(), password, authenticatorCode }),
          timeoutMs: 35000,
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          if (result?.requiresAuthenticator) setAuthenticatorRequired(true);
          throw new Error(typeof result?.error === 'string' ? result.error : 'Não foi possível entrar. Tente novamente.');
        }
        signedIn = true;
        setPassword('');
        setAuthenticatorCode('');
        setAuthenticatorRequired(false);
      }
      setCheckingProfile(true);
      const profile = await loadPilot('profile');
      if (!profile?.authenticated || !profile.user || typeof profile.user !== 'object') {
        throw new Error('O servidor enviou uma resposta inválida para o perfil.');
      }
      setPendingProfile(false);
      setSession({ user: profile.user });
    } catch (error) {
      const blocked = error instanceof PilotError && [401, 403].includes(error.status);
      setPendingProfile(signedIn && !blocked);
      if (error instanceof PilotConnectionError) {
        const step = signedIn ? 'ao confirmar seu perfil' : 'ao entrar na sua conta';
        setError(`${error.message.replace(/\.$/, '')} ${step}. Tente novamente.`);
      } else {
        setError(errorMessage(error));
      }
      if (signedIn && blocked) await pilotRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    } finally {
      loggingIn.current = false;
      setCheckingProfile(false);
      setBusy(false);
    }
  }

  return (
    <SafeAreaProvider>
      {session ? <NativePolicyGate colors={colors} account={session.user.id || session.user.username || ''}
        onExit={() => {
          void pilotRequest('/api/auth/logout', {method:'POST'}).then(response => {
            if (!response.ok && response.status!==401) throw new Error();
            setSaveStory(undefined);setSession(null);setShowLogin(false);setError('');
          }).catch(()=>Alert.alert('Não foi possível encerrar a sessão. Tente novamente.'));
        }}>
        <PilotHome saveStory={saveStory} session={session} onExit={message => {
          setSaveStory(undefined);setSession(null);
          setError(message);
          setShowLogin(Boolean(message));
        }}/>
      </NativePolicyGate> : (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
          {restoring ? <ActivityIndicator accessibilityLabel="Carregando o Nooklie" color={colors.accent} style={{flex:1}} /> : accountFlow ? (
            <NativeRegistration key={accountFlow} colors={colors} recover={accountFlow==='recover'}
              login={()=>{setShowLogin(true);setAccountFlow(undefined)}} back={()=>setAccountFlow(undefined)} done={name=>{
                setUsername(name);setPassword('');setError('');setAuthenticatorCode('');
                setAuthenticatorRequired(false);setAccountFlow(undefined);setShowLogin(true);
              }}/>
          ) : showLogin ? (
            <SignInScreen saveStory={!!saveStory} onRegister={()=>{setPassword('');setAuthenticatorRequired(false);setAuthenticatorCode('');setError('');setAccountFlow('signup')}} colors={colors} username={username} password={password} busy={busy} checkingProfile={checkingProfile}
              pendingProfile={pendingProfile} canLogin={canLogin} error={error}
              authenticatorRequired={authenticatorRequired} authenticatorCode={authenticatorCode}
              onAuthenticatorCode={setAuthenticatorCode} onUsername={value => {
                setUsername(value);
                setAuthenticatorCode('');
                setAuthenticatorRequired(false);
              }} onPassword={setPassword}
              onSubmit={login} onBack={goBackToWelcome} onRecover={()=>setAccountFlow('recover')} onSwitchAccount={() => {
                setPendingProfile(false);
                setError('');
              }} />
          ) : <WelcomeScreen onContinue={id=>{setSaveStory(id);setShowLogin(true)}} onRegister={()=>setAccountFlow('signup')}/>}
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
