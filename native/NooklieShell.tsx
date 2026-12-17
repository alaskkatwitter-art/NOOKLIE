import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Linking, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PilotColors } from './NativeReader';
import { imageUri } from './pilot-api';
import { webPresentation } from './web-presentation';

const origin = 'https://nooklie.app';
export type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Destination = { label: string; path: string; icon: Icon };
const dock: (Destination & { filled: Icon })[] = [
  { label: 'Feed', path: '/feed', icon: 'chatbubble-outline', filled: 'chatbubble' },
  { label: 'Explorar', path: '/explorar', icon: 'compass-outline', filled: 'compass' },
  { label: 'Biblioteca', path: '/biblioteca', icon: 'book-outline', filled: 'book' },
  { label: 'Chat', path: '/chat', icon: 'chatbubbles-outline', filled: 'chatbubbles' },
  { label: 'Escrever', path: '/escrever', icon: 'create-outline', filled: 'create' },
];

const shortcuts: Destination[] = [
  { label: 'Início', path: '/inicio', icon: 'home-outline' },
  { label: 'NookDocs', path: '/nookdocs', icon: 'document-text-outline' },
  { label: 'Configurações', path: '/configuracoes', icon: 'settings-outline' },
];

const groups: { label?: string; links: Destination[] }[] = [
  { links: [
    { label: 'Respostas salvas', path: '/respostas-salvas', icon: 'bookmark-outline' },
    { label: 'Planos do Nooklie', path: '/planos', icon: 'sparkles-outline' },
  ] },
  { label: 'Escrita', links: [
    { label: 'Minhas histórias e planejamento', path: '/minhas-historias', icon: 'library-outline' },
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

function isCurrent(path: string, destination: string) {
  return path === destination || path.startsWith(destination + '/');
}

function IconButton({ label, icon, colors, onPress }: { label: string; icon: Icon; colors: PilotColors; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.border : colors.surface }]}>
    <Ionicons name={icon} color={colors.fg} size={22} />
  </Pressable>;
}

function Avatar({ avatar, name, colors, size }: { avatar?: string | null; name?: string; colors: PilotColors; size: number }) {
  const uri = imageUri(avatar);
  const [failedUri, setFailedUri] = useState<string>();
  return <View style={{ width: size, height: size, borderRadius: size * .37, backgroundColor: colors.border,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {uri && uri !== failedUri ? <Image source={{ uri }} onError={() => setFailedUri(uri)} style={{ width: size, height: size }} />
      : <Text style={{ color: colors.accent, fontSize: size * .4, fontWeight: '800' }}>{name?.trim().slice(0, 1).toUpperCase() || 'N'}</Text>}
  </View>;
}

export function NooklieTopBar({ colors, avatar, name, navigate, openMenu, back, unread }: {
  colors: PilotColors & { onAccent: string }; avatar?: string | null; name?: string; navigate: (path: string) => void;
  openMenu: () => void; back?: () => void; unread: number;
}) {
  const badge = unread > 9 ? '9+' : String(unread);
  return <View style={[styles.topBar, { backgroundColor: colors.bg, borderColor: colors.border }]}>
    <View style={styles.topActions}>
      <IconButton label={back ? "Voltar" : "Abrir menu"} icon={back ? "arrow-back" : "menu-outline"} colors={colors} onPress={back ?? openMenu} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Nooklie, abrir feed" onPress={() => navigate('/feed')}
      style={({ pressed }) => [styles.brand, { opacity: pressed ? .65 : 1 }]}>
      <Ionicons name="cloud" size={34} color={colors.accent} />
    </Pressable>
    <View style={[styles.topActions, { justifyContent: 'flex-end' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notificações, ' + badge + ' não lidas' : 'Notificações'}
        onPress={() => navigate('/notificacoes')} style={({ pressed })=>[styles.iconButton,{ opacity:pressed ? .65 : 1 }]}>
        <Ionicons name={unread ? 'notifications' : 'notifications-outline'} color={unread ? colors.accent : colors.fg} size={23} />
        {unread>0 && <View style={[styles.badge,{ backgroundColor: colors.accent, borderColor: colors.bg }]}>
          <Text allowFontScaling={false} style={{color:colors.onAccent,fontSize:10,fontWeight:'800'}}>{badge}</Text>
        </View>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Meu perfil" onPress={() => navigate('/perfil')}
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? .65 : 1 }]}>
        <Avatar avatar={avatar} name={name} size={34} colors={colors} />
      </Pressable>
    </View>
  </View>;
}

export function NooklieDock({ active, colors, navigate }: { active: string; colors: PilotColors; navigate: (path: string) => void }) {
  return <View accessibilityRole="tablist" style={[styles.dock,{backgroundColor:colors.bg,borderColor:colors.border}]}>
    {dock.map(section => {
      const selected = isCurrent(active,section.path) || (section.path === '/feed' && active === '/clubes')
        || (section.path === '/escrever' && ['/criar','/minhas-historias'].includes(active));
      return <Pressable key={section.path} accessibilityRole="tab" accessibilityLabel={section.label}
        accessibilityState={{ selected }} onPress={() => navigate(section.path)}
        style={({ pressed }) => [styles.dockItem, { backgroundColor: selected || pressed ? colors.surface : 'transparent' }]}>
        <Ionicons name={selected ? section.filled : section.icon} color={selected ? colors.accent : colors.muted} size={23} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2}
          style={{ color:selected ? colors.accent : colors.muted,fontWeight:selected ? '800' : '600',fontSize:10 }}>{section.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const menuDestinations: Destination[] = [
  ...dock, ...shortcuts, ...groups.flatMap(group => group.links),
  { label: 'Meu perfil', path: '/perfil', icon: 'person-outline' },
  { label: 'Notificações', path: '/notificacoes', icon: 'notifications-outline' },
];

function simplify(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function NooklieDrawer({ open, close, navigate, name, username, avatar, active, logout, colors }: {
  open: boolean; close: () => void; navigate: (path: string) => void; name?: string; username?: string;
  avatar?: string | null; active: string; logout: () => void; colors: PilotColors;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const term = simplify(query);
  const results = term ? menuDestinations.filter(destination => simplify(destination.label).includes(term)) : [];
  const closeDrawer = useRef(close);
  closeDrawer.current = close;
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dx < -20 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => { if (gesture.dx < -42) closeDrawer.current(); },
  })).current;
  useEffect(() => { if (!open) setQuery(''); }, [open]);

  function row(link: Destination) {
    const selected = isCurrent(active, link.path);
    return <Pressable key={link.path} accessibilityRole="button" accessibilityState={{ selected }}
      style={({ pressed }) => [styles.row, { backgroundColor: selected || pressed ? colors.accent + '18' : 'transparent' }]}
      onPress={() => navigate(link.path)}>
      <View style={[styles.menuGlyph, { backgroundColor: colors.accent + '16' }]}>
        <Ionicons name={link.icon} color={colors.accent} size={17} />
      </View>
      <Text style={{ flex: 1, color: colors.fg, fontSize: 14, fontWeight: selected ? '700' : '500' }}>{link.label}</Text>
      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
    </Pressable>;
  }

  return <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
    <View style={styles.scrim}>
      <SafeAreaView style={[styles.drawer, { backgroundColor: colors.bg, borderColor: colors.border }]} edges={['top', 'bottom', 'left']}>
        <View style={styles.drawerHeader} {...swipe.panHandlers}>
          <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 23, fontWeight: '800' }}>Menu</Text>
          <IconButton label="Fechar menu" icon="close" colors={colors} onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.drawerContent}>
          <Pressable accessibilityRole="button" accessibilityLabel="Meu perfil" onPress={() => navigate('/perfil')}
            style={({ pressed }) => [styles.account, { borderColor: colors.border, backgroundColor: pressed ? colors.border : colors.surface }]}>
            <Avatar avatar={avatar} name={name} colors={colors} size={46} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: colors.fg, fontSize: 17, fontWeight: '800' }}>{name ?? 'Meu perfil'}</Text>
              {!!username && <Text numberOfLines={1} style={{ color: colors.muted }}>@{username}</Text>}
            </View>
            <Ionicons name="chevron-forward" color={colors.muted} size={18} />
          </Pressable>
          <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Ionicons name="search-outline" size={20} color={colors.accent} />
            <TextInput accessibilityLabel="Buscar no menu" placeholder="Buscar no menu" placeholderTextColor={colors.muted}
              value={query} onChangeText={setQuery} autoCorrect={false} style={[styles.searchInput, { color: colors.fg }]} />
            {!!query && <IconButton label="Limpar busca" icon="close-circle-outline" colors={colors} onPress={() => setQuery('')} />}
          </View>
          {term ? <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            {results.length ? results.map(row) : <Text style={{ padding: 14, color: colors.muted }}>Nenhuma área encontrada.</Text>}
          </View> : <>
            <View style={styles.shortcuts}>
              {shortcuts.map(link => <Pressable key={link.path} accessibilityRole="button" onPress={() => navigate(link.path)}
                style={({ pressed }) => [styles.shortcut, { borderColor: colors.border, backgroundColor: pressed ? colors.border : colors.surface }]}>
                <Ionicons name={link.icon} color={colors.accent} size={21} />
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: colors.fg, fontSize: 10, fontWeight: '700' }}>{link.label}</Text>
              </Pressable>)}
            </View>
            <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              {groups.map(group => group.label ? (
                <View key={group.label} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === group.label }} style={styles.row}
                    onPress={() => setExpanded(expanded === group.label ? null : group.label ?? null)}>
                    <Text style={{ flex: 1, color: colors.fg, fontWeight: '800' }}>{group.label}</Text>
                    <Ionicons name={expanded === group.label ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                  </Pressable>
                  {expanded === group.label && <View style={{ paddingBottom: 6 }}>{group.links.map(row)}</View>}
                </View>
              ) : <View key="conta">{group.links.map(row)}</View>)}
            </View>
            <Pressable accessibilityRole="button" style={styles.row} onPress={logout}>
              <Ionicons name="log-out-outline" color={colors.accent} size={20} />
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Sair da conta</Text>
            </Pressable>
          </>}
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

export function WebArea({ path, requestId, visible, colors, onBack, onPath, onAuthRequired, backButton, onNativePath, onBridge }: {
  path: string; requestId: number; visible: boolean; colors: PilotColors; onBack: () => boolean; onPath: (path: string) => void;
  onAuthRequired: () => void; onNativePath: (path:string) => boolean; onBridge: (value:string) => void; backButton: React.RefObject<(() => boolean) | null>;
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
      if (!error && canGoBack.current) {
        web.current?.goBack();
        return true;
      }
      return onBack();
    };
    backButton.current = back;
    const subscription = BackHandler.addEventListener('hardwareBackPress', back);
    return () => { subscription.remove(); backButton.current = null; };
  }, [visible, error, onBack, backButton]);

  function external(link: string) {
    if (/^(https:\/\/|mailto:)/i.test(link)) void Linking.openURL(link).catch(() => {});
  }

  return <View style={{ flex: 1, display: visible ? 'flex' : 'none', backgroundColor: colors.bg }}>
    <WebView key={revision} ref={web} source={{ uri: source }} style={{ backgroundColor: colors.bg }}
      startInLoadingState renderLoading={() => <View accessibilityRole="progressbar" accessibilityLabel="Carregando página"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} />
      </View>}
      originWhitelist={['*']} sharedCookiesEnabled thirdPartyCookiesEnabled={false} mixedContentMode="never"
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      setSupportMultipleWindows javaScriptCanOpenWindowsAutomatically={false} injectedJavaScriptBeforeContentLoaded={webPresentation}
      injectedJavaScript={webPresentation} setBuiltInZoomControls={false} setDisplayZoomControls={false}
      onMessage={event => { if (sitePath(event.nativeEvent.url)) onBridge(event.nativeEvent.data); }}
      onShouldStartLoadWithRequest={request => {
        const current = sitePath(request.url);
        if (current) return request.isTopFrame === false || !onNativePath(current);
        if (request.isTopFrame !== false) external(request.url);
        return false;
      }}
      onOpenWindow={event => {
        const target = event.nativeEvent.targetUrl;
        const current = sitePath(target);
        if (current) {
          if (!onNativePath(current)) web.current?.injectJavaScript(`location.assign(${JSON.stringify(target)}); true;`);
        } else external(target);
      }}
      onNavigationStateChange={state => {
        canGoBack.current = state.canGoBack;
        const current = sitePath(state.url);
        if (!current) return;
        url.current = state.url;
        if (visible && (state.loading || !onNativePath(current))) onPath(current);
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
  topBar: { minHeight: 55, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  topActions: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 14 },
  brand: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, borderWidth: 1.5, borderRadius: 12, minWidth: 19, minHeight: 18, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 4, gap: 4, borderTopWidth: StyleSheet.hairlineWidth },
  dockItem: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 12 },
  scrim: { flex: 1, flexDirection: 'row', backgroundColor: '#0008' },
  drawer: { width: '87%', maxWidth: 385, height: '100%', borderRightWidth: 1, elevation: 8 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  drawerContent: { paddingHorizontal: 14, paddingBottom: 22, gap: 11 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 18, borderWidth: 1 },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 12, gap: 9, borderRadius: 16, borderWidth: 1 },
  searchInput: { flex: 1, minHeight: 44, paddingRight: 8, fontSize: 14 },
  shortcuts: { flexDirection: 'row', gap: 6 },
  shortcut: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 14, borderWidth: 1 },
  group: { borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 5 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 47, gap: 9, paddingHorizontal: 9, borderRadius: 13 },
  menuGlyph: { width: 31, height: 31, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
