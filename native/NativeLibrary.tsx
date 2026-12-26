import { Alert, Timeline } from './NativeChrome';
import {LinearGradient} from 'expo-linear-gradient'
import {readingLabels,chapterPlainText,countChapterWords} from './reading-labels'
import {storyKinds} from '../lib/stories/metadata'
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Share, BackHandler, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { NativeReader, type Chapter, type PilotColors } from './NativeReader';
import { contentUri, loadPilot, PilotError, queryPath, send } from './pilot-api';
import { NativeReport } from './NativeSafety';
import { Avatar, Action as Button, Glyph, RailTabs, type Colors, type Navigate } from './NativeUI';

type Author = { avatar_url?:string; username?: string; display_name?: string };
type LibraryBook = {
  story_id: string; cover_orientation?:string; title: string; cover_url?: string; author?: Author;
  chapter_id?: string; progress_percent?: number; reading_completed?: boolean;
  reading_status?:ReadingStatus|null; has_favorite_chapter?:boolean;
};
const readingStatuses = {unread:'Quero ler',reading:'Lendo',completed:'Já li'} as const;
type ReadingStatus = keyof typeof readingStatuses;
function readingStatus(item:LibraryBook):ReadingStatus {
  return item.reading_status ?? (item.reading_completed ? 'completed' : item.chapter_id ? 'reading' : 'unread');
}
type Story = {
  status?:string; cover_url?:string; cover_orientation?:string; fandom?:string; genre?:string;story_kind?:keyof typeof storyKinds
  views_count?:number;readers_count?:number;liked?:boolean;likes?:number;coauthors?:Author[];tags?:{name:string;id:string}[]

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

export function NativeLibrary({ reading, colors, onExit, onBack, queue, initialStory, initialChapter, navigate, account }: {
  reading:(v:boolean)=>void;colors: Colors;
  navigate: Navigate;
  account?: string;
  initialStory?: string;
  initialChapter?: string;
  onExit: (message: string) => void;
  onBack: () => void;
  queue: React.RefObject<Promise<void>>;
}) {
  const [layout,setLayout]=useState('Estante');
  const {width}=useWindowDimensions();
  const cols=width>=660 ? 5 : 3;
  const spineCount=Math.max(4,Math.floor((width-24)/55));
  const picked=useRef(false);
  const choices=['Grade','Estante','Lombadas'];
  useEffect(()=>{
    if (!account) return;
    let active=true;
    void AsyncStorage.getItem('nooklie:library-view-v2:'+account).then(value=>{
      if(active && !picked.current && (value==='Grade' || value==='Estante' || value==='Lombadas')) setLayout(value);
    }).catch(()=>{});
    return ()=>{active=false;};
  },[account]);
  function changeLayout(value:string) {
    picked.current=true;setLayout(value);
    if(account) void AsyncStorage.setItem('nooklie:library-view-v2:'+account,value).catch(()=>{});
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

  const [saved,setSaved]=useState<string>()
  const [preview,setPreview]=useState(false)
  const [liking,setLiking]=useState(false)
  const [reverse,setReverse]=useState(false)
  const direct=useRef(initialChapter)
  const inChapter=!!chapter
  useEffect(()=>{reading(inChapter);return ()=>reading(false)},[inChapter,reading])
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
          if(!active)return
          const chapters:Chapter[]=data.chapters.filter((x:Chapter)=>x.published===undefined||!!x.published)
          setDetail({...data,chapters})
          setPreview(false);setReverse(false);setSaved(undefined);setBookFeedback('');setReport(false)
          if(chapters.length)void queue.current.then(()=>loadPilot('progress',{chapter:chapters[0].id,resume:'1'})).then(p=>{if(active)setSaved(p?.chapter_id)}).catch(()=>{})

        } else {
          await Promise.race([queue.current,new Promise(resolve=>setTimeout(resolve,900))]);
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
      setSaved(chapter.id);setChapter(null);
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
  const resume = detail?.chapters.find(item=>item.id===(direct.current||saved||book?.chapter_id))
  const labels=React.useMemo(()=>readingLabels(detail?.chapters||[]),[detail])
  const words=React.useMemo(()=>detail?.chapters.every(x=>typeof x.body==='string')?detail.chapters.reduce((n,x)=>n+countChapterWords(x.body||''),0):null,[detail])
  const sample=React.useMemo(()=>chapterPlainText(detail?.chapters[0]?.body||'').trim().slice(0,850),[detail])
  const story=detail?.story
  const landscape=story?.cover_orientation==='landscape'
  const cover=contentUri(story?.cover_url||book?.cover_url)
  const first=resume||detail?.chapters[0]
  async function like(){
    if(liking||!story)return
    setLiking(true)
    try{
      const value=await send<{likes:number;liked:boolean}>('/api/stories/'+encodeURIComponent(story.id)+'/like',{})
      setDetail(old=>old?.story.id===story.id?{...old,story:{...old.story,likes:value.likes,liked:value.liked}}:old)
    }catch{Alert.alert('Não foi possível atualizar a curtida.')}finally{setLiking(false)}
  }
  const warn = !!(detail?.story.content_warnings || detail?.story.has_content_warnings || /18/.test(detail?.story.rating ?? ''));
  const canRead = !warn || acknowledged;
  const term = query.trim().toLocaleLowerCase();
  const visible = items.filter(item=>{
    if (!`${item.title} ${authorName(item.author) ?? ''}`.toLocaleLowerCase().includes(term)) return false;
    if (filter==='Favoritas') return item.has_favorite_chapter;
    return filter==='Todas' || readingStatuses[readingStatus(item)]===filter;
  });

  useEffect(()=>{
    if(canRead&&direct.current&&resume?.id===direct.current){direct.current=undefined;setChapter(resume)}
  },[canRead,resume])
  if(chapter&&book&&detail)return <NativeReader key={chapter.id} chapter={chapter} storyId={book.story_id} colors={colors} onExit={onExit} queue={queue}
    title={heading} back={back} chapters={detail.chapters} go={setChapter} previous={previous||undefined} next={next||undefined}/>
  if(book)return <Timeline data={canRead?(reverse?[...(detail?.chapters||[])].reverse():detail?.chapters||[]):[]} keyExtractor={item=>item.id}
    contentContainerStyle={{paddingHorizontal:16,paddingTop:14,paddingBottom:30,gap:8,maxWidth:900,width:'100%',alignSelf:'center'}}
    ListHeaderComponent={<View style={{gap:16}}>
      {!initialStory&&<Action colors={colors} label="‹ Biblioteca" onPress={back}/>}
      {busy&&<Text style={{color:colors.muted}}>Carregando obra…</Text>}
      {!!error&&<><Text style={{color:colors.error}}>{error}</Text><Action colors={colors} label="Tentar novamente" onPress={retry}/></>}
      {story&&detail&&<>
        <View style={{gap:18}}>
          <View style={{alignItems:'center',gap:14,paddingTop:18}}>
            {cover&&<Image source={{uri:cover}} blurRadius={20} style={{position:'absolute',width:'100%',height:245,opacity:.36}}/>}
            <LinearGradient pointerEvents="none" colors={[colors.bg+'36',colors.bg]} style={{position:'absolute',width:'100%',height:246}}/>
            <View style={{width:landscape?'90%':width>=650?180:142,aspectRatio:landscape?1.5:2/3,borderRadius:12,overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:colors.surface}}>
              {cover?<Image source={{uri:cover}} style={{width:'100%',height:'100%'}} accessibilityLabel={'Capa de '+story.title}/>:<Ionicons name="book-outline" color={colors.accent} size={32}/>}
            </View>
            <View style={{width:'100%',alignItems:'center',gap:8}}>
              <Text style={{color:colors.accent,fontSize:12,fontWeight:'700'}}>{[story.story_kind&&storyKinds[story.story_kind],story.fandom||story.genre].filter(Boolean).join(' · ')}</Text>
              <Text accessibilityRole="header" style={{color:colors.fg,fontFamily:'nkoutfit',textAlign:'center',fontSize:25,lineHeight:30,letterSpacing:-.6}}>{story.title}</Text>
              {story.coauthors?.map(a=><Text key={a.username} style={{color:colors.accent}} onPress={()=>navigate('/perfil/'+encodeURIComponent(a.username||''))}>Com @{a.username}</Text>)}
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'}}>
                {!!story.status&&<Text style={{color:colors.dark?'#a7f3d0':'#126542',backgroundColor:'#34d39922',padding:6,borderRadius:15,fontSize:12}}>{story.status}</Text>}
                {!!story.rating&&<Text style={{color:colors.fg,fontSize:12,padding:6,backgroundColor:colors.border,borderRadius:15}}>{story.rating}{/^\d+$/.test(story.rating)?'+':''}</Text>}
                <Text style={{color:colors.muted,fontSize:12}}>{detail.chapters.length} {detail.chapters.length===1?'capítulo':'capítulos'}</Text>
              </View>
              {!!story.author?.username&&<Pressable accessibilityRole="button" style={{flexDirection:'row',gap:8,alignItems:'center'}} onPress={()=>navigate('/perfil/'+encodeURIComponent(story.author!.username!))}>
                <Avatar person={story.author} colors={colors} size={32}/><Text style={{color:colors.accent,fontWeight:'700',flexShrink:1}}>{authorName(story.author)}</Text>
              </Pressable>}
            </View>
          </View>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>
            {Object.entries({'Visitas registradas':story.views_count,'Leitores únicos':story.readers_count,'Palavras publicadas':words}).map(([k,v])=>v!=null&&<View key={k}><Text style={{color:colors.accent,fontSize:12}}>{k}</Text><Text style={{color:colors.fg,fontWeight:'700'}}>{v.toLocaleString('pt-BR')}</Text></View>)}
          </View>
          <View style={{borderTopWidth:1,borderColor:colors.border,gap:9,paddingTop:15}}>
            <Text style={{fontFamily:'nkoutfit',fontSize:19,color:colors.fg}}>Sinopse</Text>
            <Text style={{color:colors.fg,lineHeight:24,fontFamily:'nkdmsans',fontSize:15}}>{story.description||'Sem sinopse.'}</Text>
            <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{story.tags?.map(t=><Text key={t.id||t.name} style={{color:colors.accent,backgroundColor:colors.accent+'13',paddingHorizontal:10,paddingVertical:5,borderRadius:14,fontSize:12}}>#{t.name}</Text>)}</View>
          </View>
          {warn&&<View style={{padding:14,gap:8,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:14}}>
            <Text style={{color:colors.accent,fontWeight:'700'}}>Aviso de conteúdo</Text>
            <Text style={{color:colors.fg}}>{story.content_warnings||(story.has_content_warnings?'A obra contém temas sensíveis.':'A obra é indicada para maiores de 18 anos.')}</Text>
            {!canRead&&<Button colors={colors} label="Continuar para o sumário" onPress={()=>setAcknowledged(true)}/>}
          </View>}
          {canRead&&first&&<Button colors={colors} label={resume?'Continuar leitura':'Começar a ler'} icon="book-outline" primary style={{borderRadius:28}} onPress={()=>setChapter(first)}/>}
          {canRead&&preview&&<Text style={{fontFamily:'nklora',color:colors.fg,lineHeight:25}}>{sample}</Text>}
          <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
            <Button colors={colors} icon={story.liked?'heart':'heart-outline'} label={(story.liked?'Curtida':'Curtir história')+' · '+(story.likes||0)} disabled={liking} onPress={()=>void like()}/>
            {canRead&&!!sample&&<Button colors={colors} label={preview?'Fechar prévia':'Ler prévia'} onPress={()=>setPreview(!preview)}/>}
            {initialStory&&bookFeedback!=='História salva na Biblioteca.'&&<Button colors={colors} icon="bookmark-outline" label="Salvar na Biblioteca" disabled={savingBook} onPress={()=>void saveBook()}/>}
            <Button colors={colors} icon="list-outline" label="Adicionar a uma lista" onPress={()=>navigate(queryPath('/listas-de-leitura',{story:story.id}))}/>
            <Button colors={colors} icon="star-outline" label="NookView" onPress={()=>navigate(queryPath('/nookview/editar',{historia:story.id}))}/>
            <Glyph colors={colors} icon="share-social-outline" label="Compartilhar obra" onPress={()=>void Share.share({message:'https://nooklie.app/historia/'+encodeURIComponent(story.id)}).catch(()=>{})}/>
            <Glyph colors={colors} icon="flag-outline" label="Denunciar história" onPress={()=>setReport(true)}/>
          </View>
          {!!bookFeedback&&<Text style={{color:colors.muted}}>{bookFeedback}</Text>}
          {report&&<NativeReport colors={colors} type="story" id={story.id} close={()=>setReport(false)}/>}
        </View>
        {canRead&&<View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text accessibilityRole="header" style={{fontFamily:'nkoutfit',color:colors.fg,fontSize:24}}>Capítulos</Text><Glyph colors={colors} label="Inverter ordem" icon="swap-vertical" onPress={()=>setReverse(!reverse)}/></View>}
      </>}
    </View>}
    ListEmptyComponent={detail&&canRead&&!detail.chapters.length?<Text style={{color:colors.muted}}>Nenhum capítulo publicado.</Text>:null}
    renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>setChapter(item)} style={{flexDirection:'row',gap:12,padding:15,alignItems:'center',borderBottomWidth:0.6,borderColor:colors.border,backgroundColor:colors.bg}}>
      <Text style={{color:colors.accent,fontWeight:'800'}}>{labels.get(item.id)?.badge}</Text>
      <Text style={{flex:1,color:colors.fg,fontWeight:'600'}}>{item.title||labels.get(item.id)?.label}</Text>
      <Ionicons name={resume?.id===item.id?'bookmark':'chevron-forward'} size={19} color={colors.accent}/>
    </Pressable>}/>
  return <View style={{flex:1}}>
    <View style={{paddingHorizontal:16,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:7}}>
      <Text accessibilityRole="header" style={{color:colors.fg,fontFamily:'nkoutfit',fontSize:22,flex:1}}>{heading}</Text>
      <Glyph colors={colors} label={searching?'Fechar busca':'Buscar na biblioteca'} icon={searching?'close':'search-outline'} onPress={()=>{if(searching)setQuery('');setSearching(!searching)}}/>
      <Action colors={colors} label={manage?'Concluir':'Editar'} onPress={()=>setManage(!manage)}/>
    </View>
    <>
      {searching && <TextInput accessibilityLabel="Buscar na biblioteca" placeholder="Buscar na biblioteca" placeholderTextColor={colors.muted}
        autoFocus value={query} onChangeText={setQuery} style={{marginHorizontal:16,marginBottom:6,padding:12,borderRadius:10,
          borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,color:colors.fg}}/>}
      <RailTabs colors={colors} items={choices} value={layout} change={changeLayout}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{gap:7,paddingHorizontal:16,paddingVertical:10}}>
        {['Todas',...Object.values(readingStatuses),'Favoritas'].map(label=><Pressable key={label} accessibilityRole="button"
          accessibilityState={{selected:filter===label}} onPress={()=>setFilter(label)}
          style={{minHeight:36,paddingHorizontal:12,justifyContent:'center',borderRadius:20,
            backgroundColor:filter===label ? colors.accent : colors.surface}}>
          <Text style={{color:filter===label ? colors.onAccent : colors.muted,fontSize:13,fontWeight:'700'}}>{label}</Text>
        </Pressable>)}
      </ScrollView>
      <Timeline key={layout+(layout==="Lombadas"?spineCount:cols)} data={visible} numColumns={layout==='Lombadas' ? spineCount : cols}
        keyExtractor={item => item.story_id} style={{flex:1}}
        contentContainerStyle={{paddingHorizontal:16,paddingBottom:20,paddingTop:6,gap:16}}
        columnWrapperStyle={{gap:8,borderBottomWidth:layout==='Lombadas'?4:0,borderColor:'#996343',paddingBottom:layout==='Grade' ? 0 : 5,alignItems:'flex-end'}}
        keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={busy} onRefresh={retry}
          tintColor={colors.accent} colors={[colors.accent]}/>}
        ListHeaderComponent={error ? <><Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{error}</Text>
          <Action label="Tentar novamente" colors={colors} onPress={retry}/></> : null}
        ListEmptyComponent={!busy && !error ? <Text style={{color:colors.muted}}>{term ? 'Nenhuma obra encontrada.' : 'Sua biblioteca está vazia.'}</Text> : null}
        renderItem={({item,index})=>{
          const uri=contentUri(item.cover_url);
          const spine=layout==='Lombadas';
          const shelf=layout==='Estante';
          const count=spine ? spineCount : cols;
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
          return <View style={{width:tileWidth,gap:2,alignSelf:'flex-end'}}>
            <Pressable accessibilityRole="button" accessibilityLabel={[item.title,authorName(item.author),progress].filter(Boolean).join(', ')}
              onPress={()=>{setAcknowledged(false);setBook(item);}}
              style={{minHeight:44,gap:5,borderRadius:spine ? 5 : 9,overflow:'hidden',
                backgroundColor:spine ? colors.surface : 'transparent'}}>
            {spine ? <View style={{height:Math.min(148,tileWidth*2.85)+(index%3)*4,justifyContent:'center',alignItems:'center',overflow:'hidden'}}>
              {uri&&<Image source={{uri}} resizeMode="cover" style={{position:'absolute',width:'100%',height:'100%'}}/>}
              <LinearGradient colors={['#00000060','#000000bc','#00000095']} style={{position:'absolute',width:'100%',height:'100%',borderLeftWidth:3,borderColor:colors.accent}}/>
              <Text numberOfLines={1} style={{color:'#fff',fontSize:13,fontWeight:'700',width:Math.min(132,tileWidth*2.55),textAlign:'center',transform:[{rotate:'-90deg'}]}}>{item.title}</Text>
            </View> : <>
              {uri ? <Image source={{uri}} resizeMode={item.cover_orientation==='landscape'?'contain':'cover'}
                style={{width:'100%',height:tileWidth*1.48,borderRadius:shelf ? 4 : 8,backgroundColor:colors.surface}}/> :
                <View style={{height:tileWidth*1.48,justifyContent:'center',padding:8,backgroundColor:colors.border}}>
                  <Text numberOfLines={4} style={{color:colors.fg,fontWeight:'700',textAlign:'center'}}>{item.title}</Text>
                </View>}
              {!shelf&&<Text numberOfLines={1} style={{color:colors.fg,fontWeight:'800',fontSize:13}}>{item.title}</Text>}
            </>}
            </Pressable>
            {shelf&&<>
              {index%cols===0&&<View pointerEvents="none" style={{width:width-32,marginTop:-2}}>
                <View style={{height:7,marginHorizontal:4,backgroundColor:'#edc098',transform:[{perspective:220},{rotateX:'38deg'}]}}/>
                <LinearGradient colors={['#d59a6a','#925332']} style={{height:10,borderRadius:3,borderTopWidth:1,borderColor:'#ffdbb8',elevation:3}}>
                  {[5,25,60,75].map((left,i)=><View key={left} style={{position:'absolute',left:left+'%' as `${number}%`,top:2+i%2*3,width:i%2?'21%':'13%',height:1,borderRadius:1,backgroundColor:'#6c341c55'}}/>)}
                </LinearGradient>
                <View style={{height:5,marginHorizontal:13,flexDirection:'row',justifyContent:'space-between'}}>
                  {[0,1].map(i=><View key={i} style={{width:12,borderBottomLeftRadius:4,borderBottomRightRadius:4,backgroundColor:'#714027'}}/>)}
                </View>
              </View>}
              {index%cols!==0&&<View style={{height:20}}/>}
              <Text numberOfLines={1} style={{color:colors.fg,fontWeight:'700',fontSize:13}}>{item.title}</Text>
            </>}
            {(manage || !spine) && <Pressable accessibilityRole="button" accessibilityLabel={manage ? 'Remover '+item.title : 'Mudar status de '+item.title}
              disabled={Boolean(savingId)} onPress={manage ? removed : editStatus}
              hitSlop={{top:4,bottom:6}} style={{minHeight:34,alignItems:'center',flexDirection:'row',gap:3}}>
              <Text numberOfLines={1} style={{color:manage ? colors.error : status==='reading' ? colors.accent : colors.muted,
                fontSize:11,fontWeight:'700',flexShrink:1}}>{savingId===item.story_id ? 'Salvando…' : manage ? 'Remover' : progress}</Text>
              {!manage && <Ionicons name="chevron-down" size={10} color={colors.muted}/>}
            </Pressable>}
            {!spine && !manage && status==='reading' && percent>0 && <View accessibilityRole="progressbar"
              accessibilityValue={{min:0,max:100,now:percent}} style={{height:3,backgroundColor:colors.border,borderRadius:3,overflow:'hidden'}}>
              <View style={{width:`${percent}%`,height:3,backgroundColor:colors.accent}}/>
            </View>}
            {!spine&&!manage&&(status!=='reading'||!percent)&&<View style={{height:3}}/>}
          </View>;
        }}/>
    </>
  </View>;
}
