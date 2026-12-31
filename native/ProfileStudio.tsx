import React,{useState} from 'react'
import {Text,View,Pressable} from 'react-native'
import {Image} from 'expo-image'
import {launchImageLibraryAsync} from 'expo-image-picker'
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator'
import {Action,Page,Label,Status,Colors,Navigate,useResource,messageOf,Tabs,styles} from './NativeUI'
import {api} from './pilot-api'
import {bevel} from './native-themes'
export type Design={retro?:boolean;fontColor?:string;paper:number;frame:number;assets:string[];items:number[][]}
type State={owner:string;revision:number;active:Design|null;slots:(Design|null)[]}
const url='/nookbusiness/studio'
export function Stickers({design,area=0}:{design?:Design;area?:number}){
 const items=design?.items.filter(i=>(i[8]||0)===area&&i[0]>=12)
 if(!items?.length)return null
 return <View pointerEvents="none" style={{height:area===0? '100%':90,width:'100%',overflow:'hidden',position:area===0?'absolute':'relative'}}>
 {items.map(([n,x,y,w,angle,a,flip],i)=><Image key={i} source={{uri:design!.assets[n-12]}} contentFit="contain" style={{position:'absolute',width:w+'%' as `${number}%`,height:'100%',left:`${x-w/2}%`,top:`${y-50}%`,opacity:a/100,transform:[{rotate:angle+'deg'},{scaleX:flip?-1:1}]}}/>)}
 </View>
}
export function Studio({colors:c,navigate}:{colors:Colors;navigate:Navigate}){
 const data=useResource<State>(url)
 const [local,set]=useState<Design>(),[busy,wait]=useState(false),[error,fail]=useState(''),[note,notify]=useState('')
 const [selected,pick]=useState(-1)
 const d=local??data.value?.active??{paper:0,frame:0,items:[],assets:[]}
 const item=d.items[selected]
 const change=(p:Partial<Design>)=>{set({...d,...p});notify('');fail('')}
 const adjust=(k:number,v:number)=>change({items:d.items.map((a,i)=>i===selected?Object.assign([...a],{[k]:v}):a)})
 async function add(){
 wait(true);fail('')
 try{
 const result=await launchImageLibraryAsync({mediaTypes:['images']})
 if(result.canceled)return
 const {width,height,uri}=result.assets[0]
 const {base64}=await manipulateAsync(uri,[{resize:width>=height?{width:320}:{height:320}}],{format:SaveFormat.WEBP,compress:.74,base64:true})
 if(!base64||base64.length>47976)throw Error('Escolha um adesivo menor ou mais simples.')
 change({assets:[...d.assets,'data:image/webp;base64,'+base64],items:[...d.items,[12+d.assets.length,50,50,30,0,100,0,0,0]]})
 pick(d.items.length)
 }catch(e){fail(messageOf(e))}finally{wait(false)}
 }
 async function save(mode:'publish'|'clear'|'save',slot=0){
 const state=data.value
 if(!state||busy)return
 wait(true);fail('');notify('')
 const slots=state.slots.map((s,i)=>mode==='save'&&slot===i?d:s)
 const active=mode==='clear'?null:mode==='publish'?d:state.active
 try{
 if(JSON.stringify(d).length>115000&&mode!=='clear')throw Error('A colagem ficou grande. Remova um adesivo.')
 const revision=await api<number>(url,{studio:state.owner,method:'POST',body:JSON.stringify({revision:state.revision,slots,active,mode})})
 data.setValue({...state,active,slots,revision})
 if(mode==='save')notify('Rascunho salvo.')
 else navigate('/perfil')
 }catch(e){fail((e as {status?:number}).status===409?'Perfil alterado em outra tela. Reabra o NookStudio.':messageOf(e))}finally{wait(false)}
 }
 const areas=['Capa','Abaixo da bio','Obras','Mural','Listas','Republicados','Sobre','Laterais','Caixas do mural']
 return <Page colors={c}><Label title colors={c}>NookStudio</Label>
 <Status colors={c} busy={data.busy||busy} error={data.error||error}/>
 {data.value&&<View pointerEvents={busy?'none':'auto'} style={{gap:12}}>
 <Action colors={c} primary={!!d.retro} label={d.retro?'Nooklie.exe selecionado · Desmarcar':'Selecionar Nooklie.exe'} onPress={()=>change({retro:!d.retro})}/>
 <View style={d.retro?{...bevel(),padding:5,backgroundColor:'#c4c4c4'}:{backgroundColor:c.surface,borderRadius:18,padding:10}}>
 {d.retro&&<ExeBar/>}
 <View style={{height:135,backgroundColor:d.retro?'#a497d9':c.bg,justifyContent:'center',alignItems:'center'}}>
 <Text style={{color:d.retro?d.fontColor||'#17172c':c.fg,fontFamily:d.retro?'monospace':'nkoutfit'}}>{areas[item?.[8]||0]}</Text>
 <Stickers design={d} area={item?.[8]||0}/></View></View>
 {d.retro&&<View style={styles.wrap}>{['#17172c','#161960','#68305d','#005048','#6f2715'].map(color=><Pressable key={color} accessibilityLabel={'Cor '+color} onPress={()=>change({fontColor:color})} style={{borderRadius:20,width:40,height:40,backgroundColor:color,borderWidth:3,borderColor:color===d.fontColor?c.accent:c.border}}/>)}</View>}
 <Action colors={c} primary label="Aplicar ao perfil" onPress={()=>void save('publish')}/>
 <Action colors={c} label="Adicionar adesivo" disabled={d.assets.length>=8||d.items.length>=20} onPress={()=>void add()}/>
 <View style={styles.wrap}>{d.items.map((a,i)=><Pressable key={i} accessibilityLabel={'Adesivo '+(i+1)} onPress={()=>pick(i)}><Image source={{uri:d.assets[a[0]-12]}} style={{width:52,height:52,borderWidth:2,borderColor:i===selected?c.accent:c.border}} contentFit="contain"/></Pressable>)}</View>
 {item&&<>
 <Tabs colors={c} items={areas.filter(a=>a!=='Laterais')} value={areas[item[8]||0]} change={a=>change({items:d.items.map((v,i)=>i===selected?[...v.slice(0,3),Math.min(45,v[3]),...v.slice(4,8),areas.indexOf(a),0,...(a===areas[8]?[1]:[])]:v)})}/>
 <View style={styles.wrap}>{['Esquerda','Direita','Subir','Descer','Menor','Maior'].map((label,i)=>{const k=1+Math.floor(i/2);return <Action key={label} colors={c} label={label} onPress={()=>adjust(k,Math.max(k===3?5:0,Math.min(k===3&&item[10]!==1?45:100,item[k]+(i%2?5:-5))))}/>})}</View>
 <Action colors={c} label="Remover adesivo" onPress={()=>{const left=d.items.filter((_,i)=>i!==selected),used=left.some(v=>v[0]===item[0]);change(used?{items:left}:{items:left.map(v=>v[0]>item[0]?[v[0]-1,...v.slice(1)]:v),assets:d.assets.filter((_,i)=>i!==item[0]-12)});pick(-1)}}/></>}
 {!!note&&<Label colors={c}>{note}</Label>}
 {data.value.slots.map((s,i)=><View key={i} style={styles.wrap}><Action colors={c} label={'Salvar no espaço '+(i+1)} onPress={()=>void save('save',i)}/>{s&&<Action colors={c} label="Carregar" onPress={()=>{set(s);pick(-1)}}/>}</View>)}
 {data.value.active&&<Action colors={c} label="Retirar decoração do perfil" onPress={()=>void save('clear')}/>}
 </View>}</Page>
}
export function ExeBar(){return <View style={{backgroundColor:'#161960',padding:7,flexDirection:'row'}}><Text style={{fontFamily:'monospace',color:'white',fontWeight:'bold',flex:1}}>Nooklie.exe</Text><Text style={{color:'white'}}>─   □   ×</Text></View>}
