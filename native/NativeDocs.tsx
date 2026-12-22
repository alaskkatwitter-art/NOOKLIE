import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { cacheDirectory, readAsStringAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import { nookdocsImage, writingFonts, type WritingFont } from '../lib/nookdocs-format';
import { Action, Field, Label, Page, RailTabs, Status, attach, dateOf, messageOf, styles, useResource, type Colors, type Navigate } from './NativeUI';
import { api, contentUri, queryPath, send } from './pilot-api';

type Card = {id:string;title:string;access:'owner'|'read'|'edit';archived:number;updated_at:string;preview?:string};
type Draft = {title:string;body:string;notes:string;word_goal:number;alignment?:'left'|'justify'};
type Document = Card & Draft & {revision:number};
type Version = Draft & {revision:number;saved_at:string};
type SharedMember = {username:string;permission:'read'|'edit'};
type Comment = {id:string;excerpt:string;body:string;username:string;created_at:string};
type Detail = {document:Document;versions:Version[];members:SharedMember[]};
type LocalDoc = Pick<Document,'id'|'title'|'body'|'updated_at'>;
type Preferences = {font:WritingFont;autosave:boolean;sort:'Recentes'|'Título';grid:boolean};
const endpoint='/api/nookdocs';
const defaults:Preferences={font:'Padrão',autosave:true,sort:'Recentes',grid:false};
const fonts:Record<WritingFont,string|undefined>={'Padrão':undefined,'DM Sans':'sans-serif',Georgia:'serif',Arial:'sans-serif','Times New Roman':'serif','Courier New':'monospace'};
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

export function NativeDocs({colors,navigate,account}:{colors:Colors;navigate:Navigate;account:string}) {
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
  const options=['Documentos','Compartilhados','Arquivo','Offline','Configurações'];
  const documents=(result.value?.documents ?? []).filter(item=>tab==='Compartilhados' ? item.access!=='owner' :
    item.access==='owner' && Boolean(item.archived)===(tab==='Arquivo'));
  const term=search.trim().toLocaleLowerCase('pt-BR');
  const cards=documents.filter(item=>item.title.toLocaleLowerCase('pt-BR').includes(term))
    .sort((a,b)=>prefs.value.sort==='Título' ? a.title.localeCompare(b.title,'pt-BR') : b.updated_at.localeCompare(a.updated_at));
  return <Page colors={colors}>
    <Label colors={colors} title>NookDocs</Label>
    <RailTabs colors={colors} items={options} value={tab} change={value=>{setError('');setSearch('');setTab(value);}}/>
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
      {offline.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Action colors={colors} label={item.title} icon="document-text-outline" onPress={()=>navigate(docRoute(item.id,true))}/>
        <Action colors={colors} label="Remover cópia offline" onPress={()=>void AsyncStorage.removeItem(localPrefix(account)+item.id)
          .then(loadOffline).catch(failure=>setError(messageOf(failure)))}/>
      </View>)}
    </> : <>
      {tab==='Documentos' && <Action colors={colors} label="Novo documento" icon="add" primary disabled={busy} onPress={()=>void create()}/>}
      <Field colors={colors} accessibilityLabel="Buscar documentos" placeholder="Buscar documentos" value={search} onChangeText={setSearch}/>
      <Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}
        empty={result.value && !cards.length ? 'Nenhum documento nesta área.' : undefined}/>
      <View style={prefs.value.grid ? styles.wrap : {gap:8}}>
        {cards.map(item=><View key={item.id} style={[styles.card,{borderColor:colors.border,backgroundColor:colors.surface,width:prefs.value.grid ? '48%' : '100%'}]}>
          <Action colors={colors} label={item.title} icon="document-text-outline" onPress={()=>navigate(docRoute(item.id))}/>
          <Label colors={colors} muted>{dateOf(item.updated_at)}{item.access==='read' ? ' · Leitura' : item.access==='edit' ? ' · Edição compartilhada' : ''}</Label>
          {!!item.preview && <Text numberOfLines={2} style={{color:colors.muted}}>{item.preview}</Text>}
        </View>)}
      </View>
    </>}
    <Status colors={colors} error={error}/>
  </Page>;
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

function Editor({initial,colors,writing,account,reload}:{initial:Detail;colors:Colors;writing:React.RefObject<boolean>;account:string;reload:()=>Promise<Detail|undefined>}) {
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
  const dirty=JSON.stringify(draft)!==JSON.stringify(pickDraft(doc));
  const prefs=useDocPreferences(account);
  const comments=useResource<{comments:Comment[]}>(tab==='Comentários' ? queryPath(endpoint+'/comments',{id:doc.id}) : null);
  const excerpt=draft.body.slice(selection.start,selection.end);
  const wordCount=draft.body.trim() ? draft.body.trim().split(/\s+/u).length : 0;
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
  return <Page colors={colors}>
    <Field colors={colors} accessibilityLabel="Título" value={draft.title} onChangeText={title=>change({title})} editable={editable} maxLength={160}/>
    <RailTabs colors={colors} items={tabs} value={tab} change={value=>{
      setTab(value);setError('');setNotice('');
      if(value==='Versões') void reload().then(next=>{if(next) setVersions(next.versions);});
    }}/>
    <Label colors={colors} muted>{wordCount} {wordCount===1 ? 'palavra' : 'palavras'}{draft.word_goal ? ' de '+draft.word_goal : ''}</Label>
    {tab==='Texto' && <>
      <Field colors={colors} accessibilityLabel="Manuscrito" value={draft.body} onChangeText={body=>change({body})} editable={editable}
        onSelectionChange={event=>setSelection(event.nativeEvent.selection)} multiline maxLength={50000}
        style={{minHeight:310,fontFamily:fonts[prefs.value.font],textAlign:draft.alignment}}/>
      {editable && <View style={styles.wrap}>
        <Action colors={colors} label="Inserir imagem" icon="image-outline" disabled={busy} onPress={()=>void addImage()}/>
        {!!excerpt.trim() && <Action colors={colors} label="Comentar trecho" disabled={dirty || busy || excerpt.length>500} onPress={()=>setTab('Comentários')}/>}
      </View>}
      {editable && <RailTabs colors={colors} items={['À esquerda','Justificado']} value={draft.alignment==='justify' ? 'Justificado' : 'À esquerda'}
        change={value=>change({alignment:value==='Justificado' ? 'justify' : 'left'})}/>}
    </>}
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
  </Page>;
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

export function NativeDocument({id,colors,writing,account,offline}:{id:string;colors:Colors;writing:React.RefObject<boolean>;account:string;offline?:boolean}) {
  const result=useResource<Detail>(offline ? null : queryPath(endpoint,{id}));
  if(offline) return <OfflineDocument id={id} colors={colors} account={account}/>;
  return result.value?.document ? <Editor initial={result.value} colors={colors} writing={writing} account={account} reload={()=>result.refresh()}/> :
    <Page colors={colors}><Status colors={colors} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/></Page>;
}
