import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import { NativeLibrary } from './NativeLibrary';
import { NooklieDock, NooklieDrawer, NooklieTopBar, WebArea } from './NooklieShell';
import { PilotConnectionError, PilotError, loadPilot, pilotRequest } from './pilot-api';

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 14, padding: 14 },
});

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
    error: dark ? '#ffb5c4' : '#a32d48',
  };
}

function PilotHome({ session, onExit }: { session: PilotSession; onExit: (message: string) => void }) {
  const colors = usePilotColors();
  const [logoutError, setLogoutError] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [webDestination, setWebDestination] = useState('/feed');
  const [webPath, setWebPath] = useState('/feed');
  const [webRequest, setWebRequest] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const webBack = useRef<(() => boolean) | null>(null);
  const readingSaves = useRef(Promise.resolve());
  const loggingOut = useRef(false);
  const activePath = libraryOpen ? '/biblioteca' : webPath.split(/[?#]/)[0];
  const name = displayName(session.user);

  function navigate(path: string) {
    setDrawer(false);
    setLogoutError('');
    setLibraryOpen(path === '/biblioteca');
    if (path === '/biblioteca') return;
    setWebDestination(path);
    setWebPath(path);
    setWebRequest(value => value + 1);
  }

  function goToFeed() {
    if (webPath === '/feed') return false;
    navigate('/feed');
    return true;
  }

  async function logout() {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setLogoutError('');
    try {
      const response = await pilotRequest('/api/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401) throw new Error();
      onExit('');
    } catch {
      setLogoutError('Não foi possível encerrar a sessão. Tente novamente.');
    } finally {
      loggingOut.current = false;
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
      <NooklieTopBar colors={colors} avatar={session.user.avatar_url} name={name} navigate={navigate} openMenu={() => setDrawer(true)}
        back={!libraryOpen && webPath !== '/feed' ? () => { if (!webBack.current?.()) goToFeed(); } : undefined} />
      {!!logoutError && <View style={{ padding: 16, gap: 8 }}>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{logoutError}</Text>
        <Pressable accessibilityRole="button" onPress={logout}>
          <Text style={{ color: colors.accent }}>Tentar sair novamente</Text>
        </Pressable>
      </View>}
      {libraryOpen && <NativeLibrary colors={colors} onExit={onExit} onBack={() => navigate('/feed')} queue={readingSaves} />}
      <WebArea path={webDestination} requestId={webRequest} visible={!libraryOpen} colors={colors} onPath={setWebPath}
        onBack={goToFeed} onAuthRequired={() => onExit('Sua sessão expirou. Entre novamente.')} backButton={webBack} />
      <NooklieDock active={activePath} colors={colors} navigate={navigate} />
      <NooklieDrawer open={drawer} close={() => setDrawer(false)} navigate={navigate} colors={colors}
        name={name} username={session.user.username} avatar={session.user.avatar_url} active={activePath} logout={() => {
          setDrawer(false);
          void logout();
        }} />
    </SafeAreaView>
  );
}

export default function App() {
  const colors = usePilotColors();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [pendingProfile, setPendingProfile] = useState(false);
  const [session, setSession] = useState<PilotSession | null>(null);
  const loggingIn = useRef(false);
  const canLogin = (pendingProfile || Boolean(username.trim() && password)) && !busy;

  async function login() {
    if (!canLogin || loggingIn.current) return;
    loggingIn.current = true;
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
      {session ? <PilotHome session={session} onExit={message => { setSession(null); setError(message); }} /> : (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
          <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: 'center' }}
            keyboardShouldPersistTaps="handled">
            <Text style={{ fontSize: 42, color: colors.accent, textAlign: 'center' }}>☁ nooklie</Text>
            <Text style={[styles.title, { color: colors.fg }]}>Acesso experimental</Text>
            <Text style={{ color: colors.muted }}>Entre com uma conta autorizada para testar o app.</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} autoComplete="username" value={username}
              onChangeText={setUsername} placeholder="Nome de usuário" accessibilityLabel="Nome de usuário"
              placeholderTextColor={colors.muted} editable={!busy && !pendingProfile}
              style={[styles.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.fg }]} />
            <TextInput secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword}
              placeholder="Senha" accessibilityLabel="Senha" placeholderTextColor={colors.muted} editable={!busy && !pendingProfile}
              onSubmitEditing={login} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.fg }]} />
            <Pressable accessibilityRole="button" disabled={!canLogin} onPress={login}
              style={{ backgroundColor: '#a33e70', padding: 16, borderRadius: 14, opacity: canLogin ? 1 : 0.5 }}>
              <Text style={{ color: 'white', textAlign: 'center' }}>
                {checkingProfile ? 'Confirmando seu perfil…' : busy ? 'Entrando…' : pendingProfile ? 'Tentar novamente' : 'Entrar'}
              </Text>
            </Pressable>
            {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
            {pendingProfile && <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
              setPendingProfile(false);
              setError('');
            }}><Text style={{ color: colors.accent, textAlign: 'center' }}>Voltar ao login</Text></Pressable>}
          </ScrollView>
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
