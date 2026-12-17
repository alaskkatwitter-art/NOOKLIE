import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Keyboard, Pressable, StatusBar, Text, View, useColorScheme } from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import { NativeLibrary } from './NativeLibrary';
import { NooklieDock, NooklieDrawer, NooklieTopBar, WebArea } from './NooklieShell';
import { PilotConnectionError, PilotError, loadPilot, pilotRequest } from './pilot-api';

import { SignInScreen, WelcomeScreen } from './WelcomeAccess';
import { NativeClubs, NativeWriting } from './NativeSections';
import { PostImageViewer, type PostImage } from './PostImageViewer';
import { enableDeviceNotices, nooklieDevice } from './nooklie-device';

type Profile = {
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

function usePilotColors() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#19151c' : '#fff8fb',
    fg: dark ? '#fff4fa' : '#33252e',
    muted: dark ? '#c3aebd' : '#78636f',
    surface: dark ? '#28212c' : '#ffffff',
    border: dark ? '#443541' : '#f0dfe8',
    accent: dark ? '#ffb6d9' : '#a33e70',
    onAccent: dark ? '#21131c' : '#ffffff',
    error: dark ? '#ffb5c4' : '#a32d48',
  };
}

type AppColors = ReturnType<typeof usePilotColors>;
const colorKeys = ['bg','surface','fg','muted','accent','onAccent','border'] as const;
const rootPaths = new Set(['/feed','/explorar','/biblioteca','/chat','/escrever','/inicio']);
const nativeRoots = new Set(['/biblioteca','/clubes','/escrever']);
const cleanPath = (path: string) => path.split(/[?#]/)[0];

function internalPath(value: unknown): value is string {
  return typeof value === 'string' && /^\/(?![\/\\])[^\\\s]*$/.test(value) && value.length<2048;
}

function parsedImage(value: Record<string, unknown>): PostImage | null {
  if (typeof value.url !== 'string' || typeof value.number !== 'number' || !Number.isInteger(value.number) || value.number<1) return null;
  try {
    const url = new URL(value.url);
    if (url.origin!=='https://nooklie.app' || url.pathname!=='/api/content-media' || url.searchParams.get('bucket')!=='nook-media') return null;
    const id = typeof value.id==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.id) ? value.id : null;
    return {url:url.href,id,number:value.number};
  } catch { return null; }
}

function PilotHome({ session, onExit }: { session: PilotSession; onExit: (message: string) => void }) {
  const fallback = usePilotColors();
  const [palette,setPalette] = useState<Partial<AppColors>>({});
  const colors = {...fallback,...palette};
  const [logoutError,setLogoutError] = useState('');
  const [localPath,setLocalPath] = useState<string | null>(null);
  const [localReturn,setLocalReturn] = useState('/feed');
  const [webDestination,setWebDestination] = useState('/feed');
  const [webPath,setWebPath] = useState('/feed');
  const [webRequest,setWebRequest] = useState(0);
  const [drawer,setDrawer] = useState(false);
  const [unread,setUnread] = useState(0);
  const [image,setImage] = useState<PostImage | null>(null);
  const webBack = useRef<(() => boolean) | null>(null);
  const readingSaves = useRef(Promise.resolve());
  const loggingOut = useRef(false);
  const navigation = useRef<(path:string)=>void>(()=>{});
  const activePath = cleanPath(localPath ?? webPath);
  const name = displayName(session.user);

  function navigate(path: string) {
    setDrawer(false);
    setLogoutError('');
    if (nativeRoots.has(path)) {
      if (localPath === path) return;
      setLocalReturn(path==='/clubes' ? '/feed' : cleanPath(webPath));
      setLocalPath(path);
      return;
    }
    setLocalPath(null);
    if (path === webPath && !localPath) return;
    setWebDestination(path);
    setWebPath(path);
    setWebRequest(value=>value+1);
  }
  navigation.current = navigate;

  function nativePath(path: string) {
    const target = cleanPath(path);
    if (!nativeRoots.has(target)) return false;
    navigate(target);
    return true;
  }

  function goToFeed() {
    if (webPath==='/feed' && !localPath) return false;
    navigate('/feed');
    return true;
  }

  function onBridge(raw: string) {
    if (raw.length>4096) return;
    try {
      const value = JSON.parse(raw);
      if (value?.type==='theme' && value.palette && typeof value.palette==='object') {
        const updated: Partial<AppColors> = {};
        for (const key of colorKeys) {
          const color: unknown = value.palette[key];
          if (typeof color==='string' && /^(#[0-9a-f]{3,8}|rgba?\([0-9., %]+\))$/i.test(color)) updated[key]=color;
        }
        if (typeof value.palette.dark==='boolean') updated.dark=value.palette.dark;
        setPalette(prior=>JSON.stringify(prior)===JSON.stringify(updated) ? prior : updated);
      }
      if (value?.type==='image' && !localPath) {
        const selected = parsedImage(value);
        if (selected) setImage(selected);
      }
      if (value?.type==='path' && !localPath && internalPath(value.path) && !nativePath(value.path)) setWebPath(value.path);
    } catch {
      // Ignore messages from unrelated website integrations.
    }
  }

  useEffect(()=>{
    if (!localPath) return;
    const back = BackHandler.addEventListener('hardwareBackPress',()=>{
      navigate(localReturn);
      return true;
    });
    return ()=>back.remove();
  },[localPath,localReturn,webPath]);

  useEffect(()=>{
    let active = true;
    let pending = false;
    let lastUnread: number | undefined;
    async function refresh() {
      if (pending || AppState.currentState!=='active') return;
      pending = true;
      try {
        const path = await nooklieDevice?.takeNoticePath().catch(()=>null);
        if (active && internalPath(path)) navigation.current(path);
        const response = await pilotRequest('/api/notifications?summary=1',{timeoutMs:10000});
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
  },[activePath]);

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

  const thread = activePath==='/chat' && webPath.includes('thread=');
  const needsBack = localPath==='/clubes' || (!rootPaths.has(activePath) && !localPath);
  const parent = activePath==='/criar' || activePath==='/minhas-historias' ? '/escrever' : null;
  function goBack() {
    if (localPath) navigate(localReturn);
    else if (parent) navigate(parent);
    else if (!webBack.current?.()) goToFeed();
  }

  return (
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
      {!thread && <NooklieTopBar colors={colors} avatar={session.user.avatar_url} name={name} navigate={navigate} unread={unread}
        openMenu={()=>setDrawer(true)} back={needsBack ? goBack : undefined}/>}
      {!!logoutError && <View style={{padding:16,gap:8}}>
        <Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{logoutError}</Text>
        <Pressable accessibilityRole="button" onPress={logout}>
          <Text style={{color:colors.accent}}>Tentar sair novamente</Text>
        </Pressable>
      </View>}
      {localPath==='/biblioteca' && <NativeLibrary colors={colors} onExit={onExit} onBack={()=>navigate('/feed')} queue={readingSaves} />}
      {localPath==='/clubes' && <NativeClubs colors={colors} navigate={navigate} />}
      {localPath==='/escrever' && <NativeWriting colors={colors} navigate={navigate} />}
      <WebArea path={webDestination} requestId={webRequest} visible={!localPath} colors={colors} onPath={setWebPath}
        onNativePath={nativePath} onBridge={onBridge} onBack={goToFeed}
        onAuthRequired={()=>{void nooklieDevice?.clearNotices().catch(()=>{});onExit('Sua sessão expirou. Entre novamente.');}} backButton={webBack} />
      {!thread ? <NooklieDock active={activePath} colors={colors} navigate={navigate} /> : null}
      <NooklieDrawer open={drawer} close={()=>setDrawer(false)} navigate={navigate} colors={colors}
        name={name} username={session.user.username} avatar={session.user.avatar_url} active={activePath} logout={()=>{
          setDrawer(false);
          void logout();
        }}/>
      <PostImageViewer image={image} colors={colors} close={()=>setImage(null)} />
    </SafeAreaView>
  );
}

export default function App() {
  const colors = usePilotColors();
  const [showLogin, setShowLogin] = useState(false);
  const [restoring, setRestoring] = useState(Boolean(nooklieDevice));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [pendingProfile, setPendingProfile] = useState(false);
  const [session, setSession] = useState<PilotSession | null>(null);
  const loggingIn = useRef(false);
  const canLogin = (pendingProfile || Boolean(username.trim() && password)) && !busy;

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
    setError('');
    setShowLogin(false);
  }

  useEffect(() => {
    if (!showLogin || session) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) goBackToWelcome();
      return true;
    });
    return () => back.remove();
  }, [showLogin, busy, session]);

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
          body: JSON.stringify({ username: username.trim(), password }),
          timeoutMs: 35000,
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(typeof result?.error === 'string' ? result.error : 'Não foi possível entrar. Tente novamente.');
        }
        signedIn = true;
        setPassword('');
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
      {session ? <PilotHome session={session} onExit={message => {
        setSession(null);
        setError(message);
        setShowLogin(Boolean(message));
      }} /> : (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
          {restoring ? <ActivityIndicator accessibilityLabel="Carregando o Nooklie" color={colors.accent} style={{flex:1}} /> : showLogin ? (
            <SignInScreen colors={colors} username={username} password={password} busy={busy} checkingProfile={checkingProfile}
              pendingProfile={pendingProfile} canLogin={canLogin} error={error} onUsername={setUsername} onPassword={setPassword}
              onSubmit={login} onBack={goBackToWelcome} onSwitchAccount={() => {
                setPendingProfile(false);
                setError('');
              }} />
          ) : <WelcomeScreen colors={colors} onContinue={() => setShowLogin(true)} />}
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
