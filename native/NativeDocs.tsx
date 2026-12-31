import { Alert, Vertical } from './NativeChrome';
import React, { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, Modal, ScrollView, useWindowDimensions, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { cacheDirectory, readAsStringAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import { nookdocsImage, writingFonts, type WritingFont } from '../lib/nookdocs-format';
import { Action, Glyph, Field, Label, Page, RailTabs, Status, attach, dateOf, messageOf, styles, useResource, type Colors, type Navigate } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';

type Card = {id:string;title:string;access:'owner'|'read'|'edit';archived:number;updated_at:string;preview?:string};
type Draft = {title:string;body:string;notes:string;word_goal:number;alignment?:'left'|'justify'};
type Document = Card & Draft & {revision:number};
type Version = Draft & {revision:number;saved_at:string};
type SharedMember = {username:string;permission:'read'|'edit'};
type Comment = {id:string;excerpt:string;body:string;username:string;created_at:string};
type Detail = {document:Document;versions:Version[];members:SharedMember[]};
type LocalDoc = Pick<Document,'id'|'title'|'body'|'updated_at'>;
type Preferences = {font:WritingFont;autosave:boolean;sort:'Recentes'|'Título';grid:boolean;reverse?:boolean};
const endpoint='/api/nookdocs';
const defaults:Preferences={font:'Padrão',autosave:true,sort:'Recentes',grid:true};
const fonts:Record<WritingFont,string|undefined>={'Padrão':'nkdmsans','DM Sans':'nkdmsans',Georgia:'serif',Arial:'sans-serif','Times New Roman':'serif','Courier New':'monospace'};
const localPrefix=(account:string)=>'nooklie:nookdocs:offline:'+encodeURIComponent(account)+':';
const docRoute=(id:string,offline=false)=>queryPath('/nookdocs/'+id,{offline:offline ? '1' : undefined});
function pickDraft(value:Draft):Draft {
  return {title:value.title,body:value.body,notes:value.notes ?? '',word_goal:value.word_goal ?? 0,alignment:value.alignment ?? 'left'};
}

function useDocPreferences(account:string) {
  const [value,setValue]=useState(defaults);
  const key='nooklie:nookdocs:settings:'+encodeURIComponent(account);
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(key).then(raw=>{
      if(active && raw) setValue({...defaults,...JSON.parse(raw)});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[key]);
  function save(changes:Partial<Preferences>) {
    const next={...value,...changes};
    setValue(next);
    void AsyncStorage.setItem(key,JSON.stringify(next)).catch(()=>{});
  }
  return {value,save};
}

export function NativeDocs({colors,navigate,account,name}:{name:string;colors:Colors;navigate:Navigate;account:string}) {
  const result=useResource<{documents:Card[]}>(endpoint);
  const [tab,setTab]=useState('Documentos');
  const [search,setSearch]=useState('');
  const [offline,setOffline]=useState<LocalDoc[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const prefs=useDocPreferences(account);
  async function loadOffline() {
    const keys=(await AsyncStorage.getAllKeys()).filter(key=>key.startsWith(localPrefix(account)));
    const rows=await AsyncStorage.multiGet(keys);
    setOffline(rows.flatMap(([,value])=>value ? [JSON.parse(value) as LocalDoc] : []));
  }
  useEffect(()=>{if(tab==='Offline') void loadOffline().catch(error=>setError(messageOf(error)));},[tab,account]);
  async function create() {
    if(busy) return;
    setBusy(true);setError('');
    try {const data=await send<{document:Document}>(endpoint,{});navigate(docRoute(data.document.id));}
    catch(failure){setError(messageOf(failure));}
    finally{setBusy(false);}
  }
  const options=['Documentos','Offline','Compartilhados','Arquivo','Configurações'];
  const titles=['Todos os documentos','Documentos offline','Compartilhados comigo','Arquivados','Configurações']
  const icons=['document-text-outline','cloud-download-outline','people-outline','archive-outline','settings-outline'] as const
  const [menu,setMenu]=useState(false)
  const {width}=useWindowDimensions()
  const cols=width>=1000?4:width>=720?3:2

  const documents=(result.value?.documents ?? []).filter(item=>tab==='Compartilhados' ? item.access!=='owner' :
    item.access==='owner' && Boolean(item.archived)===(tab==='Arquivo'));
  const term=search.trim().toLocaleLowerCase('pt-BR');
  const cards=documents.filter(item=>item.title.toLocaleLowerCase('pt-BR').includes(term))
    .sort((a,b)=>prefs.value.sort==='Título' ? a.title.localeCompare(b.title,'pt-BR') : b.updated_at.localeCompare(a.updated_at));
  if(prefs.value.reverse)cards.reverse()
  const choose=(v:string)=>{setError('');setSearch('');setTab(v);setMenu(false)}
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    <View style={{flexDirection:'row',alignItems:'center',backgroundColor:colors.surface,paddingHorizontal:8,gap:6,minHeight:68,borderBottomWidth:1,borderColor:colors.border}}>
      <Glyph colors={colors} label="Abrir menu do NookDocs" icon="menu-outline" onPress={()=>setMenu(true)}/>
      <Pressable accessibilityLabel="NookDocs" onPress={()=>choose('Documentos')} style={{backgroundColor:colors.accent,padding:8,borderRadius:12}}><Ionicons name="document-text" color={colors.onAccent} size={24}/></Pressable>
      {width>480&&<Text style={{color:colors.fg,fontSize:19,fontWeight:'800'}}>NookDocs</Text>}
      <Field colors={colors} style={{flex:1,minWidth:0,height:44,borderRadius:23,paddingVertical:6,backgroundColor:colors.bg}} accessibilityLabel="Pesquisar documentos" placeholder="Pesquisar documentos" value={search} onChangeText={v=>{if(tab==='Configurações')setTab('Documentos');setSearch(v)}}/>
      <Pressable accessibilityLabel="Meu perfil" onPress={()=>navigate('/perfil')} style={{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:colors.accent}}><Text style={{color:colors.onAccent,fontWeight:'800'}}>{name.slice(0,1).toUpperCase()}</Text></Pressable>
    </View>
    <Modal transparent visible={menu} animationType="fade" onRequestClose={()=>setMenu(false)}>
      <View style={{flex:1,backgroundColor:'#100a14a0'}}>
        <Pressable accessibilityLabel="Fechar menu" onPress={()=>setMenu(false)} style={{position:'absolute',width:'100%',height:'100%'}}/>
        <ScrollView style={{backgroundColor:colors.surface,width:'86%',maxWidth:352,borderTopRightRadius:22,borderBottomRightRadius:22}} contentContainerStyle={{padding:18,gap:10}}>
          <View style={[styles.row,{justifyContent:'space-between'}]}><Label colors={colors} title>NookDocs</Label><Glyph colors={colors} label="Fechar" icon="close" onPress={()=>setMenu(false)}/></View>
          {options.map((v,i)=><Action key={v} colors={colors} icon={icons[i]} label={titles[i]} primary={v===tab} onPress={()=>choose(v)}/>)}
          <Action colors={colors} label="Voltar para Escrever" icon="arrow-back" onPress={()=>{setMenu(false);navigate('/escrever')}}/>
        </ScrollView>
      </View>
    </Modal>
    <Vertical keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:15,paddingBottom:110}}>
    <Text accessibilityRole="header" style={{color:colors.fg,fontFamily:'nkoutfit',fontSize:23,letterSpacing:-.65}}>{titles[options.indexOf(tab)]}</Text>
    {tab==='Configurações' ? <>
      <View style={styles.row}><Label colors={colors}>Salvamento automático</Label>
        <Switch accessibilityLabel="Salvamento automático" value={prefs.value.autosave} onValueChange={autosave=>prefs.save({autosave})}/></View>
      <Label colors={colors}>Fonte do editor</Label>
      <RailTabs colors={colors} items={Object.keys(writingFonts)} value={prefs.value.font} change={font=>prefs.save({font:font as WritingFont})}/>
      <Label colors={colors}>Ordenar documentos</Label>
      <RailTabs colors={colors} items={['Recentes','Título']} value={prefs.value.sort} change={value=>prefs.save({sort:value==='Título' ? 'Título' : 'Recentes'})}/>
      <View style={styles.row}><Label colors={colors}>Exibir em grade</Label>
        <Switch accessibilityLabel="Exibir em grade" value={prefs.value.grid} onValueChange={grid=>prefs.save({grid})}/></View>
    </> : tab==='Offline' ? <>
      {!offline.length && <Label colors={colors} muted>Nenhum documento salvo neste aparelho.</Label>}
      {offline.filter(x=>x.title.toLocaleLowerCase("pt-BR").includes(term)).map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border}]}>
        <Action colors={colors} label={item.title} icon="document-text-outline" onPress={()=>navigate(docRoute(item.id,true))}/>
        <Action colors={colors} label="Remover cópia offline" onPress={()=>void AsyncStorage.removeItem(localPrefix(account)+item.id)
          .then(loadOffline).catch(failure=>setError(messageOf(failure)))}/>
      </View>)}
    </> : <>
      <View style={{flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:colors.border,paddingBottom:10}}>
        <Pressable accessibilityRole="button" onPress={()=>prefs.save({sort:prefs.value.sort==='Título'?'Recentes':'Título'})} style={{flex:1}}><Text style={{fontWeight:'600',color:colors.fg}}>{prefs.value.sort}  ▾</Text></Pressable>
        <Glyph colors={colors} label="Inverter ordem" icon={prefs.value.reverse?'arrow-up':'arrow-down'} onPress={()=>prefs.save({reverse:!prefs.value.reverse})}/>
        <View style={{flexDirection:'row',borderRadius:12,borderWidth:1,borderColor:colors.border}}>
          <Glyph colors={colors} label="Grade" icon="grid-outline" selected={prefs.value.grid} onPress={()=>prefs.save({grid:true})}/>
          <Glyph colors={colors} label="Lista" icon="list-outline" selected={!prefs.value.grid} onPress={()=>prefs.save({grid:false})}/>
        </View>
      </View>
      <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}
        empty={result.value && !cards.length ? 'Nenhum documento nesta área.' : undefined}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
        {cards.map(item=><Pressable key={item.id} accessibilityRole="button" onPress={()=>navigate(docRoute(item.id))}
          style={{width:prefs.value.grid?(width-30-(cols-1)*10)/cols:'100%',padding:prefs.value.grid?12:2,borderBottomWidth:0.6,borderRadius:prefs.value.grid?12:0,borderColor:colors.border,backgroundColor:prefs.value.grid?colors.surface:colors.bg,gap:6}}>
          <View style={{flexDirection:'row',alignItems:'center',minHeight:44,gap:7}}>
            <Ionicons name="document-text" color={colors.accent} size={25}/>
            <Text numberOfLines={2} style={{flex:1,color:colors.fg,fontWeight:'700'}}>{item.title}</Text>
            <Pressable accessibilityLabel={'Opções de '+item.title} hitSlop={8} onPress={()=>Alert.alert(item.title,'',[
              {text:'Abrir',onPress:()=>navigate(docRoute(item.id))},
              ...(item.access==='owner'?[{text:item.archived?'Desarquivar':'Arquivar',onPress:()=>void archive(item)}]:[]),
              {text:'Cancelar',style:'cancel'}])}><Ionicons name="ellipsis-vertical" size={17} color={colors.muted}/></Pressable>
          </View>
          {!!item.preview&&prefs.value.grid&&<Text numberOfLines={3} style={{color:colors.muted,fontSize:13,lineHeight:19}}>{item.preview}</Text>}
          <Text style={{color:colors.muted,fontSize:12}}>{dateOf(item.updated_at)}{item.access==='read'?' · Leitura':item.access==='edit'?' · Edição compartilhada':''}</Text>
        </Pressable>)}
      </View>
    </>}
    <Status colors={colors} error={error}/>
    </Vertical>
    {tab==='Documentos'&&<Pressable accessibilityLabel="Novo documento" accessibilityRole="button" disabled={busy} onPress={()=>void create()} style={{position:'absolute',bottom:20,right:16,width:60,height:60,borderRadius:16,backgroundColor:colors.accent,alignItems:'center',justifyContent:'center',elevation:5}}>
      <Ionicons name="add" size={32} color={colors.onAccent}/>
    </Pressable>}
  </View>
  async function archive(item:Card){
    if(busy)return
    setBusy(true)
    try{
      const {document}=await api<Detail>(queryPath(endpoint,{id:item.id}))
      await send(endpoint,{id:item.id,revision:document.revision,archived:!item.archived},'PATCH')
      await result.refresh()
    }catch(e){setError(messageOf(e))}finally{setBusy(false)}
  }
}

function Manuscript({body,colors,font,alignment}:{body:string;colors:Colors;font:WritingFont;alignment?:'left'|'justify'}) {
  return <View style={{gap:11}}>
    {body.split('\n').map((line,index)=>{
      const image=nookdocsImage.exec(line.trim());
      const uri=image && contentUri(image[2]);
      return uri ? <Image key={index} source={{uri}} accessibilityLabel={image?.[1] || 'Imagem do documento'} resizeMode="contain" style={{height:210,width:'100%'}}/> :
        <Text key={index} selectable style={{color:colors.fg,fontSize:16,lineHeight:24,fontFamily:fonts[font],textAlign:alignment}}>{line || ' '}</Text>;
    })}
  </View>;
}

function Editor({initial,colors,writing,account,reload,back}:{back:()=>void;initial:Detail;colors:Colors;writing:React.RefObject<boolean>;account:string;reload:()=>Promise<Detail|undefined>}) {
  const [doc,setDoc]=useState(initial.document);
  const [draft,setDraft]=useState(()=>pickDraft(initial.document));
  const [goal,setGoal]=useState(String(initial.document.word_goal));
  const [members,setMembers]=useState(initial.members);
  const [tab,setTab]=useState('Texto');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [guest,setGuest]=useState('');
  const [comment,setComment]=useState('');
  const [selection,setSelection]=useState({start:0,end:0});
  const lock=useRef(false);
  const editable=doc.access!=='read' && !doc.archived;
  const dirty=React.useMemo(()=>{
    const saved=pickDraft(doc);
    return (Object.keys(saved) as (keyof Draft)[]).some(key=>draft[key]!==saved[key]);
  },[draft,doc]);
  const prefs=useDocPreferences(account);
  const comments=useResource<{comments:Comment[]}>(tab==='Comentários' ? queryPath(endpoint+'/comments',{id:doc.id}) : null);
  const excerpt=draft.body.slice(selection.start,selection.end);
  const manuscript=React.useDeferredValue(draft.body);
  const wordCount=React.useMemo(()=>manuscript.trim()?manuscript.trim().split(/\s+/u).length:0,[manuscript]);
  useEffect(()=>{
    writing.current=editable && dirty;
    return ()=>{writing.current=false;};
  },[dirty,editable,writing]);
  async function run(task:()=>Promise<void>) {
    if(lock.current) return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try {await task();}
    catch(failure){setError(messageOf(failure));}
    finally {lock.current=false;setBusy(false);}
  }
  async function save() {
    if(!editable || !dirty || !draft.title.trim()) return;
    await run(async()=>{
      const sent=draft;
      const updated=await send<{document:Document}>(endpoint,{...sent,id:doc.id,revision:doc.revision},'PATCH');
      setDoc(updated.document);
      setDraft(current=>current===sent ? pickDraft(updated.document) : current);
      setNotice('Documento salvo.');
    });
  }
  useEffect(()=>{
    if(!editable || !dirty || !prefs.value.autosave || !draft.title.trim() || busy || error) return;
    const timer=setTimeout(()=>void save(),1500);
    return ()=>clearTimeout(timer);
  },[draft,dirty,editable,prefs.value.autosave,busy,error]);
  const change=(fields:Partial<Draft>)=>{setDraft(current=>({...current,...fields}));setError('');};
  async function shareWith(username:string,permission:'read'|'edit'|'remove') {
    await run(async()=>{
      const result=await send<{members:SharedMember[]}>(endpoint+'/sharing',{id:doc.id,username,permission});
      setMembers(result.members);setGuest('');setNotice('Compartilhamento atualizado.');
    });
  }
  async function addImage() {
    await run(async()=>{
      const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1});
      if(picked.canceled) return;
      const form=new FormData();
      attach(form,'image',picked.assets[0]);
      const result=await send<{url:string}>(endpoint+'/images/'+doc.id,form);
      change({body:draft.body+'\n\n![Imagem]('+result.url+')\n'});
    });
  }
  async function importText() {
    await run(async()=>{
      const picked=await DocumentPicker.getDocumentAsync({type:['text/plain','text/markdown','text/x-markdown'],copyToCacheDirectory:true});
      if(picked.canceled) return;
      const asset=picked.assets[0];
      if((asset.size ?? 0)>250000) throw Error('Escolha um arquivo de até 50.000 caracteres.');
      const body=(await readAsStringAsync(asset.uri)).replace(/^\ufeff/,'');
      if(body.length>50000) throw Error('Escolha um arquivo de até 50.000 caracteres.');
      change({body});setTab('Texto');
    });
  }
  async function exportText(ext:'md'|'txt') {
    await run(async()=>{
      if(!cacheDirectory || !await Sharing.isAvailableAsync()) throw Error('O compartilhamento de arquivos está indisponível.');
      const name=(draft.title.replace(/[\\/:*?"<>|]/g,'').trim() || 'Documento').slice(0,80);
      const file=cacheDirectory+name+'.'+ext;
      const body=ext==='txt' ? draft.body.split('\n').filter(line=>!nookdocsImage.test(line.trim())).join('\n') : draft.body;
      await writeAsStringAsync(file,body);
      await Sharing.shareAsync(file,{mimeType:ext==='md' ? 'text/markdown' : 'text/plain'});
    });
  }
  async function updateArchive(archived:boolean) {
    await run(async()=>{
      const response=await send<{document:Document}>(endpoint,{id:doc.id,revision:doc.revision,archived},'PATCH');
      setDoc(response.document);setDraft(pickDraft(response.document));setNotice(archived ? 'Documento arquivado.' : 'Documento restaurado.');
    });
  }
  async function saveOffline() {
    await run(async()=>{
      const response=await api<{document:LocalDoc}>(queryPath(endpoint,{id:doc.id,offline:'1'}));
      await AsyncStorage.setItem(localPrefix(account)+doc.id,JSON.stringify(response.document));
      setNotice('Cópia salva neste aparelho.');
    });
  }
  async function sendComment() {
    await run(async()=>{
      await send(endpoint+'/comments',{id:doc.id,revision:doc.revision,start:Array.from(draft.body.slice(0,selection.start)).length,
        excerpt,body:comment.trim()});
      setComment('');setSelection({start:0,end:0});await comments.refresh();
    });
  }
  const [versions,setVersions]=useState(initial.versions);
  const tabs=['Texto','Prévia','Notas','Comentários',...(doc.access==='owner' ? ['Compartilhar'] : []),
    ...(doc.access==='read' ? [] : ['Versões']),'Arquivo'];
  const [options,setOptions]=useState(false)
  const [focus,setFocus]=useState(editable && !!draft.title.trim())
  const [showFonts,setShowFonts]=useState(false)

  function switchTab(value:string){
    setTab(value);setOptions(false);setFocus(false)
    if(value==='Versões') void api<Detail>(queryPath(endpoint,{id:doc.id})).then(next=>setVersions(next.versions)).catch(e=>setError(messageOf(e)))
  }
  return <View style={{flex:1,backgroundColor:colors.bg}}>
    {!focus&&<View style={{flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:colors.border,backgroundColor:colors.surface,paddingVertical:6}}>
      <Glyph colors={colors} label="Voltar aos documentos" icon="arrow-back" onPress={back}/>
      <Field colors={colors} style={{flex:1,minWidth:0,borderWidth:0,fontSize:17,fontWeight:'700',paddingHorizontal:2}} accessibilityLabel="Título" value={draft.title} onChangeText={title=>change({title})} editable={editable} maxLength={160}/>
      <Glyph colors={colors} label="Comentários por trecho" icon="chatbox-outline" selected={tab==='Comentários'} onPress={()=>switchTab(tab==='Comentários'?'Texto':'Comentários')}/>
      {doc.access==='owner'&&<Glyph colors={colors} label="Compartilhar" icon="people-outline" selected={tab==='Compartilhar'} onPress={()=>switchTab(tab==='Compartilhar'?'Texto':'Compartilhar')}/>}
      <Glyph colors={colors} label="Opções do documento" icon="ellipsis-vertical" onPress={()=>setOptions(!options)}/>
    </View>}
    {!focus&&options&&<RailTabs colors={colors} items={tabs} value={tab} change={switchTab}/>}
    <View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:10,borderBottomWidth:1,borderColor:colors.border}}>
      {tab!=='Texto'?<Action colors={colors} label="Texto" icon="arrow-back" onPress={()=>switchTab('Texto')}/>:<>
        {!focus&&<><Pressable accessibilityLabel="Fonte" style={{flex:1}} onPress={()=>setShowFonts(!showFonts)}><Text numberOfLines={1} style={{color:colors.fg,fontWeight:'600'}}>{prefs.value.font} ▾</Text></Pressable>
        {editable&&<><Glyph colors={colors} label="Justificar texto" selected={draft.alignment==='justify'} icon="reorder-four-outline" onPress={()=>change({alignment:draft.alignment==='justify'?'left':'justify'})}/>
        <Glyph colors={colors} label="Inserir imagem" icon="image-outline" disabled={busy} onPress={()=>void addImage()}/></>}
        <Glyph colors={colors} label="Prévia" icon="eye-outline" onPress={()=>switchTab('Prévia')}/></>}
        <Glyph colors={colors} label={focus?'Sair do foco':'Modo foco'} icon={focus?'contract':'expand'} onPress={()=>{setFocus(!focus);setOptions(false)}}/>
      </>}
      {focus&&<Text style={{flex:1,color:colors.muted,fontSize:12}}>{wordCount} palavras · {busy?'Salvando…':dirty?'Não salvo':'Salvo'}</Text>}
      {editable&&<Glyph colors={colors} label="Salvar documento"  icon="save-outline" disabled={busy||!dirty||!draft.title.trim()} onPress={()=>void save()}/>}
    </View>
    {!focus&&showFonts&&tab==='Texto'&&<RailTabs colors={colors} items={Object.keys(writingFonts)} value={prefs.value.font} change={font=>{prefs.save({font:font as WritingFont});setShowFonts(false)}}/>}
    {!focus&&<View style={{flexDirection:'row',paddingHorizontal:15,paddingVertical:7,justifyContent:'space-between'}}>
      <Text style={{color:colors.muted,fontSize:12}}>{wordCount} palavras{draft.word_goal?' de '+draft.word_goal:''}</Text>
      <Text accessibilityLiveRegion="polite" style={{color:error?colors.error:colors.muted,fontSize:12}}>{busy?'Aguarde…':error?'Erro':!editable?'Leitura':dirty?'Não salvo':'Salvo'}</Text>
    </View>}
    {tab==='Texto' ? <View style={{flex:1}}>
      {!!error && <Text accessibilityRole="alert" numberOfLines={3} style={{color:colors.error}}>{error}</Text>}
      <Field colors={colors} scrollEnabled underlineColorAndroid="transparent" accessibilityLabel="Manuscrito" value={draft.body} onChangeText={body=>change({body})} editable={editable}
        onSelectionChange={({nativeEvent:{selection:s}})=>setSelection(old=>
          old.start===old.end && s.start===s.end ? old : s)} multiline maxLength={50000}
        style={{flex:1,minHeight:0,borderRadius:0,backgroundColor:colors.bg,color:colors.fg,textAlignVertical:"top",fontSize:18,lineHeight:29,padding:18,borderWidth:0,fontFamily:fonts[prefs.value.font],textAlign:draft.alignment}}/>
    </View> : <Vertical key={tab} style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:12}}>
    {tab==='Prévia' && <Manuscript body={draft.body} colors={colors} font={prefs.value.font} alignment={draft.alignment}/>}
    {tab==='Notas' && <>
      <Label colors={colors}>Meta de palavras</Label>
      <Field colors={colors} accessibilityLabel="Meta de palavras" value={goal} keyboardType="number-pad" maxLength={7} editable={editable}
        onChangeText={value=>{const numeric=value.replace(/\D/g,'');if(Number(numeric)<=1000000){setGoal(numeric);change({word_goal:Number(numeric)});}}}/>
      <Field colors={colors} accessibilityLabel="Notas de planejamento" placeholder="Notas de planejamento" value={draft.notes} multiline
        onChangeText={notes=>change({notes})} maxLength={10000} editable={editable}/>
    </>}
    {tab==='Comentários' && <>
      {editable && excerpt.trim() && excerpt.length<=500 && !dirty ? <>
        <Label colors={colors} muted>{excerpt}</Label>
        <Field colors={colors} placeholder="Seu comentário" accessibilityLabel="Seu comentário" value={comment} onChangeText={setComment} multiline maxLength={2000}/>
        <Action colors={colors} label="Enviar comentário" primary disabled={busy || !comment.trim()} onPress={()=>void sendComment()}/>
      </> : editable && <Label colors={colors} muted>Selecione um trecho de até 500 caracteres no texto salvo para comentar.</Label>}
      <Status colors={colors} busy={comments.busy} error={comments.error} retry={()=>void comments.refresh()}/>
      {comments.value?.comments.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border}]}>
        <Label colors={colors} muted>@{item.username} · {dateOf(item.created_at)}</Label>
        <Label colors={colors} muted>“{item.excerpt}”</Label><Label colors={colors}>{item.body}</Label>
      </View>)}
    </>}
    {tab==='Compartilhar' && <>
      <Field colors={colors} accessibilityLabel="Usuário para compartilhar" placeholder="@usuário" value={guest} onChangeText={setGuest}
        autoCapitalize="none" autoCorrect={false} maxLength={31} editable={editable}/>
      <View style={styles.wrap}>
        <Action colors={colors} label="Convidar para leitura beta" disabled={busy || !editable || !guest.trim()} onPress={()=>void shareWith(guest,'read')}/>
        <Action colors={colors} label="Convidar para editar" disabled={busy || !editable || !guest.trim()} onPress={()=>void shareWith(guest,'edit')}/>
      </View>
      {members.map(member=><View key={member.username} style={[styles.card,{borderColor:colors.border}]}>
        <Label colors={colors}>@{member.username} · {member.permission==='edit' ? 'Edição' : 'Leitura'}</Label>
        <Action colors={colors} label="Revogar acesso" disabled={busy || !editable} onPress={()=>void shareWith(member.username,'remove')}/>
      </View>)}
    </>}
    {tab==='Versões' && <>
      {!versions.length && <Label colors={colors} muted>Nenhuma versão anterior salva.</Label>}
      {versions.map(version=><View key={version.revision} style={[styles.card,{borderColor:colors.border}]}>
        <Label colors={colors}>Versão {version.revision} · {dateOf(version.saved_at)}</Label>
        <Text numberOfLines={3} style={{color:colors.muted}}>{version.body}</Text>
        {editable && <Action colors={colors} label="Usar esta versão" disabled={busy} onPress={()=>Alert.alert(
          'Restaurar esta versão?', 'O conteúdo desta versão substituirá o rascunho aberto.',[
            {text:'Cancelar',style:'cancel'},{text:'Restaurar',onPress:()=>{setDraft(pickDraft(version));setGoal(String(version.word_goal));setTab('Texto');}},
          ])}/>}
      </View>)}
    </>}
    {tab==='Arquivo' && <>
      <View style={styles.wrap}>
        <Action colors={colors} label="Exportar Markdown" disabled={busy} onPress={()=>void exportText('md')}/>
        <Action colors={colors} label="Exportar texto" disabled={busy} onPress={()=>void exportText('txt')}/>
        {editable && <Action colors={colors} label="Importar texto" disabled={busy} onPress={()=>draft.body.trim() ?
          Alert.alert('Substituir o manuscrito?', 'O texto importado ocupará o lugar do rascunho aberto.',[
            {text:'Cancelar',style:'cancel'},{text:'Importar',onPress:()=>void importText()},
          ]) : void importText()}/>}
      </View>
      {doc.access==='owner' && <>
        <Action colors={colors} label="Salvar cópia offline" disabled={busy || dirty} onPress={()=>void saveOffline()}/>
        <Action colors={colors} label={doc.archived ? 'Desarquivar' : 'Arquivar documento'} disabled={busy || dirty}
          onPress={()=>void updateArchive(!doc.archived)}/>
      </>}
    </>}
    {editable && <Action colors={colors} label={busy ? 'Aguarde…' : 'Salvar documento'} primary disabled={!draft.title.trim() || busy || !dirty} onPress={()=>void save()}/>}
    {editable && dirty && <Label colors={colors} muted>Alterações ainda não salvas.</Label>}
    <Status colors={colors} busy={busy} error={error}/>
    {!!error && dirty && <Action colors={colors} label="Recarregar versão salva" onPress={()=>Alert.alert('Recarregar documento?',
      'As alterações deste rascunho serão descartadas.',[{text:'Cancelar',style:'cancel'},{text:'Recarregar',onPress:()=>void run(async()=>{
        const result=await reload();
        if(!result) throw Error('Não foi possível recarregar o documento.');
        setDoc(result.document);setDraft(pickDraft(result.document));setGoal(String(result.document.word_goal));setMembers(result.members);setVersions(result.versions);
      })}])}/>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
  </Vertical>}</View>;
}

function OfflineDocument({id,colors,account}:{id:string;colors:Colors;account:string}) {
  const [doc,setDoc]=useState<LocalDoc>();
  const [error,setError]=useState('');
  const prefs=useDocPreferences(account);
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(localPrefix(account)+id).then(raw=>{
      if(!raw) throw Error('A cópia offline está indisponível.');
      if(active) setDoc(JSON.parse(raw));
    }).catch(failure=>{if(active) setError(messageOf(failure));});
    return ()=>{active=false;};
  },[account,id]);
  return <Page colors={colors}>
    <Status colors={colors} busy={!doc && !error} error={error}/>
    {doc && <><Label colors={colors} title>{doc.title}</Label><Label colors={colors} muted>Cópia offline · {dateOf(doc.updated_at)}</Label>
      <Manuscript body={doc.body} colors={colors} font={prefs.value.font}/></>}
  </Page>;
}

export function NativeDocument({id,colors,writing,account,offline,back}:{back:()=>void;id:string;colors:Colors;writing:React.RefObject<boolean>;account:string;offline?:boolean}) {
  const result=useResource<Detail>(offline ? null : queryPath(endpoint,{id}));
  if(offline) return <><Action colors={colors} label="Voltar" onPress={back}/><OfflineDocument id={id} colors={colors} account={account}/></>;
  return result.value?.document ? <Editor back={back} initial={result.value} colors={colors} writing={writing} account={account} reload={()=>result.refresh()}/> :
    <Page colors={colors}><Action colors={colors} label="Voltar" onPress={back}/><Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/></Page>;
}
