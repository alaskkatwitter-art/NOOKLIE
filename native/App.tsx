import React,{useRef,useState} from 'react';
import {Animated,FlatList,Image,Modal,Pressable,RefreshControl,ScrollView,StatusBar,StyleSheet,Text,TextInput,View,useColorScheme} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
const tabs=[{name:'Início',icon:'⌂'},{name:'Explorar',icon:'⌕'},{name:'Biblioteca',icon:'▤'},{name:'Chat',icon:'◌'},{name:'Perfil',icon:'◎'}];
const posts=[{id:'1',name:'Nooklie',handle:'nooklie',body:'Bem-vinda ao seu refúgio de histórias. Qual foi a última história que fez você perder a noção do tempo?',likes:12},{id:'2',name:'Clube de leitura',handle:'clube',body:'Uma nova semana, uma nova leitura. Compartilhe suas descobertas literárias com a comunidade.',likes:8},{id:'3',name:'Diário de escrita',handle:'diario',body:'Cada palavra é um pequeno passo. O que você está escrevendo hoje?',likes:5}];
const books=[{id:'a',title:'Entre nuvens',genre:'Romance',color:'#b97f9e'},{id:'b',title:'O jardim da lua',genre:'Fantasia',color:'#777da8'},{id:'c',title:'Cartas de inverno',genre:'Drama',color:'#73969b'}];
function Post({item,fg,muted,surface,border}:{item:typeof posts[number],fg:string,muted:string,surface:string,border:string}){const [liked,setLiked]=useState(false);const scale=useRef(new Animated.Value(1)).current;return <View style={[s.post,{backgroundColor:surface,borderColor:border}]}><View style={s.line}><View style={s.avatar}><Text style={{color:'#8e365f',fontSize:20}}>☁</Text></View><View style={{flex:1}}><Text style={{color:fg,fontWeight:'700'}}>{item.name}</Text><Text style={{color:muted}}>@{item.handle} · exemplo</Text></View></View><Text style={{color:fg,fontSize:16,lineHeight:24,marginVertical:14}}>{item.body}</Text><Pressable accessibilityRole="button" accessibilityLabel="Curtir publicação" accessibilityState={{selected:liked}} onPress={()=>{setLiked(v=>!v);Animated.sequence([Animated.timing(scale,{toValue:1.35,duration:110,useNativeDriver:true}),Animated.spring(scale,{toValue:1,useNativeDriver:true})]).start()}}><Animated.Text style={{color:liked?'#dc5797':muted,fontSize:21,transform:[{scale}]}}>{liked?'♥':'♡'} {item.likes+(liked?1:0)}</Animated.Text></Pressable></View>}
function PreviewApp({ onBack }: { onBack: () => void }){const [tab,setTab]=useState('Início');const [drawer,setDrawer]=useState(false);const [query,setQuery]=useState('');const [refresh,setRefresh]=useState(false);const [saved,setSaved]=useState<string[]>(['a']);const [reading,setReading]=useState<string|null>(null);const [draft,setDraft]=useState('');const dark=useColorScheme()==='dark';const bg=dark?'#19151c':'#fff8fb',fg=dark?'#fff4fa':'#33252e',muted=dark?'#c3aebd':'#78636f',surface=dark?'#28212c':'#ffffff',border=dark?'#443541':'#f0dfe8',accent=dark?'#ffb6d9':'#a33e70';const go=(t:string)=>{setTab(t);setDrawer(false);setReading(null)};const title=(v:string)=><Text style={[s.title,{color:fg}]}>{v}</Text>;const note=(v:string)=><Text style={{color:muted,lineHeight:22}}>{v}</Text>;const bookList=(list:typeof books)=><View style={{gap:12}}>{list.map(b=><View key={b.id} style={[s.line,{backgroundColor:surface,padding:12,borderRadius:16}]}><Pressable onPress={()=>setReading(b.title)} style={[s.cover,{backgroundColor:b.color}]}><Text style={{color:'white',fontWeight:'700',textAlign:'center'}}>{b.title}</Text></Pressable><View style={{flex:1}}><Text style={{color:fg,fontWeight:'700',fontSize:17}}>{b.title}</Text>{note(b.genre+' · demonstração')}<Pressable onPress={()=>setReading(b.title)}><Text style={{color:accent,marginTop:8}}>Ler amostra</Text></Pressable></View><Pressable accessibilityLabel="Salvar livro" onPress={()=>setSaved(v=>v.includes(b.id)?v.filter(x=>x!==b.id):[...v,b.id])}><Text style={{color:accent,fontSize:25}}>{saved.includes(b.id)?'♥':'♡'}</Text></Pressable></View>)}</View>;
return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:bg}}><StatusBar barStyle={dark?'light-content':'dark-content'}/><View style={[s.header,{borderColor:border}]}><Pressable accessibilityLabel="Abrir menu" onPress={()=>setDrawer(true)}><Text style={{color:fg,fontSize:26}}>☰</Text></Pressable><Text style={{color:accent,fontSize:26,fontWeight:'800'}}>☁ nooklie</Text><Pressable accessibilityLabel="Explorar" onPress={()=>go('Explorar')}><Text style={{color:fg,fontSize:27}}>⌕</Text></Pressable></View><View style={{paddingHorizontal:16,paddingVertical:7,backgroundColor:surface}}><Text style={{color:muted,fontSize:12}}>NATIVE PILOTO · conteúdo fictício, sem conexão à conta real</Text></View>{reading?<ScrollView contentContainerStyle={s.content}><Pressable onPress={()=>setReading(null)}><Text style={{color:accent}}>‹ Voltar</Text></Pressable>{title(reading)}{note('Capítulo 1 · Amostra de leitura')}<Text style={{color:fg,fontSize:20,lineHeight:34}}>A manhã chegou devagar, como uma página que se abre. Pela janela, as nuvens pareciam guardar histórias que ninguém ainda havia contado.</Text></ScrollView>:tab==='Início'?<FlatList data={posts} keyExtractor={x=>x.id} contentContainerStyle={s.content} ListHeaderComponent={<View style={{gap:8,marginBottom:8}}>{title('Seu refúgio')}{note('Histórias, palavras e novas descobertas.')}</View>} renderItem={({item})=><Post item={item} fg={fg} muted={muted} surface={surface} border={border}/>} refreshControl={<RefreshControl refreshing={refresh} onRefresh={()=>{setRefresh(true);setTimeout(()=>setRefresh(false),450)}} tintColor={accent}/>}/>:<ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{title(tab)}{tab==='Explorar'?<><TextInput value={query} onChangeText={setQuery} placeholder="Buscar histórias" placeholderTextColor={muted} style={[s.input,{color:fg,backgroundColor:surface,borderColor:border}]}/>{bookList(books.filter(b=>(b.title+' '+b.genre).toLowerCase().includes(query.toLowerCase())))}</>:tab==='Biblioteca'?<>{note('Suas leituras salvas nesta sessão.')}{bookList(books.filter(b=>saved.includes(b.id)))}</>:tab==='Chat'?<>{note('As conversas reais serão disponibilizadas após a integração segura.')}<View style={[s.post,{backgroundColor:surface,borderColor:border}]}>{note('Nenhuma conversa conectada.')}</View></>:tab==='NookDocs'?<>{note('Rascunho experimental em memória. Não use para textos importantes.') }<TextInput multiline value={draft} onChangeText={setDraft} placeholder="Comece a escrever..." placeholderTextColor={muted} style={[s.input,{color:fg,backgroundColor:surface,borderColor:border,minHeight:240,textAlignVertical:'top'}]}/></>:<><View style={[s.post,{backgroundColor:surface,borderColor:border,alignItems:'center',gap:12}]}><View style={[s.avatar,{width:72,height:72}]}><Text style={{fontSize:36,color:accent}}>☁</Text></View>{title('Perfil experimental')}{note('Conta não conectada')}</View></>}</ScrollView>}<View style={[s.nav,{backgroundColor:surface,borderColor:border}]}>{tabs.map(t=><Pressable key={t.name} accessibilityRole="tab" accessibilityLabel={t.name} accessibilityState={{selected:tab===t.name}} onPress={()=>go(t.name)} style={s.tab}><Text style={{color:tab===t.name?accent:muted,fontSize:27,fontWeight:tab===t.name?'700':'400'}}>{t.icon}</Text></Pressable>)}</View><Modal visible={drawer} transparent animationType="fade" onRequestClose={()=>setDrawer(false)}><View style={{flex:1,flexDirection:'row',backgroundColor:'#0007'}}><SafeAreaView style={{width:'76%',backgroundColor:bg,padding:20,gap:16}}>{title('Nooklie')}{[...tabs.map(t=>t.name),'NookDocs'].map(t=><Pressable key={t} onPress={()=>go(t)} style={{paddingVertical:10}}><Text style={{color:tab===t?accent:fg,fontSize:18}}>{t}</Text></Pressable>)}{note('Ambiente de demonstração')}<Pressable accessibilityRole="button" onPress={onBack}><Text style={{color:accent,fontSize:18}}>Voltar ao login</Text></Pressable></SafeAreaView><Pressable accessibilityLabel="Fechar menu" onPress={()=>setDrawer(false)} style={{flex:1}}/></View></Modal></SafeAreaView></SafeAreaProvider>}
const s=StyleSheet.create({header:{paddingHorizontal:20,paddingVertical:13,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:StyleSheet.hairlineWidth},content:{padding:16,gap:14},title:{fontSize:28,fontWeight:'700'},post:{padding:16,borderRadius:18,borderWidth:1,marginBottom:10},line:{flexDirection:'row',alignItems:'center',gap:12},avatar:{width:44,height:44,borderRadius:40,backgroundColor:'#f8dce9',alignItems:'center',justifyContent:'center'},cover:{width:72,height:100,borderRadius:8,padding:8,justifyContent:'center'},input:{borderWidth:1,borderRadius:14,padding:14,fontSize:16},nav:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth},tab:{flex:1,alignItems:'center',paddingVertical:13}});
const API_ORIGIN = 'https://nooklie.app';
const PILOT_ERRORS: Partial<Record<number, string>> = {
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Esta conta não tem acesso ao piloto.',
  404: 'O servidor do piloto ainda não está disponível.',
};

type Profile = {
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
};

type FeedPost = {
  id: string;
  body?: string | null;
  content?: string | null;
  author?: Profile | null;
  image_url?: string | null;
  media?: { media_type: string; media_url: string }[];
  repost?: { id: string; author?: Profile | null };
};

type FeedPage = { posts: FeedPost[]; next_cursor: string | null };
type PilotSession = { user: Profile; feed: FeedPage };

class PilotError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function pilotRequest(path: string, options: { method?: 'POST'; body?: string } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(API_ORIGIN + path, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: options.body
        ? { Accept: 'application/json', 'Content-Type': 'application/json' }
        : { Accept: 'application/json' },
    });
  } catch {
    throw new Error('Não foi possível conectar ao Nooklie. Tente novamente.');
  } finally {
    clearTimeout(timeout);
  }
}

async function loadPilot(resource: 'profile' | 'feed', cursor?: string) {
  const page = cursor ? '&before=' + encodeURIComponent(cursor) : '';
  const response = await pilotRequest('/api/native/pilot?resource=' + resource + page);
  if (!response.ok) {
    const message = PILOT_ERRORS[response.status] ?? 'Não foi possível carregar o piloto. Tente novamente.';
    throw new PilotError(message, response.status);
  }
  return response.json();
}

async function loadFeed(cursor?: string): Promise<FeedPage> {
  const data = await loadPilot('feed', cursor);
  if (!Array.isArray(data?.posts) || data.posts.some(
    (item: unknown) => !item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string',
  )) {
    throw new Error('O servidor enviou uma resposta inválida para o feed.');
  }
  return {
    posts: data.posts,
    next_cursor: typeof data.next_cursor === 'string' ? data.next_cursor : null,
  };
}

function postKey(item: FeedPost) {
  return item.repost ? 'repost:' + item.repost.id : 'post:' + item.id;
}

function imageUri(value?: string | null) {
  if (value?.startsWith('/') && !value.startsWith('//')) return API_ORIGIN + value;
  if (value?.startsWith(API_ORIGIN + '/')) return value;
}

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

function PilotPost({ item, colors }: { item: FeedPost; colors: ReturnType<typeof usePilotColors> }) {
  const avatar = imageUri(item.author?.avatar_url);
  const image = imageUri(item.media?.find(media => media.media_type === 'image')?.media_url)
    ?? imageUri(item.image_url);
  const body = item.body?.trim() || item.content?.trim();
  const reposter = displayName(item.repost?.author);

  return (
    <View style={[s.post, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {reposter ? <Text style={{ color: colors.muted, marginBottom: 10 }}>{reposter} republicou</Text> : null}
      <View style={s.line}>
        {avatar ? (
          <Image source={{ uri: avatar }} style={s.avatar} />
        ) : (
          <View style={s.avatar}><Text style={{ color: '#8e365f', fontSize: 20 }}>☁</Text></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.fg, fontWeight: '700' }}>{displayName(item.author) || 'Publicação'}</Text>
          {item.author?.username ? <Text style={{ color: colors.muted }}>@{item.author.username}</Text> : null}
        </View>
      </View>
      {body ? <Text style={{ color: colors.fg, fontSize: 16, lineHeight: 24, marginTop: 12 }}>{body}</Text> : null}
      {image && <Image source={{ uri: image }} accessibilityLabel="Imagem da publicação"
        style={{ width: '100%', aspectRatio: 1.5, borderRadius: 12, marginTop: 12 }} resizeMode="contain" />}
      {!body && !image && <Text style={{ color: colors.muted, marginTop: 12 }}>Abra o Nooklie na web para ver o conteúdo desta publicação.</Text>}
    </View>
  );
}

function PilotFeed({ session, onExit }: {
  session: PilotSession;
  onExit: (message: string) => void;
}) {
  const colors = usePilotColors();
  const [page, setPage] = useState(session.feed);
  const [action, setAction] = useState<'refresh' | 'more' | 'logout' | null>(null);
  const [error, setError] = useState('');
  const [failedPage, setFailedPage] = useState(false);
  const pending = useRef(false);
  const currentPage = useRef(session.feed);

  async function updateFeed(mode: 'refresh' | 'more') {
    const previous = currentPage.current;
    if (pending.current || (mode === 'more' && !previous.next_cursor)) return;
    pending.current = true;
    setAction(mode);
    setError('');
    setFailedPage(false);

    try {
      const next = await loadFeed(mode === 'more' ? previous.next_cursor ?? undefined : undefined);
      const merged = mode === 'refresh' ? next.posts : [...previous.posts, ...next.posts];
      const unique = new Map(merged.map(post => [postKey(post), post]));
      currentPage.current = {
        posts: [...unique.values()],
        next_cursor: mode === 'more' && next.next_cursor === previous.next_cursor ? null : next.next_cursor,
      };
      setPage(currentPage.current);
    } catch (error) {
      if (error instanceof PilotError && [401, 403].includes(error.status)) {
        onExit(error.message);
      } else if (mode === 'more') {
        setFailedPage(true);
      } else {
        setError(errorMessage(error));
      }
    } finally {
      pending.current = false;
      setAction(null);
    }
  }

  async function logout() {
    if (pending.current) return;
    pending.current = true;
    setAction('logout');
    setError('');
    try {
      const response = await pilotRequest('/api/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401) throw new Error();
      onExit('');
    } catch {
      setError('Não foi possível encerrar a sessão. Tente novamente.');
    } finally {
      pending.current = false;
      setAction(null);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
      <View style={[s.header, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Text style={{ color: colors.accent, fontSize: 24, fontWeight: '800' }}>☁ nooklie</Text>
        <Pressable accessibilityRole="button" disabled={action !== null} onPress={logout} hitSlop={12}>
          <Text style={{ color: colors.accent }}>{action === 'logout' ? 'Saindo…' : 'Sair'}</Text>
        </Pressable>
      </View>
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, padding: 16 }}>{error}</Text> : null}
      <FlatList
        data={page.posts}
        keyExtractor={postKey}
        contentContainerStyle={s.content}
        renderItem={({ item }) => <PilotPost item={item} colors={colors} />}
        ListHeaderComponent={<Text style={[s.title, { color: colors.fg, marginBottom: 8 }]}>
          {displayName(session.user) ? 'Olá, ' + displayName(session.user) : 'Seu feed'}
        </Text>}
        ListEmptyComponent={<Text style={{ color: colors.muted }}>Nenhuma publicação por aqui ainda.</Text>}
        refreshControl={<RefreshControl refreshing={action === 'refresh'} onRefresh={() => updateFeed('refresh')}
          tintColor={colors.accent} colors={[colors.accent]} />}
        onEndReached={() => { if (!failedPage) void updateFeed('more'); }}
        ListFooterComponent={action === 'more' ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Carregando publicações…</Text>
        ) : failedPage ? (
          <Pressable accessibilityRole="button" onPress={() => updateFeed('more')}>
            <Text style={{ color: colors.accent, paddingVertical: 12 }}>Tentar carregar mais publicações</Text>
          </Pressable>
        ) : null}
      />
    </SafeAreaView>
  );
}

export default function App() {
  const colors = usePilotColors();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<PilotSession | null>(null);
  const [demo, setDemo] = useState(false);
  const loggingIn = useRef(false);
  const canLogin = Boolean(username.trim() && password) && !busy;

  async function login() {
    if (!canLogin || loggingIn.current) return;
    loggingIn.current = true;
    setBusy(true);
    setError('');
    let signedIn = false;

    try {
      const response = await pilotRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(typeof result?.error === 'string' ? result.error : 'Não foi possível entrar. Tente novamente.');
      }
      signedIn = true;
      setPassword('');
      const profile = await loadPilot('profile');
      if (!profile?.authenticated || !profile.user || typeof profile.user !== 'object') {
        throw new Error('O servidor enviou uma resposta inválida para o perfil.');
      }
      const feed = await loadFeed();
      setSession({ user: profile.user, feed });
    } catch (error) {
      setError(errorMessage(error));
      if (signedIn) await pilotRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    } finally {
      loggingIn.current = false;
      setBusy(false);
    }
  }

  if (demo) return <PreviewApp onBack={() => setDemo(false)} />;

  return (
    <SafeAreaProvider>
      {session ? <PilotFeed session={session} onExit={message => { setSession(null); setError(message); }} /> : (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar barStyle={colors.dark ? 'light-content' : 'dark-content'} />
          <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: 'center' }}
            keyboardShouldPersistTaps="handled">
            <Text style={{ fontSize: 42, color: colors.accent, textAlign: 'center' }}>☁ nooklie</Text>
            <Text style={[s.title, { color: colors.fg }]}>Acesso experimental</Text>
            <Text style={{ color: colors.muted }}>Entre com uma conta autorizada para testar o app.</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} autoComplete="username" value={username}
              onChangeText={setUsername} placeholder="Nome de usuário" accessibilityLabel="Nome de usuário"
              placeholderTextColor={colors.muted} editable={!busy}
              style={[s.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.fg }]} />
            <TextInput secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword}
              placeholder="Senha" accessibilityLabel="Senha" placeholderTextColor={colors.muted} editable={!busy}
              onSubmitEditing={login} style={[s.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.fg }]} />
            <Pressable accessibilityRole="button" disabled={!canLogin} onPress={login}
              style={{ backgroundColor: '#a33e70', padding: 16, borderRadius: 14, opacity: canLogin ? 1 : 0.5 }}>
              <Text style={{ color: 'white', textAlign: 'center' }}>{busy ? 'Entrando…' : 'Entrar'}</Text>
            </Pressable>
            {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setPassword(''); setDemo(true); }}>
              <Text style={{ color: colors.accent, textAlign: 'center' }}>Abrir demonstração sem conta</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
