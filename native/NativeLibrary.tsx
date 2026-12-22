import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, BackHandler, FlatList, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { NativeReader, type Chapter, type PilotColors } from './NativeReader';
import { contentUri, loadPilot, PilotError, queryPath, send } from './pilot-api';
import { NativeReport } from './NativeSafety';
import { Glyph, RailTabs, type Colors, type Navigate } from './NativeUI';

type Author = { username?: string; display_name?: string };
type LibraryBook = {
  story_id: string; title: string; cover_url?: string; author?: Author;
  chapter_id?: string; progress_percent?: number; reading_completed?: boolean;
  reading_status?:ReadingStatus|null; has_favorite_chapter?:boolean;
};
const readingStatuses = {unread:'Quero ler',reading:'Lendo',completed:'Já li'} as const;
type ReadingStatus = keyof typeof readingStatuses;
function readingStatus(item:LibraryBook):ReadingStatus {
  return item.reading_status ?? (item.reading_completed ? 'completed' : item.chapter_id ? 'reading' : 'unread');
}
type Story = {
  id: string; title: string; description?: string; author?: Author;
  rating?: string; content_warnings?: string; has_content_warnings?: boolean;
};
type StoryScreen = { story: Story; chapters: Chapter[] };

function authorName(author?: Author) {
  return author?.display_name || author?.username;
}

function Action({ label, colors, onPress }: { label: string; colors: PilotColors; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ paddingVertical: 8 }}>
    <Text style={{ color: colors.accent, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

export function NativeLibrary({ colors, onExit, onBack, queue, initialStory, initialChapter, navigate, account }: {
  colors: Colors;
  navigate: Navigate;
  account?: string;
  initialStory?: string;
  initialChapter?: string;
  onExit: (message: string) => void;
  onBack: () => void;
  queue: React.RefObject<Promise<void>>;
}) {
  const [layout,setLayout]=useState('Grade');
  const {width}=useWindowDimensions();
  const cols=width>=660 ? 5 : 3;
  const choices=['Grade','Estante','Lombadas'];
  useEffect(()=>{
    if (!account) return;
    let active=true;
    void AsyncStorage.getItem('nooklie:library-view:'+account).then(value=>{
      if(active && (value==='Grade' || value==='Estante' || value==='Lombadas')) setLayout(value);
    }).catch(()=>{});
    return ()=>{active=false;};
  },[account]);
  function changeLayout(value:string) {
    setLayout(value);
    if(account) void AsyncStorage.setItem('nooklie:library-view:'+account,value).catch(()=>{});
  }
  const [items, setItems] = useState<LibraryBook[]>([]);
  const [query, setQuery] = useState('');
  const [searching,setSearching] = useState(false);
  const [manage,setManage] = useState(false);
  const [filter,setFilter] = useState('Todas');
  const mutation = useRef(false);
  const [savingId,setSavingId] = useState<string>();

  async function changeBook(item:LibraryBook,status?:ReadingStatus) {
    if(mutation.current) return;
    mutation.current=true;setSavingId(item.story_id);
    try {
      if(status) {
        await send('/api/library',{story_id:item.story_id,reading_status:status},'PATCH');
        setItems(old=>old.map(row=>row.story_id===item.story_id ? {...row,reading_status:status} : row));
      } else {
        await send('/api/library',{story_id:item.story_id},'DELETE');
        setItems(old=>old.filter(row=>row.story_id!==item.story_id));
      }
    } catch(failure) {
      Alert.alert('Não foi possível atualizar a biblioteca',failure instanceof Error ? failure.message : 'Tente novamente.');
    } finally {mutation.current=false;setSavingId(undefined);}
  }
  const [book, setBook] = useState<LibraryBook | null>(()=>initialStory ? {story_id:initialStory,title:'História'} : null);
  const [detail, setDetail] = useState<StoryScreen | null>(null);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [savingBook,setSavingBook] = useState(false);
  const [bookFeedback,setBookFeedback] = useState('');
  const [report,setReport] = useState(false);

  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    async function load() {
      try {
        if (book) {
          const data = await loadPilot('story', { id: book.story_id });
          if (data?.story?.id !== book.story_id || !Array.isArray(data.chapters)) throw new Error('Obra indisponível.');
          if (active) setDetail(data);
        } else {
          await queue.current;
          if (!active) return;
          const data = await loadPilot('library');
          if (!Array.isArray(data?.items)) throw new Error('A biblioteca não pôde ser carregada.');
          if (active) setItems(data.items.filter((item: LibraryBook) => item?.story_id && item.title));
        }
      } catch (failure) {
        if (!active) return;
        if (failure instanceof PilotError && failure.status===401) exit.current(failure.message);
        else setError(failure instanceof Error ? failure.message : 'Tente novamente.');
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [book, revision, queue]);

  async function saveBook() {
    if (!book || savingBook) return;
    setSavingBook(true);
    setBookFeedback('');
    try {
      await send('/api/library', { story_id:book.story_id });
      setBookFeedback('História salva na Biblioteca.');
    } catch (failure) {
      setBookFeedback(failure instanceof Error ? failure.message : 'Não foi possível salvar a história.');
    } finally {setSavingBook(false);}
  }

  function back() {
    if (chapter) {
      setChapter(null);
    } else if (book && initialStory) {
      onBack();
    } else if (book) {
      setBook(null);
      setDetail(null);
      setError('');
    } else {
      onBack();
    }
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [book, chapter, initialStory, onBack]);

  const heading = book ? detail?.story.title ?? book.title : 'Histórias salvas';
  const previous = chapter && detail?.chapters[detail.chapters.findIndex(item => item.id === chapter.id) - 1];
  const next = chapter && detail?.chapters[detail.chapters.findIndex(item => item.id === chapter.id) + 1];
  const retry = () => setRevision(value => value + 1);
  const resume = detail?.chapters.find(item => item.id === initialChapter || item.id === book?.chapter_id);
  const warn = !!(detail?.story.content_warnings || detail?.story.has_content_warnings || /18/.test(detail?.story.rating ?? ''));
  const canRead = !warn || acknowledged;
  const term = query.trim().toLocaleLowerCase();
  const visible = items.filter(item=>{
    if (!`${item.title} ${authorName(item.author) ?? ''}`.toLocaleLowerCase().includes(term)) return false;
    if (filter==='Favoritas') return item.has_favorite_chapter;
    return filter==='Todas' || readingStatuses[readingStatus(item)]===filter;
  });

  return <View style={{ flex: 1 }}>
    <View style={{paddingHorizontal:16,paddingVertical:book ? 10 : 7,borderBottomWidth:book ? 1 : 0,borderColor:colors.border,
      flexDirection:book ? 'column' : 'row',alignItems:book ? 'stretch' : 'center',gap:7}}>
      {book && <Action colors={colors} label={chapter ? '‹ Sumário' : '‹ Biblioteca'} onPress={back} />}
      <Text accessibilityRole="header" numberOfLines={2} style={{ color: colors.fg, fontWeight: '800', fontSize: chapter ? 17 : 23,flex:1 }}>{heading}</Text>
      {!book && <>
        <Glyph colors={colors} label={searching ? 'Fechar busca' : 'Buscar na biblioteca'} icon={searching ? 'close' : 'search-outline'}
          onPress={()=>{if(searching)setQuery('');setSearching(!searching);}}/>
        <Action colors={colors} label={manage ? 'Concluir' : 'Editar'} onPress={()=>setManage(!manage)}/>
      </>}
    </View>
    {chapter && book ? <>
      <NativeReader key={chapter.id} chapter={chapter} storyId={book.story_id} colors={colors} onExit={onExit} queue={queue} />
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', minHeight: 36 }}>
        {previous ? <Action label="‹ Anterior" colors={colors} onPress={() => setChapter(previous)} /> : <View />}
        {next && <Action label="Próximo ›" colors={colors} onPress={() => setChapter(next)} />}
      </View>
    </> : book ? <FlatList data={canRead ? detail?.chapters ?? [] : []} keyExtractor={item => item.id}
      contentContainerStyle={{ padding: 18, gap: 9 }}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 10 }}>
        {busy && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Carregando obra…</Text>}
        {!!error && <><Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text><Action label="Tentar novamente" colors={colors} onPress={retry} /></>}
        {detail && <>
          {!!authorName(detail.story.author) && <Text style={{ color: colors.muted }}>{authorName(detail.story.author)}</Text>}
          {!!detail.story.description && <Text style={{ color: colors.fg, lineHeight: 23 }}>{detail.story.description}</Text>}
          <Action colors={colors} label="Registrar leitura no NookView" onPress={()=>navigate(queryPath('/nookview/editar',{historia:detail.story.id}))}/>
          <Action colors={colors} label="Adicionar a uma lista" onPress={()=>navigate(queryPath('/listas-de-leitura',{story:detail.story.id}))}/>
          <Action colors={colors} label="Denunciar história" onPress={()=>setReport(true)}/>
          {report && <NativeReport colors={colors} type="story" id={detail.story.id} close={()=>setReport(false)}/>}
          {!!detail.story.rating && <Text style={{ color: colors.muted }}>Classificação {detail.story.rating}</Text>}
          {initialStory && !savingBook && !bookFeedback && <Action colors={colors} label="Salvar na Biblioteca" onPress={()=>void saveBook()}/>}
          {!!bookFeedback && <Text accessibilityLiveRegion="polite" style={{color:colors.muted}}>{bookFeedback}</Text>}
          {initialStory && !!bookFeedback && bookFeedback!=='História salva na Biblioteca.' &&
            <Action colors={colors} label="Tentar salvar novamente" onPress={()=>void saveBook()}/>}

          {warn && <View style={{ padding: 14, gap: 8, backgroundColor: colors.surface, borderRadius: 12 }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Aviso de conteúdo</Text>
            <Text style={{ color: colors.fg }}>{detail.story.content_warnings || (detail.story.has_content_warnings
              ? 'A obra contém temas sensíveis.' : 'A obra é indicada para maiores de 18 anos.')}</Text>
            {!canRead && <Action colors={colors} label="Continuar para o sumário" onPress={() => setAcknowledged(true)} />}
          </View>}
          {canRead && resume && <Action colors={colors} label={`Continuar leitura · ${resume.title}`} onPress={() => setChapter(resume)} />}
          {canRead && <Text accessibilityRole="header" style={{ color: colors.fg, fontWeight: '800', fontSize: 19 }}>Sumário</Text>}
        </>}
      </View>}
      ListEmptyComponent={detail && canRead && !detail.chapters.length ? <Text style={{ color: colors.muted }}>Nenhum capítulo publicado.</Text> : null}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => setChapter(item)}
        style={{ borderRadius: 12, padding: 14, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.fg, fontWeight: '600' }}>{item.title}</Text>
      </Pressable>} /> : <>
      {searching && <TextInput accessibilityLabel="Buscar na biblioteca" placeholder="Buscar na biblioteca" placeholderTextColor={colors.muted}
        autoFocus value={query} onChangeText={setQuery} style={{marginHorizontal:16,marginBottom:6,padding:12,borderRadius:10,
          borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,color:colors.fg}}/>}
      <RailTabs colors={colors} items={choices} value={layout} change={changeLayout}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{gap:7,paddingHorizontal:16,paddingVertical:10}}>
        {['Todas',...Object.values(readingStatuses),'Favoritas'].map(label=><Pressable key={label} accessibilityRole="button"
          accessibilityState={{selected:filter===label}} onPress={()=>setFilter(label)}
          style={{minHeight:42,paddingHorizontal:13,justifyContent:'center',borderRadius:13,
            backgroundColor:filter===label ? colors.accent : colors.surface}}>
          <Text style={{color:filter===label ? colors.onAccent : colors.muted,fontSize:13,fontWeight:'700'}}>{label}</Text>
        </Pressable>)}
      </ScrollView>
      <FlatList key={layout+cols} data={visible} numColumns={layout==='Lombadas' ? cols+2 : cols}
        keyExtractor={item => item.story_id} style={{flex:1}}
        contentContainerStyle={{padding:16,gap:12}}
        columnWrapperStyle={{gap:8,borderBottomWidth:layout==='Grade' ? 0 : 7,borderColor:colors.border,paddingBottom:layout==='Grade' ? 0 : 5,alignItems:'flex-end'}}
        keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={busy} onRefresh={retry}
          tintColor={colors.accent} colors={[colors.accent]}/>}
        ListHeaderComponent={error ? <><Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{error}</Text>
          <Action label="Tentar novamente" colors={colors} onPress={retry}/></> : null}
        ListEmptyComponent={!busy && !error ? <Text style={{color:colors.muted}}>{term ? 'Nenhuma obra encontrada.' : 'Sua biblioteca está vazia.'}</Text> : null}
        renderItem={({item,index})=>{
          const uri=contentUri(item.cover_url);
          const spine=layout==='Lombadas';
          const shelf=layout==='Estante';
          const count=spine ? cols+2 : cols;
          const tileWidth=(width-32-8*(count-1))/count;
          const status=readingStatus(item);
          const percent=Math.min(100,Math.max(0,Math.round(item.progress_percent || 0)));
          const progress=readingStatuses[status]+(status==='reading' && percent ? ' · '+percent+'%' : '');
          const removed=()=>Alert.alert('Remover da biblioteca?',item.title,[
            {text:'Cancelar',style:'cancel'},
            {text:'Remover',style:'destructive',onPress:()=>void changeBook(item)},
          ]);
          const editStatus=()=>Alert.alert('Status de leitura',item.title,
            Object.entries(readingStatuses).map(([key,text])=>({text,onPress:()=>void changeBook(item,key as ReadingStatus)})),{cancelable:true});
          return <View style={{width:tileWidth,gap:5,alignSelf:'stretch'}}>
            <Pressable accessibilityRole="button" accessibilityLabel={[item.title,authorName(item.author),progress].filter(Boolean).join(', ')}
              onPress={()=>{setAcknowledged(false);setBook(item);}}
              style={{minHeight:44,gap:5,borderRadius:spine ? 5 : 9,overflow:'hidden',
                backgroundColor:spine ? index%2 ? colors.border : colors.surface : 'transparent'}}>
            {spine ? <View style={{height:Math.min(220,tileWidth*3.5)+(index%3)*7,justifyContent:'center',alignItems:'center',
              borderLeftWidth:4,borderColor:colors.accent}}>
              <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',width:Math.min(190,tileWidth*3),textAlign:'center',
                transform:[{rotate:'-90deg'}]}}>{item.title}</Text>
            </View> : <>
              {uri ? <Image source={{uri}} resizeMode={shelf ? 'contain' : 'cover'}
                style={{width:'100%',height:tileWidth*1.48,borderRadius:shelf ? 4 : 8,backgroundColor:colors.surface}}/> :
                <View style={{height:tileWidth*1.4,justifyContent:'center',padding:8,backgroundColor:colors.border}}>
                  <Text numberOfLines={4} style={{color:colors.fg,fontWeight:'700',textAlign:'center'}}>{item.title}</Text>
                </View>}
              <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:13}}>{item.title}</Text>
            </>}
            </Pressable>
            {(manage || !spine) && <Pressable accessibilityRole="button" accessibilityLabel={manage ? 'Remover '+item.title : 'Mudar status de '+item.title}
              disabled={Boolean(savingId)} onPress={manage ? removed : editStatus}
              style={{minHeight:44,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:3,
                paddingHorizontal:4,borderWidth:1,borderColor:colors.border,borderRadius:9}}>
              <Text numberOfLines={1} style={{color:manage ? colors.error : status==='reading' ? colors.accent : colors.muted,
                fontSize:11,fontWeight:'700',flexShrink:1}}>{savingId===item.story_id ? 'Salvando…' : manage ? 'Remover' : progress}</Text>
              {!manage && <Ionicons name="chevron-down" size={10} color={colors.muted}/>}
            </Pressable>}
            {!spine && !manage && status==='reading' && percent>0 && <View accessibilityRole="progressbar"
              accessibilityValue={{min:0,max:100,now:percent}} style={{height:3,backgroundColor:colors.border,borderRadius:3,overflow:'hidden'}}>
              <View style={{width:`${percent}%`,height:3,backgroundColor:colors.accent}}/>
            </View>}
          </View>;
        }}/>
    </>}
  </View>;
}
