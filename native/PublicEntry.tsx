import React,{useEffect,useState} from 'react';
import {BackHandler,Pressable,Text,View,ScrollView,TextInput} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Image} from 'expo-image';
import {Back,Button,look as s,rose as c} from './AccessDesign';
import {type Account,Status,useResource,Glyph} from './NativeUI';
import {queryPath,contentUri} from './pilot-api';
import {ChapterPreview,type Chapter} from './NativeReader';
import {readingLabels} from './reading-labels';
import {NativeCalendar} from './NativeCalendar';
import {NativeNews} from './NativeExtras';

type Story=Account&{id:string;title:string;author?:Account;story_kind?:string;fandom?:string;cover_url?:string;rating?:string;description?:string;content_warnings?:string};
type Shelf={stories:Story[];authors:(Account&{chapters:number})[]};
const name=(b:Story)=>b.author?.display_name||b.display_name||b.author?.username||b.username;
const category=(b:Story)=>b.story_kind==='original'?'Obra original':b.fandom||'Fanfic';
const allowed=(b:Story)=>['Livre','10','12','14','16'].includes(b.rating??'');
function Cover({book,w,h}:{book:Story;w?:number;h?:number}){
  const uri=contentUri(book.cover_url);
  return <View style={{width:w??'100%',height:h,aspectRatio:h?undefined:1,borderRadius:10,overflow:'hidden',backgroundColor:'#653048',alignItems:'center',justifyContent:'center'}}>
    {uri?<Image source={uri} style={{width:'100%',height:'100%'}} contentFit="cover"/>:<Ionicons name="book-outline" color={c.accent} size={31}/>}
  </View>
}
type Open=(id:string)=>void;
function Showcase({open,explore,login,register,go}:{open:Open;explore:(kind:string,q?:string)=>void;login:()=>void;register:()=>void;go:Open}){
  const shelf=useResource<Shelf>('/api/public-showcase',0,true);
  const [index,set]=useState(0);
  const books=shelf.value?.stories?.filter(allowed)??[],book=books[index%books.length];
  return <ScrollView contentContainerStyle={s.page}>
    <Text accessibilityRole="header" style={[s.title,{fontSize:38,lineHeight:43}]}>Encontre uma história,{'\n'}<Text style={{fontStyle:'italic',color:c.accent}}>ou escreva a sua.</Text></Text>
    <Text style={s.text}>Descubra fanfics e obras originais, e encontre a sua próxima leitura.</Text>
    <Button label="Explore histórias e universos ›" primary press={()=>explore('')}/>
    <View style={s.row}><Button grow label="Entrar" press={login}/><Button grow label="Criar conta" press={register}/></View>
    <View style={s.card}>
      <Text style={[s.title,{fontSize:27,lineHeight:31}]}>Explore as obras da comunidade</Text>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={()=>explore('')}><Text style={[s.link,{textAlign:'center'}]}>confira todas ›</Text></Pressable>
      <Status colors={c} busy={shelf.busy} error={shelf.error} retry={()=>void shelf.refresh()} empty={!book?'Nenhuma obra pública disponível.':undefined}/>
      {book&&<>
        <View style={[s.row,{justifyContent:'center'}]}>
          {[-1,0,1].map(n=>{
            const at=(index+n+books.length)%books.length,b=books[at];
            if(n!==0&&(books.length===1||books.length===2&&n===-1))return null;
            return <Pressable key={n} accessibilityRole="button" accessibilityLabel={b.title} onPress={()=>n?set(at):open(b.id)} style={{width:n?'24%':'39%',opacity:n?.78:1}}>
              <Cover book={b} h={n?116:148}/>
            </Pressable>
          })}
        </View>
        <Pressable accessibilityRole="button" onPress={()=>open(book.id)} style={{alignItems:'center',gap:4}}>
          <Text style={{color:c.accent,fontStyle:'italic'}}>{category(book)}</Text><Text style={[s.title,{textAlign:'center'}]}>{book.title}</Text>
          <Text style={s.small}>{name(book)}</Text><Text style={s.link}>Ver história</Text>
        </Pressable>
      </>}
    </View>
    <View style={s.row}><Button grow label="Calendário oficial" press={()=>go('/calendario')}/><Button grow label="Jornal Nooklie" press={()=>go('/noticias')}/></View>
    <View style={{alignSelf:'center'}}><Button label="Obras originais" press={()=>explore('original')}/></View>
    {!!shelf.value?.authors?.length&&<View style={s.card}>
      <Text style={[s.title,{fontSize:27}]}>Autores do mês</Text>
      <Text style={s.small}>Quem mais publicou capítulos de histórias públicas neste mês</Text>
      <ScrollView horizontal contentContainerStyle={{gap:10}}>
        {shelf.value.authors.map(a=><Pressable key={a.username} accessibilityRole="button" onPress={()=>explore('',a.username)} style={{width:89,gap:5,alignItems:'center'}}>
          <Image source={contentUri(a.avatar_url)} style={{width:82,height:82,borderRadius:42,backgroundColor:c.accent}}/>
          <Text numberOfLines={2} style={{textAlign:'center',color:c.fg,fontWeight:'700'}}>{a.display_name||a.username}</Text>
          <Text style={[s.small,{textAlign:'center',fontSize:12}]}>{a.chapters} {a.chapters===1?'capítulo':'capítulos'}</Text>
        </Pressable>)}
      </ScrollView>
    </View>}
  </ScrollView>
}
function Browse({kind,query,update,open}:{kind:string;query:string;update:(kind:string,q:string)=>void;open:Open}){
  const [text,set]=useState(query);
  const [page,move]=useState(1);
  useEffect(()=>{const timer=setTimeout(()=>{if(query!==text.trim()){move(1);update(kind,text.trim())}},400);return()=>clearTimeout(timer)},[text,query,kind,update]);
  const data=useResource<{stories:Story[];has_more:boolean}>(queryPath('/api/explore',{q:query,kind:kind||undefined,page:String(page)}),0,true);
  const books=data.value?.stories?.filter(allowed)??[];
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    <Text style={s.title}>Explorar</Text>
    <Text style={s.text}>Buscar</Text>
    <TextInput accessibilityLabel="Buscar" placeholder="Título, autor ou fandom" placeholderTextColor={c.muted} maxLength={100} value={text} onChangeText={set} returnKeyType="search"
      onSubmitEditing={()=>{move(1);update(kind,text.trim())}} style={{color:c.fg,backgroundColor:'#1d0e16',minHeight:50,paddingHorizontal:14,borderRadius:10,borderWidth:1,borderColor:c.border}}/>
    <View style={[s.row,{flexWrap:'wrap'}]}>{[['','Tudo'],['fanfic','Fanfics'],['original','Originais']].map(([key,label])=><Button key={label} label={label} primary={kind===key} press={()=>{move(1);update(key,text.trim())}}/>)}</View>
    <Status colors={c} busy={data.busy} error={data.error} retry={()=>void data.refresh()} empty={!books.length?'Nenhuma história encontrada.':undefined}/>
    <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:18}}>
      {books.map(b=><Pressable key={b.id} accessibilityRole="button" style={{width:'48%',gap:4}} onPress={()=>open(b.id)}>
        <Cover book={b}/><Text numberOfLines={2} style={[s.text,{fontWeight:'bold'}]}>{b.title}</Text><Text numberOfLines={2} style={s.small}>{name(b)} · {category(b)}</Text>
      </Pressable>)}
    </View>
    <View style={s.row}>{page>1&&<Button label="Anterior" press={()=>move(page-1)}/>}{data.value?.has_more&&<Button label="Próxima" press={()=>move(page+1)}/>}</View>
  </ScrollView>
}
function Summary({id,read,save}:{id:string;read:Open;save:()=>void}){
  const result=useResource<{story:Story;chapters:Chapter[]}>('/api/stories/'+encodeURIComponent(id),0,true);
  const b=result.value?.story;
  const chapters=(result.value?.chapters??[]).filter(x=>x.published===undefined||!!x.published);
  const labels=readingLabels(chapters);
  return <ScrollView contentContainerStyle={s.page}>
    <Status colors={c} busy={result.busy} error={result.error} retry={()=>void result.refresh()}/>
    {b&&b.id===id&&allowed(b)?<>
      <View style={{alignItems:'center',gap:6}}>
        <Cover book={b} w={150} h={211}/>
        <Text style={{color:c.accent,fontSize:16,fontStyle:'italic'}}>{category(b)}</Text>
        <Text style={[s.title,{textAlign:'center'}]}>{b.title}</Text><Text style={s.text}>{name(b)}</Text>
      </View>
      <View style={s.row}><Button grow primary label="Começar a ler" disabled={!chapters.length} press={()=>read(chapters[0].id)}/><Button label="Salvar" press={save}/></View>
      <Text style={s.small}>Classificação {b.rating}{b.content_warnings?' · '+b.content_warnings:''}</Text>
      <Text style={s.text}>{b.description}</Text>
      <Text style={[s.title,{fontSize:26}]}>Capítulos</Text>
      {!chapters.length&&<Text style={s.small}>Nenhum capítulo publicado.</Text>}
      {chapters.map(ch=><Pressable key={ch.id} accessibilityRole="button" onPress={()=>read(ch.id)} style={[s.row,{borderBottomWidth:1,borderColor:c.border,paddingBottom:13}]}>
        <View style={{flex:1}}><Text style={[s.text,{fontWeight:'700'}]}>{labels.get(ch.id)?.label}</Text><Text style={s.small}>{ch.title}</Text></View>
        <Ionicons name="chevron-forward" color={c.accent} size={20}/>
      </Pressable>)}
    </>:b&&<Text style={s.small}>Obra indisponível na vitrine pública.</Text>}
  </ScrollView>
}
function Read({id,story,back}:{id:string;story:string;back:()=>void}){
  const data=useResource<{chapter:Chapter&{story_id:string}}>('/api/chapters/'+encodeURIComponent(id),0,true);
  const ch=data.value?.chapter;
  return <ScrollView contentContainerStyle={s.page}>
    <Status colors={c} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/>
    {ch&&ch.id===id&&ch.story_id===story&&ch.body?<><Text style={s.title}>{ch.title}</Text><ChapterPreview colors={c} html={ch.body}/><Button label="Ver capítulos" press={back}/></>:!data.busy&&!data.error&&<Text style={s.small}>Capítulo indisponível.</Text>}
  </ScrollView>
}
export function WelcomeScreen({onContinue,onRegister}:{onContinue:(story?:string)=>void;onRegister:()=>void}){
  const [routes,set]=useState(['/']);
  const [menu,toggle]=useState(false);
  const [filter,update]=useState({kind:'',query:''});
  const path=routes[routes.length-1];
  const story=path.startsWith('/historia/')?path.split('/')[2]:undefined;
  const login=()=>onContinue();
  function go(next:string){
    toggle(false);
    set(old=>old.includes(next)?old.slice(0,old.indexOf(next)+1):[...old,next]);
  }
  function back(){if(menu)toggle(false);else set(old=>old.length>1?old.slice(0,-1):old)}
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!menu&&routes.length===1)return false;back();return true});return()=>sub.remove()},[routes,menu]);
  const explore=(kind:string,query='')=>{update({kind,query});go('/explorar')};
  const open=(id:string)=>go('/historia/'+id);
  return <View style={{flex:1,backgroundColor:c.bg}}>
    {story||path.startsWith('/capitulo/')?<View style={{paddingHorizontal:12,paddingTop:5}}><Back press={back}/></View>:
    <View style={[s.row,{paddingHorizontal:17,paddingTop:8,justifyContent:'space-between'}]}>
      <View style={{width:72}}>{path==='/'||path==='/explorar'?<Glyph colors={c} label="Menu" icon={menu?'close':'menu'} onPress={()=>toggle(!menu)}/>:<Back press={back}/>}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="Início" hitSlop={8} onPress={()=>go('/')}><Ionicons name="cloud" color={c.accent} size={46}/></Pressable>
      <Button label="Entrar" primary press={login}/>
    </View>}
    {menu?<ScrollView contentContainerStyle={s.page}>
      <Button label="Início" press={()=>go('/')}/><Button label="Explorar" press={()=>explore('')}/><Button label="Calendário oficial" press={()=>go('/calendario')}/><Button label="Jornal Nooklie" press={()=>go('/noticias')}/><Button label="Criar conta" primary press={onRegister}/>
    </ScrollView>:story?<Summary id={story} read={id=>go('/capitulo/'+id)} save={()=>onContinue(story)}/>:
    path.startsWith('/capitulo/')?<Read id={path.split('/')[2]} story={routes[routes.length-2].split('/')[2]} back={back}/>:
    path==='/explorar'?<Browse {...filter} update={(kind,query)=>update({kind,query})} open={open}/>:
    path==='/calendario'?<NativeCalendar guest colors={c} navigate={go} login={login}/>:
    path.startsWith('/noticias')?<NativeNews key={path} guest colors={c} navigate={go} id={path.split('/').pop()==='noticias'?undefined:path.split('/').pop()}/>:
    <Showcase open={open} login={login} register={onRegister} go={go} explore={explore}/>}
  </View>
}
