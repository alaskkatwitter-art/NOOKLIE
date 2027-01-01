import { Alert } from './NativeChrome';
import {ReaderControls,paper,family,Engagement} from './ReaderControls'
import type {Colors} from './NativeUI'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {DEFAULT_READER_PREFERENCES,isReaderPreferences,ReaderPreferences} from '../lib/reader/preferences'
import {readingLabels,countChapterWords} from './reading-labels'
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Image, Pressable, Text, View } from 'react-native';
import { parseDocument } from 'htmlparser2';
import { definitionAttribute } from './chapter-glossary';
import { contentUri,api,imageUri, loadPilot, PilotError } from './pilot-api';

export type PilotColors = { retro?: boolean; fg: string; bg: string; muted: string; accent: string; border: string; surface: string; error: string };
export type Chapter = { published?:boolean|number;body?:string; id: string; title: string; chapter_number: number; entry_kind?: string };
type ChapterContent = { title: string; body: string; author_notes?: string; banner_url?: string };
type ChildNode = ReturnType<typeof parseDocument>['children'][number];

const containers = new Set(['div', 'ul', 'ol', 'blockquote']);
const blockTags = new Set(['p', 'li', 'hr', 'h1', 'h2', 'h3', 'h4']);

function inlineText(nodes: ChildNode[]): string {
  return nodes.map(node => node.type === 'text' ? node.data : node.type === 'tag' ? inlineText(node.children) : '').join('');
}

function inline(nodes: ChildNode[]): React.ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === 'text') return node.data.replace(/\s+/g, ' ');
    if (node.type !== 'tag') return null;
    if (node.name === 'br') return '\n';
    if (node.name === 'img') return null;
    const definition = node.name === 'mark' ? node.attribs[definitionAttribute] : undefined;
    if (definition) {
      const title = inlineText(node.children).trim();
      return <Text key={index} accessibilityRole="button" accessibilityHint="Mostra o significado"
        style={{ backgroundColor: '#ffe5a2', color: '#392500', textDecorationLine: 'underline' }}
        onPress={() => Alert.alert(title, definition)}>{inline(node.children)}</Text>;
    }
    return <Text key={index} style={{
      fontWeight: ['b', 'strong'].includes(node.name) ? 'bold' : undefined,
      fontStyle: ['em', 'i'].includes(node.name) ? 'italic' : undefined,
      textDecorationLine: node.name === 'u' || node.name === 'a' ? 'underline' : node.name === 's' ? 'line-through' : undefined,
    }}>{inline(node.children)}</Text>;
  });
}

function blocks(nodes: ChildNode[], colors: PilotColors,prefs:ReaderPreferences & {justify:boolean}, prefix = ''): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  let pending: ChildNode[] = [];
  function flush() {
    if (pending.some(node => node.type !== 'text' || node.data.trim())) {
      result.push(<Text key={`${prefix}t${result.length}`} selectable={false}
        style={{ textAlign:prefs.justify?'justify':undefined,color: colors.fg, fontFamily:family(prefs),fontSize:prefs.fontSize,lineHeight:prefs.fontSize*prefs.lineHeight }}>{inline(pending)}</Text>);
    }
    pending = [];
  }
  nodes.forEach((node, index) => {
    if (node.type !== 'tag') { if (node.type === 'text') pending.push(node); return; }
    const key = `${prefix}b${index}`;
    if (node.name === 'img') {
      flush();
      const uri = contentUri(node.attribs.src);
      if (uri) result.push(<Image key={key} source={{ uri }} resizeMode="contain"
        accessibilityLabel={node.attribs.alt || 'Imagem do capítulo'} style={{ width: '100%', height: 245 }} />);
    } else if(node.name==='blockquote'&&node.attribs['data-au']&&node.attribs['data-au']!=='print'){
      flush()
      const kind=node.attribs['data-au']
      const chat=kind==='out'||kind==='in'
      result.push(<View key={key} style={{alignSelf:chat?kind==='out'?'flex-end':'flex-start':'stretch',maxWidth:chat?'87%':'100%',padding:14,gap:5,borderRadius:18,borderWidth:1,borderColor:colors.border,backgroundColor:kind==='out'?colors.accent+'22':colors.surface}}>
        {node.children.map((el,i)=>el.type==='tag'?<Text key={i} style={{color:el.name==='i'?colors.muted:colors.fg,fontWeight:el.name==='strong'?'bold':'normal',fontSize:el.name==='i'?12:prefs.fontSize}}>{inline(el.children)}</Text>:el.type==='text'?<Text key={i} style={{color:colors.fg}}>{el.data}</Text>:null)}
      </View>)
    } else if (containers.has(node.name)) {
      flush();
      result.push(<View key={key} style={node.name === 'blockquote' ? {
        borderLeftWidth: 2, borderColor: colors.border, paddingLeft: 14, gap: 10,
      } : { gap: 10 }}>{blocks(node.children, colors,prefs, key)}</View>);
    } else if (node.name === 'hr') {
      flush();
      result.push(<View key={key} style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />);
    } else if (blockTags.has(node.name)) {
      flush();
      if(node.name==='p'&&!inlineText(node.children).replace(/[\s\u200b]/g,'')&&!node.children.some(n=>n.type==='tag'&&n.name!=='br'))return;
      const heading = /^h[1-4]$/.test(node.name);
      const alignment = node.attribs.style?.match(/text-align:\s*(left|right|center|justify)/)?.[1];
      const textAlign = prefs.justify && !heading && node.name==='p' && alignment!=='center' && alignment!=='right'
        ? 'justify' : alignment === 'left' || alignment === 'right' || alignment === 'center' || alignment === 'justify' ? alignment : undefined;
      const numbered = node.parent?.type === 'tag' && node.parent.name === 'ol';
      const listPrefix = node.name === 'li' ? numbered
        ? `${nodes.slice(0, index).filter(item => item.type === 'tag' && item.name === 'li').length + 1}. ` : '• ' : '';
      const hasBlock = node.children.some(child => child.type === 'tag' &&
        (child.name === 'img' || containers.has(child.name) || blockTags.has(child.name)));
      result.push(hasBlock ? <View key={key} style={{ gap: 10 }}>{blocks(node.children, colors,prefs, key)}</View> :
        <Text key={key} selectable={false} accessibilityRole={heading ? 'header' : undefined}
          style={{ color: colors.fg, fontFamily:family(prefs),fontSize:prefs.fontSize+(heading?4:0),
            fontWeight: heading ? '700' : '400', lineHeight:(prefs.fontSize+(heading?4:0))*prefs.lineHeight, textAlign }}>{listPrefix}{inline(node.children)}</Text>);
    } else {
      pending.push(node);
    }
  });
  flush();
  return result;
}

export function ChapterPreview({html,colors}:{html:string;colors:PilotColors}) {
  return <View style={{gap:12}}>{blocks(parseDocument(html).children,colors,{...DEFAULT_READER_PREFERENCES,justify:false})}</View>
}

// Scroll events update the indicators without reconciling chapter paragraphs.
function createProgress() {
  let value=0;
  const listeners=new Set<()=>void>();
  return {
    read:()=>value,
    subscribe:(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener)}},
    show:(next:number)=>{if(next!==value){value=next;listeners.forEach(listener=>listener())}}
  };
}
function ReadingProgress({store,colors,bar}:{store:ReturnType<typeof createProgress>;colors:PilotColors;bar?:boolean}){
  const percent=React.useSyncExternalStore(store.subscribe,store.read);
  return bar?<View style={{height:3,backgroundColor:colors.border}}><View style={{backgroundColor:colors.accent,height:3,width:`${percent}%`}}/></View>:
    <Text style={{color:colors.muted}}>{percent}%</Text>;
}

export function NativeReader({ chapter, storyId, colors:base, onExit, queue, title,back,chapters,go,previous,next }: {
  chapter: Chapter;
  storyId: string;
  colors: Colors;
  title:string;back:()=>void;chapters:Chapter[];go:(x:Chapter)=>void;previous?:Chapter;next?:Chapter;
  onExit: (message: string) => void;
  queue: React.RefObject<Promise<void>>;
}) {
  const [content, setContent] = useState<ChapterContent | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('');
  const [ready, setReady] = useState(false);
  const touched=useRef(false);
  const restoreTarget=useRef<number|undefined>(undefined);
  const settle=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const scroll = useRef<FlatList<React.ReactNode>>(null);
  const sizes = useRef({ content: 0, viewport: 0 });
  const progress = useRef({ account: '', saved: -1, position: 0, restored: false });
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveProgress = useRef<() => void>(() => {});
  const exit = useRef(onExit);
  exit.current = onExit;
  const body = useMemo(() => content ? parseDocument(content.body).children : [], [content]);
  const [prefs,setPrefs]=useState(DEFAULT_READER_PREFERENCES)
  const [wide,W]=useState(false)
  const indicators=useMemo(createProgress,[])
  const show=indicators.show
  const user=useRef('')
  const colors=useMemo(()=>paper(base,prefs.theme),[base,prefs.theme])
  const [justify,setJustify]=useState(false)
  const changedAlignment=useRef(false)
  useEffect(()=>{
    let active=true
    AsyncStorage.getItem('nooklie.reader.justify').then(value=>{
      if(active&&!changedAlignment.current)setJustify(value==='yes')
    }).catch(()=>{})
    return ()=>{active=false}
  },[])
  function toggleJustify(){
    changedAlignment.current=true
    progress.current.restored=false
    setJustify(!justify)
    AsyncStorage.setItem('nooklie.reader.justify',justify?'no':'yes').catch(()=>setStatus('Alinhamento alterado só neste capítulo.'))
  }
  const paragraphs=useMemo(()=>blocks(body,colors,{...prefs,justify}),[body,colors,prefs,justify])
  const label=useMemo(()=>readingLabels(chapters).get(chapter.id)?.label,[chapters,chapter.id])
  const words=useMemo(()=>countChapterWords(content?.body||''),[content])
  async function apply(value:ReaderPreferences){
    if(!user.current)throw Error('Reabra o capítulo com conexão para sincronizar suas preferências.')
    await api('/api/reader/preferences',{method:'PUT',reader:user.current,body:JSON.stringify(value)})
    progress.current.restored=false;setPrefs(value)
  }
  useEffect(()=>{const timer=setTimeout(restorePosition,120);return ()=>clearTimeout(timer)},[prefs,wide,justify])

  function restorePosition() {
    const current = progress.current;
    const { content: height, viewport } = sizes.current;
    if (!ready || !height || !viewport) return;
    if (!current.restored) {
      current.restored=true;
      restoreTarget.current=current.position;
      show(Math.round(current.position/100));
    }
    const position=restoreTarget.current;
    if (position===undefined) return;
    if (position>0) scroll.current?.scrollToOffset({offset:Math.max(0,height-viewport)*position/10000,animated:false});
    clearTimeout(settle.current);
    settle.current=setTimeout(()=>{restoreTarget.current=undefined},650);
  }

  useEffect(() => { restorePosition(); }, [ready]);

  useEffect(() => {
    let active = true;
    let visibleSince = AppState.currentState === 'active' ? Date.now() : null;
    let visibleMilliseconds = 0;
    let lastSave = '';
    const current = progress.current;
    setError('');

    function save() {
      if (!current.account || !current.restored) return;
      const duration = visibleMilliseconds + (visibleSince === null ? 0 : Date.now() - visibleSince);
      const readSeconds = Math.min(86400, Math.floor(duration / 1000));
      const { content: height, viewport } = sizes.current;
      const position = height <= viewport && readSeconds >= 30 ? 10000 : current.position;
      const key = `${position}:${readSeconds >= 30}`;
      if (key === lastSave || (position === current.saved && readSeconds < 30) ||
        (position === 0 && current.saved === -1 && readSeconds < 30)) return;
      lastSave = key;
      queue.current = queue.current.then(async () => {
        try {
          await loadPilot('progress', {}, { method: 'PUT', timeoutMs:5000, account: current.account, body: JSON.stringify({
            story_id: storyId, chapter_id: chapter.id, percent: position / 100, position, read_seconds: readSeconds,
          }) });
          current.saved=position;
          if (active) setStatus('Posição salva na sua conta.');
        } catch (failure) {
          if (lastSave === key) lastSave = '';
          if (!active) return;
          if (failure instanceof PilotError && failure.status === 401) exit.current(failure.message);
          else setStatus('Não foi possível salvar a posição.');
        }
      });
    }
    saveProgress.current = save;

    async function open() {
      try {
        const optionsPromise=api<{user_id:string;preferences:unknown}>('/api/reader/preferences',{timeoutMs:2000}).catch(()=>null)
        const data=await loadPilot('chapter',{id:chapter.id})
        if(!active)return
        if (data?.chapter?.id !== chapter.id || data.chapter.story_id !== storyId || typeof data.chapter.body !== 'string') {
          throw new Error('Capítulo indisponível.');
        }
        setContent(data.chapter);
        const options=await optionsPromise
        if(!active)return
        if(options?.user_id){user.current=options.user_id;if(!touched.current&&isReaderPreferences(options.preferences))setPrefs(options.preferences)}
        try {
          // Opening a chapter should not wait indefinitely for previous writes.
          await Promise.race([queue.current,new Promise(resolve=>setTimeout(resolve,900))]);
          if (!active) return;
          const result = await loadPilot('progress', { chapter: chapter.id },{timeoutMs:3500});
          if (!active) return;
          current.account = typeof result?.account_id === 'string' ? result.account_id : '';
          const stored = result?.progress?.position;
          if (!touched.current && Number.isInteger(stored) && stored >= 0 && stored <= 10000) current.saved = current.position = stored;
        } catch (failure) {
          if (!active) return;
          if (failure instanceof PilotError && failure.status === 401) exit.current(failure.message);
          else setStatus('Sincronização indisponível.');
        }
        if (active) setReady(true);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof PilotError && failure.status===401) exit.current(failure.message);
        else setError(failure instanceof Error ? failure.message : 'Não foi possível abrir o capítulo.');
      }
    }

    void open();
    const interval = setInterval(() => { if (visibleSince !== null) save(); }, 10000);
    const subscription = AppState.addEventListener('change', state => {
      if (visibleSince !== null) visibleMilliseconds += Date.now() - visibleSince;
      visibleSince = state === 'active' ? Date.now() : null;
      if (visibleSince === null) save();
    });
    return () => {
      active = false;
      clearTimeout(debounce.current);
      clearTimeout(settle.current);
      clearInterval(interval);
      subscription.remove();
      save();
    };
  }, [attempt, chapter.id, queue, storyId]);

  if (error) return <View style={{ padding: 20, gap: 14 }}>
    <Pressable accessibilityRole="button" onPress={back}><Text style={{color:colors.accent}}>Voltar à obra</Text></Pressable>
    <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text>
    <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)}>
      <Text style={{ color: colors.accent }}>Tentar novamente</Text>
    </Pressable>
  </View>;
  if (!content) return <Text accessibilityLiveRegion="polite" style={{ padding: 20, color: colors.muted }}>Abrindo capítulo…</Text>;

  const banner = contentUri(content.banner_url);
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <ReadingProgress store={indicators} colors={colors} bar/>
    <FlatList ref={scroll} data={paragraphs} keyExtractor={(_item,index)=>String(index)}
      renderItem={({item})=><View style={{marginBottom:12}}>{item}</View>} initialNumToRender={12} maxToRenderPerBatch={12} windowSize={11}
      onScrollBeginDrag={()=>{touched.current=true;restoreTarget.current=undefined;progress.current.restored=true}} contentContainerStyle={{paddingHorizontal:(wide?8:18)+prefs.margin,paddingVertical:10,width:'100%',maxWidth:wide?1100:740,alignSelf:'center'}}
      onLayout={event => { sizes.current.viewport = event.nativeEvent.layout.height; restorePosition(); }}
      onContentSizeChange={(_, height) => { sizes.current.content = height; restorePosition(); }}
      scrollEventThrottle={150} onScroll={event => {
        if (!progress.current.restored || restoreTarget.current!==undefined) return;
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        const distance = contentSize.height - layoutMeasurement.height;
        if (distance <= 0) return;
        progress.current.position = Math.round(Math.max(0, Math.min(1, contentOffset.y / distance)) * 10000);
        show(Math.round(progress.current.position/100));clearTimeout(debounce.current);
        debounce.current = setTimeout(() => saveProgress.current(), 2500);
      }} ListHeaderComponent={<View style={{gap:10,marginBottom:20}}>
      <Pressable onPress={back} accessibilityRole="button" style={{minHeight:40,justifyContent:'center'}}><Text numberOfLines={2} style={{fontFamily:'nkdmsans',fontSize:15,color:colors.accent}}>‹  {title}</Text></Pressable>
      <View style={{gap:7,marginBottom:6}}>
        <Text style={{fontSize:12,fontWeight:'600',letterSpacing:.3,color:colors.muted}}>{label} · {words.toLocaleString('pt-BR')} palavras</Text>
        {!!content.title.trim()&&!/^novo capítulo$/i.test(content.title.trim())&&<Text accessibilityRole="header" style={{color:colors.fg,fontFamily:'nkoutfit',fontSize:24,lineHeight:30}}>{content.title}</Text>}
      </View>
      <ReaderControls justify={justify} toggleJustify={toggleJustify} colors={colors} chapters={chapters} id={chapter.id} go={go} prefs={prefs} save={apply} wide={wide} toggle={()=>{progress.current.restored=false;W(!wide)}}/>
      {banner&&<Image source={{uri:banner}} resizeMode="contain" style={{width:'100%',height:188,borderRadius:12}}/>}
      </View>} ListFooterComponent={<View style={{gap:15}}>
      {!!content.author_notes?.trim() && <View style={{ padding: 14, gap: 8, backgroundColor: colors.surface }}>
        <Text accessibilityRole="header" style={{ color: colors.accent, fontWeight: '700' }}>Notas do autor</Text>
        <Text style={{ color: colors.fg, lineHeight: 23 }}>{content.author_notes}</Text>
      </View>}
      <View style={{flexDirection:'row',gap:10}}>
        {[previous,next].map((x,i)=>x?<Pressable accessibilityRole="button" key={x.id} onPress={()=>go(x)} style={{flex:1,borderTopWidth:0.6,borderColor:colors.border,paddingVertical:12,gap:7}}>
          <Text style={{color:colors.accent,fontSize:12}}>{i?'Próximo capítulo ›':'‹ Capítulo anterior'}</Text>
          <Text style={{color:colors.fg,fontWeight:'700'}}>{x.title}</Text>
        </Pressable>:null)}
      </View>
      <Engagement colors={colors} id={chapter.id}/>
    </View>}/>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:15,paddingVertical:10,borderTopWidth:1,borderColor:colors.border}}>
      <Pressable hitSlop={8} onPress={back}><Text style={{color:colors.accent}}>‹ Obra</Text></Pressable>
      <ReadingProgress store={indicators} colors={colors}/>
      <Pressable hitSlop={8} onPress={()=>{restoreTarget.current=undefined;scroll.current?.scrollToOffset({offset:0,animated:true})}}><Text style={{color:colors.accent}}>Topo ↑</Text></Pressable>
    </View>
    {!!status && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, paddingHorizontal: 18, paddingVertical: 5 }}>{status}</Text>}
  </View>;
}
