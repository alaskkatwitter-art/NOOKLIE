import React, { useEffect, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PilotColors } from './NativeReader';
import { contentUri } from './pilot-api';
import type { StaffAccess } from './NativeStaff';
import { MotionIn } from './NativeMotion';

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
  {label:'Início',path:'/inicio',icon:'home-outline'},
  { label: 'Feed', path: '/feed', icon: 'chatbubble-outline' },
  { label: 'NookDocs', path: '/nookdocs', icon: 'document-text-outline' },
  { label: 'Configurações', path: '/configuracoes', icon: 'settings-outline' },
];

const groups: { label?: string; links: Destination[] }[] = [
  { links: [
    { label:'Publicações salvas',path:'/publicacoes-salvas',icon:'bookmark-outline' },
    { label:'Respostas salvas',path:'/respostas-salvas',icon:'bookmark-outline' },
    { label:'Listas de leitura',path:'/listas-de-leitura',icon:'list-outline' },
  ] },
  { label:'Escrita', links:[
    {label:'Leitura beta',path:'/leitura-beta',icon:'reader-outline'},
    {label:'Desafios de escrita',path:'/desafios',icon:'trophy-outline'},
    {label:'Designers e serviços',path:'/designers-e-servicos',icon:'brush-outline'},

    { label:'Minhas histórias',path:'/minhas-historias',icon:'library-outline' },
    { label:'NookDocs',path:'/nookdocs',icon:'document-text-outline' },
  ] },
  { label:'Comunidade', links:[
    {label:'Conexões e convites',path:'/conexoes',icon:'people-outline'},
    {label:'Entre Nooks',path:'/entre-nooks',icon:'chatbubbles-outline'},
    {label:'Personagens favoritos',path:'/personagens',icon:'heart-outline'},
    {label:'NookRoom',path:'/nookroom',icon:'home-outline'},
    {label:'Nooklie Labs',path:'/labs',icon:'flask-outline'},
    {label:'Guia de cargos',path:'/oportunidades/cargos',icon:'people-outline'},
    {label:'Oportunidades',path:'/oportunidades',icon:'briefcase-outline'},

    { label:'Calendário e eventos',path:'/calendario',icon:'calendar-outline' },
    { label:'Jornal Nooklie',path:'/noticias',icon:'newspaper-outline' },
    { label:'Clubes de leitura',path:'/clubes',icon:'bookmarks-outline' },
    { label:'Fandoms',path:'/fandoms',icon:'planet-outline' },
    { label:'NookView',path:'/nookview',icon:'star-outline' },
  ] },
  {label:'Informações',links:[
    {label:'Comprovante de doação',path:'/doacoes',icon:'heart-outline'},
    {label:'Ouvidoria',path:'/ouvidoria',icon:'mail-outline'},
    {label:'Medidas de imagens',path:'/medidas-de-imagens',icon:'resize-outline'},
    {label:'Sobre o Nooklie',path:'/sobre',icon:'information-circle-outline'},
    {label:'Políticas',path:'/politicas',icon:'shield-outline'},
    {label:'Termos de Uso',path:'/termos',icon:'document-outline'},
    {label:'Privacidade',path:'/privacidade',icon:'lock-closed-outline'},
  ]},
  { links:[{label:'Ajuda',path:'/ajuda',icon:'help-buoy-outline'}] },
];

function isCurrent(path: string, destination: string) {
  return path === destination || path.startsWith(destination + '/');
}

function IconButton({ label, icon, colors, onPress }: { label: string; icon: Icon; colors: PilotColors; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.surface : 'transparent' }]}>
    <Ionicons name={icon} color={colors.fg} size={22} />
  </Pressable>;
}

function Avatar({ avatar, name, colors, size }: { avatar?: string | null; name?: string; colors: PilotColors; size: number }) {
  const uri = contentUri(avatar);
  const [failedUri, setFailedUri] = useState<string>();
  return <View style={{ width: size, height: size, borderRadius: size * .37, backgroundColor: colors.border,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {uri && uri !== failedUri ? <Image source={{ uri }} onError={() => setFailedUri(uri)} style={{ width: size, height: size }} />
      : <Text style={{ color: colors.accent, fontSize: size * .4, fontWeight: '800' }}>{name?.trim().slice(0, 1).toUpperCase() || 'N'}</Text>}
  </View>;
}

export function NooklieTopBar({ colors, avatar, name, navigate, openMenu, back, unread, openAccount }: {
  colors: PilotColors & { onAccent: string }; avatar?: string | null; name?: string; navigate: (path: string) => void;
  openMenu: () => void; openAccount: () => void; back?: () => void; unread: number;
}) {
  const badge = unread > 9 ? '9+' : String(unread);
  return <View style={[styles.topBar, { backgroundColor: colors.bg, borderColor: colors.border }]}>
    <View style={styles.topActions}>
      <IconButton label={back ? "Voltar" : "Abrir menu"} icon={back ? "arrow-back" : "menu-outline"} colors={colors} onPress={back ?? openMenu} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Nooklie, abrir feed" onPress={() => navigate('/feed')}
      style={({ pressed }) => [styles.brand, { opacity: pressed ? .65 : 1 }]}>
      <Ionicons name="cloud" size={27} color={colors.accent} />
    </Pressable>
    <View style={[styles.topActions, { justifyContent: 'flex-end' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notificações, ' + badge + ' não lidas' : 'Notificações'}
        onPress={() => navigate('/notificacoes')} style={({ pressed })=>[styles.iconButton,{ opacity:pressed ? .65 : 1 }]}>
        <Ionicons name={unread ? 'notifications' : 'notifications-outline'} color={unread ? colors.accent : colors.fg} size={23} />
        {unread>0 && <View style={[styles.badge,{ backgroundColor: colors.accent, borderColor: colors.bg }]}>
          <Text allowFontScaling={false} style={{color:colors.onAccent,fontSize:10,fontWeight:'800'}}>{badge}</Text>
        </View>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir menu do perfil" onPress={openAccount}
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? .65 : 1 }]}>
        <Avatar avatar={avatar} name={name} size={34} colors={colors} />
      </Pressable>
    </View>
  </View>;
}

const accountLinks: Destination[] = [
  { label:'Meu perfil', path:'/perfil', icon:'person-outline' },
  { label:'Minhas histórias', path:'/minhas-historias', icon:'book-outline' },
  { label:'Configurações', path:'/configuracoes', icon:'settings-outline' },
  { label:'Fandoms favoritos', path:'/preferencias', icon:'heart-outline' },
];

export function NooklieAccountMenu({open,close,colors,navigate,username,logout}:{
  open:boolean;close:()=>void;colors:PilotColors;navigate:(path:string)=>void;username?:string;logout:()=>void;
}) {
  if(!open) return null;
  return <Modal transparent onRequestClose={close}>
    <SafeAreaView style={StyleSheet.absoluteFill} edges={['top','right']}>
      <Pressable accessibilityLabel="Fechar menu do perfil" onPress={close} style={[StyleSheet.absoluteFill,{backgroundColor:'#0005'}]}/>
      <MotionIn y={-14} style={{marginTop:54,marginRight:12,alignSelf:'flex-end',width:240,padding:8,borderRadius:20,borderWidth:1,
        borderColor:colors.border,backgroundColor:colors.surface,elevation:10}}>
        {!!username && <Text style={{color:colors.accent,fontWeight:'800',padding:12}}>@{username}</Text>}
        {accountLinks.map(link=><Pressable key={link.path} accessibilityRole="button" style={styles.row} onPress={()=>{close();navigate(link.path);}}>
          <Ionicons name={link.icon} size={18} color={colors.accent}/><Text style={{color:colors.fg}}>{link.label}</Text>
        </Pressable>)}
        <Pressable accessibilityRole="button" style={styles.row} onPress={()=>{close();logout();}}>
          <Ionicons name="log-out-outline" size={18} color={colors.accent}/><Text style={{color:colors.accent}}>Sair da conta</Text>
        </Pressable>
      </MotionIn>
    </SafeAreaView>
  </Modal>;
}

export function NooklieDock({ active, colors, navigate }: { active: string; colors: PilotColors; navigate: (path: string) => void }) {
  return <View accessibilityRole="tablist" style={[styles.dock,{backgroundColor:colors.bg,borderColor:colors.border}]}>
    {dock.map(section => {
      const selected = isCurrent(active,section.path) || (section.path === '/feed' && active === '/clubes')
        || (section.path === '/escrever' && ['/criar','/minhas-historias','/editar-historia','/capitulo'].some(path=>isCurrent(active,path)));
      return <Pressable key={section.path} accessibilityRole="tab" accessibilityLabel={section.label}
        accessibilityState={{ selected }} onPress={() => navigate(section.path)}
        style={({ pressed }) => [styles.dockItem, { backgroundColor: selected ? colors.accent+'14' : pressed ? colors.surface : 'transparent' }]}>
        <Ionicons name={selected ? section.filled : section.icon} color={selected ? colors.accent : colors.muted} size={23} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2}
          style={{ color:selected ? colors.accent : colors.muted,fontWeight:selected ? '800' : '600',fontSize:10 }}>{section.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const menuDestinations: Destination[] = [
  ...new Map([...dock,...shortcuts,...groups.flatMap(group=>group.links)].map(item=>[item.path,item])).values(),
  { label: 'Meu perfil', path: '/perfil', icon: 'person-outline' },
  { label: 'Notificações', path: '/notificacoes', icon: 'notifications-outline' },
];

function simplify(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function NooklieDrawer({ open, close, navigate, name, username, avatar, active, logout, colors, staff }: {
  open: boolean; close: () => void; navigate: (path: string) => void; name?: string; username?: string;
  avatar?: string | null; active: string; logout: () => void; colors: PilotColors; staff: StaffAccess;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const term = simplify(query);
  const staffLinks:Destination[] = [];
  if(staff.moderation_allowed) staffLinks.push({label:'Central de Moderação',path:'/moderacao',icon:'shield-checkmark-outline'});
  if(staff.allowed) staffLinks.push({label:'Administração',path:'/admin',icon:'settings-outline'});
  if(staff.workspace_allowed) staffLinks.push({label:'Central da Equipe',path:'/equipe/central',icon:'briefcase-outline'});
  const drawerGroups = staffLinks.length ? [...groups,{label:'Equipe',links:staffLinks}] : groups;
  const results = term ? [...menuDestinations,...staffLinks].filter(destination => simplify(destination.label).includes(term)) : [];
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

  if (!open) return null;
  return <Modal visible transparent onRequestClose={close}>
    <View style={styles.scrim}>
      <MotionIn x={-240} y={0} style={styles.drawer}>
      <SafeAreaView style={{flex:1,backgroundColor:colors.bg,borderColor:colors.border,borderRightWidth:1}} edges={['top', 'bottom', 'left']}>
        <View style={styles.drawerHeader} {...swipe.panHandlers}>
          <View style={{flexDirection:'row',alignItems:'center',gap:9}}>
            <Ionicons name="cloud" size={24} color={colors.accent}/>
            <Text accessibilityRole="header" style={{color:colors.fg,fontSize:21,fontWeight:'800'}}>Menu</Text>
          </View>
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
              {drawerGroups.map(group => group.label ? (
                <View key={group.label} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === group.label }} style={styles.row}
                    onPress={() => setExpanded(expanded === group.label ? null : group.label ?? null)}>
                    <Text style={{ flex: 1, color: colors.fg, fontWeight: '800' }}>{group.label}</Text>
                    <Ionicons name={expanded === group.label ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                  </Pressable>
                  {expanded === group.label && <View style={{ paddingBottom: 6 }}>{group.links.map(row)}</View>}
                </View>
              ) : <View key={group.links[0].path}>{group.links.map(row)}</View>)}
            </View>
            <Pressable accessibilityRole="button" style={styles.row} onPress={logout}>
              <Ionicons name="log-out-outline" color={colors.accent} size={20} />
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Sair da conta</Text>
            </Pressable>
          </>}
        </ScrollView>
      </SafeAreaView>
      </MotionIn>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={close} style={{ flex: 1 }} />
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  topBar: { minHeight: 55, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  topActions: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 14 },
  brand: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, borderWidth: 1.5, borderRadius: 12, minWidth: 19, minHeight: 18, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 3, gap: 4, borderTopWidth: StyleSheet.hairlineWidth },
  dockItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 10 },
  scrim: { flex: 1, flexDirection: 'row', backgroundColor: '#0008' },
  drawer: { width: '82%', maxWidth: 352, height: '100%', borderRightWidth: 1, elevation: 8 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  drawerContent: { paddingHorizontal: 14, paddingBottom: 22, gap: 11 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 12, gap: 9, borderRadius: 16, borderWidth: 1 },
  searchInput: { flex: 1, minHeight: 44, paddingRight: 8, fontSize: 14 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  shortcut: { flexBasis: '46%',flexGrow:1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 14, borderWidth: 1 },
  group: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 47, gap: 9, paddingHorizontal: 9, borderRadius: 13 },
  menuGlyph: { width: 31, height: 31, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
