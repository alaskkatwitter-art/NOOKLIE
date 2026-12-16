import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PilotColors } from './NativeReader';

const origin = 'https://nooklie.app';
export type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Destination = { label: string; path: string; icon: Icon };
export const dock: Destination[] = [
  { label: 'Início', path: '/inicio', icon: 'home-outline' },
  { label: 'Explorar', path: '/explorar', icon: 'compass-outline' },
  { label: 'Feed', path: '/feed', icon: 'chatbubble-outline' },
  { label: 'Chat', path: '/chat', icon: 'chatbubbles-outline' },
  { label: 'Biblioteca', path: '/biblioteca', icon: 'book-outline' },
  { label: 'Escrever', path: '/escrever', icon: 'create-outline' },
];

const groups: { label?: string; links: Destination[] }[] = [
  { links: [
    { label: 'Meu perfil', path: '/perfil', icon: 'person-outline' },
    { label: 'Configurações', path: '/configuracoes', icon: 'settings-outline' },
    { label: 'Respostas salvas', path: '/respostas-salvas', icon: 'bookmark-outline' },
    { label: 'Planos do Nooklie', path: '/planos', icon: 'sparkles-outline' },
  ] },
  { label: 'Escrita', links: [
    { label: 'Minhas histórias e planejamento', path: '/minhas-historias', icon: 'library-outline' },
    { label: 'NookDocs', path: '/nookdocs', icon: 'document-text-outline' },
    { label: 'Leitura beta', path: '/leitura-beta', icon: 'eye-outline' },
    { label: 'Designers e serviços', path: '/designers-e-servicos', icon: 'briefcase-outline' },
  ] },
  { label: 'Comunidade', links: [
    { label: 'Calendário e eventos', path: '/calendario', icon: 'calendar-outline' },
    { label: 'Conexões e convites', path: '/conexoes', icon: 'people-outline' },
    { label: 'Entre Nooks', path: '/entre-nooks', icon: 'heart-outline' },
    { label: 'Jornal Nooklie', path: '/noticias', icon: 'newspaper-outline' },
    { label: 'Clubes de leitura', path: '/clubes', icon: 'bookmarks-outline' },
    { label: 'Universos e favoritos', path: '/fandoms', icon: 'planet-outline' },
    { label: 'Equipe e oportunidades', path: '/equipe', icon: 'people-circle-outline' },
  ] },
  { label: 'Ferramentas Nooklie', links: [
    { label: 'NookRoom', path: '/nookroom', icon: 'home-outline' },
    { label: 'NookView', path: '/nookview', icon: 'bar-chart-outline' },
    { label: 'Nooklie Labs', path: '/labs', icon: 'flask-outline' },
    { label: 'Listas de leitura', path: '/listas-de-leitura', icon: 'list-outline' },
    { label: 'Ler depois', path: '/ler-depois', icon: 'time-outline' },
  ] },
  { label: 'Centrais da equipe', links: [
    { label: 'Central da equipe', path: '/equipe/central', icon: 'briefcase-outline' },
    { label: 'Moderação', path: '/moderacao', icon: 'shield-outline' },
    { label: 'NookCare', path: '/moderacao/nookcare', icon: 'shield-checkmark-outline' },
    { label: 'Administração', path: '/admin', icon: 'settings-outline' },
  ] },
  { label: 'Ajuda', links: [
    { label: 'Medidas de imagens', path: '/medidas-de-imagens', icon: 'image-outline' },
    { label: 'Ouvidoria e ajuda', path: '/ouvidoria', icon: 'help-buoy-outline' },
    { label: 'Políticas da comunidade', path: '/politicas', icon: 'shield-outline' },
    { label: 'Doação voluntária', path: '/doacoes', icon: 'heart-outline' },
  ] },
];

export function IconButton({ label, icon, color, onPress }: { label: string; icon: Icon; color: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
    <Ionicons name={icon} color={color} size={23} />
  </Pressable>;
}

export function NooklieDrawer({ open, close, navigate, name, username, logout, colors }: {
  open: boolean; close: () => void; navigate: (path: string) => void; name?: string; username?: string;
  logout: () => void; colors: PilotColors;
}) {
  const [expanded, setExpanded] = useState<string | null>('Escrita');
  function row(link: Destination) {
    return <Pressable key={link.path} accessibilityRole="button" style={styles.row} onPress={() => navigate(link.path)}>
      <Ionicons name={link.icon} color={colors.accent} size={19} />
      <Text style={{ flex: 1, color: colors.fg, fontSize: 15 }}>{link.label}</Text>
    </Pressable>;
  }

  return <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
    <View style={styles.scrim}>
      <SafeAreaView style={[styles.drawer, { backgroundColor: colors.surface }]} edges={['top', 'bottom', 'left']}>
        <View style={[styles.drawerHeader, { borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={{ color: colors.fg, fontSize: 20, fontWeight: '800' }}>{name ?? 'Nooklie'}</Text>
            {!!username && <Text style={{ color: colors.muted }}>@{username}</Text>}
          </View>
          <IconButton label="Fechar menu" icon="close" color={colors.accent} onPress={close} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 12 }}>
          {groups.map(group => group.label ? (
            <View key={group.label} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === group.label }} style={styles.row}
                onPress={() => setExpanded(expanded === group.label ? null : group.label ?? null)}>
                <Text style={{ flex: 1, color: colors.fg, fontWeight: '700' }}>{group.label}</Text>
                <Ionicons name={expanded === group.label ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
              </Pressable>
              {expanded === group.label && <View style={{ paddingLeft: 8 }}>{group.links.map(row)}</View>}
            </View>
          ) : <View key="conta">{group.links.map(row)}</View>)}
          <Pressable accessibilityRole="button" style={styles.row} onPress={logout}>
            <Ionicons name="log-out-outline" color={colors.accent} size={20} />
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Sair da conta</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={close} style={{ flex: 1 }} />
    </View>
  </Modal>;
}

export function sitePath(url: string) {
  if (url === origin) return '/';
  return url.startsWith(`${origin}/`) ? url.slice(origin.length) : undefined;
}

const siteChrome = `(() => {
  if (location.origin !== ${JSON.stringify(origin)} || document.getElementById('nooklie-native-shell')) return;
  const style = document.createElement('style');
  style.id = 'nooklie-native-shell';
  style.textContent = 'body .site-shell, body .site-navigation, body .nook-nav-reveal { display: none !important; } body { padding-bottom: 0 !important; } :root { --site-shell-height: 0px !important; }';
  document.head.appendChild(style);
})(); true;`;

export function WebArea({ path, requestId, visible, colors, onBack, onPath, onAuthRequired, backButton }: {
  path: string; requestId: number; visible: boolean; colors: PilotColors; onBack: () => void; onPath: (path: string) => void;
  onAuthRequired: () => void; backButton: React.RefObject<(() => void) | null>;
}) {
  const web = useRef<WebView>(null);
  const canGoBack = useRef(false);
  const url = useRef(origin + path);
  const requested = useRef(origin + path);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [source, setSource] = useState(origin + path);

  useEffect(() => {
    const next = origin + path;
    setError('');
    if (requested.current !== next) {
      requested.current = next;
      setSource(next);
    } else if (url.current !== next) {
      web.current?.injectJavaScript(`location.assign(${JSON.stringify(next)}); true;`);
    }
  }, [path, requestId]);

  useEffect(() => {
    if (!visible) return;
    const back = () => {
      if (!error && canGoBack.current) web.current?.goBack();
      else onBack();
    };
    backButton.current = back;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => { subscription.remove(); backButton.current = null; };
  }, [visible, error, onBack, backButton]);

  function external(link: string) {
    if (/^(https:\/\/|mailto:)/i.test(link)) void Linking.openURL(link).catch(() => {});
  }

  return <View style={{ flex: 1, display: visible ? 'flex' : 'none', backgroundColor: colors.bg }}>
    <WebView key={revision} ref={web} source={{ uri: source }} style={{ backgroundColor: colors.bg }}
      originWhitelist={['*']} sharedCookiesEnabled thirdPartyCookiesEnabled={false} mixedContentMode="never"
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      setSupportMultipleWindows javaScriptCanOpenWindowsAutomatically={false} injectedJavaScript={siteChrome}
      onShouldStartLoadWithRequest={request => {
        if (sitePath(request.url)) return true;
        if (request.isTopFrame !== false) external(request.url);
        return false;
      }}
      onOpenWindow={event => {
        const target = event.nativeEvent.targetUrl;
        if (sitePath(target)) web.current?.injectJavaScript(`location.assign(${JSON.stringify(target)}); true;`);
        else external(target);
      }}
      onNavigationStateChange={state => {
        canGoBack.current = state.canGoBack;
        const current = sitePath(state.url);
        if (!current) return;
        url.current = state.url;
        onPath(current);
        if (visible && !state.loading && /^\/login(?:[?#]|$)/.test(current)) onAuthRequired();
      }}
      onError={() => setError('Não foi possível abrir esta tela do Nooklie.')}
      onRenderProcessGone={() => setError('Esta tela foi interrompida pelo Android.')}
      onHttpError={event => {
        const { statusCode, url: failedUrl } = event.nativeEvent;
        if (statusCode >= 500 && failedUrl === url.current) setError('O Nooklie não conseguiu carregar esta tela.');
      }} />
    {!!error && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, padding: 22, justifyContent: 'center', gap: 16 }]}>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={() => {
        setError(''); setSource(url.current); requested.current = url.current; setRevision(value => value + 1);
      }}>
        <Text style={{ color: colors.accent, fontWeight: '700' }}>Tentar novamente</Text>
      </Pressable>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  iconButton: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  scrim: { flex: 1, flexDirection: 'row', backgroundColor: '#0008' },
  drawer: { width: '82%', maxWidth: 360, height: '100%' },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12, paddingHorizontal: 10 },
});
