import React,{useState} from 'react';
import {Text,Pressable,View,Image} from 'react-native';
import {type Account,type Colors,type Navigate,Page,Label,Action,Status,Glyph,styles,useResource,nameOf} from './NativeUI';
import {eventContent,eventImageUrl,type LiteraryEvent} from '../lib/discovery/events';
import {contentUri} from './pilot-api';
import {panel} from './NativePanels';

type Update={id:string;story_id:string;story_title:string;story_cover_url?:string;chapter_number:number;chapter_title:string;scheduled_for:string;author:Account};
const start=(date:Date,offset=0)=>new Date(date.getFullYear(),date.getMonth()+offset,1);
const format=(d:Date)=>d.toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'});
const local=(s:string)=>new Date(/^\d{4}-\d\d-\d\d$/.test(s)?s+'T00:00:00':s);
function period(item:Update|LiteraryEvent){
  if('scheduled_for' in item){const at=local(item.scheduled_for).getTime();return [at,at]}
  return [local(item.starts_at).getTime(),local(item.ends_at).getTime()];
}
export function agenda(month:Date,items:(Update|LiteraryEvent)[]){
  const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const rows=items.map(item=>({item,range:period(item)})).filter(({range:[a,b]})=>a<+start(month,1)&&b>=+month&&b>=a).sort((a,b)=>a.range[0]-b.range[0]);
  const groups=Array.from({length:days},(_,i)=>{
    const d=new Date(month);d.setDate(i+1);
    const next=new Date(d);next.setDate(i+2);
    return rows.filter(({range:[a,b]})=>a<+next&&b>=+d);
  });
  return {days,rows,groups};
}
export function NativeCalendar({colors:c,navigate,eventsFirst=false,guest=false,login}:{colors:Colors;navigate:Navigate;eventsFirst?:boolean;guest?:boolean;login?:()=>void}){
  const [events,setEvents]=useState(eventsFirst||guest);
  const [month,setMonth]=useState(()=>start(new Date()));
  const [all,setAll]=useState(false);
  const [day,setDay]=useState<number>();
  const [open,setOpen]=useState<string>();
  const data=useResource<{updates?:Update[];events?:LiteraryEvent[]}>(events?'/api/events':guest?null:'/api/upcoming-updates',0,guest);
  const {rows,groups,days}=agenda(month,events?data.value?.events??[]:data.value?.updates??[]);
  const visible=all&&events?(data.value?.events??[]).map(item=>({item,range:period(item)})):day?groups[day-1]??[]:rows;
  const today=new Date();
  function move(value:Date){setAll(false);setMonth(value);setDay(undefined);setOpen(undefined)}
  const dot=events?(c.dark?'#e4b5ff':'#803c98'):c.accent;
  return <Page colors={c}>
    <Label colors={c} title>Calendário e eventos</Label>
    <View style={[styles.row,{alignItems:'stretch'}]}>
      {['Atualizações','Eventos literários'].map((label,i)=><Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:events===!!i}}
        onPress={()=>{setAll(false);setEvents(!!i);setDay(undefined);setOpen(undefined)}} style={{flex:1,justifyContent:'center',alignItems:'center',borderRadius:16,padding:9,minHeight:48,backgroundColor:events===!!i?c.accent:c.surface}}>
        <Text style={{textAlign:'center',fontWeight:'700',color:events===!!i?c.onAccent:c.fg}}>{label}</Text>
      </Pressable>)}
    </View>
    <Label colors={c} muted>{events?'Mostras, desafios e encontros da comunidade.':'Capítulos programados dos autores que você segue.'}</Label>
    <View style={[panel(c),{padding:8,gap:5}]}>
      <View style={styles.row}>
        <Glyph colors={c} icon="chevron-back" label="Mês anterior" onPress={()=>move(start(month,-1))}/>
        <Text accessibilityLiveRegion="polite" style={{flex:1,textAlign:'center',color:c.fg,fontSize:17,fontFamily:'nkoutfit',textTransform:'capitalize'}}>{month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</Text>
        <Glyph colors={c} icon="chevron-forward" label="Próximo mês" onPress={()=>move(start(month,1))}/>
      </View>
      <View style={{flexDirection:'row'}}>{['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(w=><Text key={w} style={{flex:1,textAlign:'center',color:c.muted,fontSize:12}}>{w}</Text>)}</View>
      {Array.from({length:Math.ceil((month.getDay()+days)/7)},(_,week)=><View key={week} style={{flexDirection:'row'}}>
        {Array.from({length:7},(_,col)=>{
          const n=week*7+col-month.getDay()+1;
          if(n<1||n>days)return <View key={col} style={{flex:1}}/>;
          const selected=day===n,current=+start(today)===+month&&today.getDate()===n;
          const count=groups[n-1].length;
          return <Pressable key={col} accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={format(new Date(month.getFullYear(),month.getMonth(),n))+(current?', hoje':'')+(count?', '+count+(events?' eventos':' capítulos'):'')}
            onPress={()=>{setAll(false);setDay(selected?undefined:n);setOpen(undefined)}} style={{flex:1,minHeight:42,borderRadius:12,alignItems:'center',justifyContent:'center',borderWidth:1.5,borderColor:current?c.accent:'transparent',backgroundColor:selected?c.accent:'transparent'}}>
            <Text style={{color:selected?c.onAccent:c.fg,fontWeight:count||current?'800':'400'}}>{n}</Text>
            <View style={{height:6,width:6,borderRadius:3,marginTop:2,backgroundColor:count?selected?c.onAccent:dot:'transparent'}}/>
          </Pressable>
        })}
      </View>)}
      <View style={[styles.wrap,{padding:6}]}>
        {['Hoje','Selecionado',events?'Evento literário':'Capítulo programado'].map((label,i)=><View key={label} style={styles.row}>
          <View style={{width:i===2?8:13,height:i===2?8:13,borderRadius:i===2?5:4,borderColor:c.accent,borderWidth:i===0?1.5:0,backgroundColor:i===0?'transparent':i===1?c.accent:dot}}/>
          <Text style={{color:c.muted,fontSize:12}}>{label}</Text>
        </View>)}
      </View>
    </View>
    <View style={[styles.wrap,{alignItems:'center',justifyContent:'space-between'}]}>
      <Label colors={c}>{all&&events?'Todos os eventos':day?format(new Date(month.getFullYear(),month.getMonth(),day)):'Programação do mês'}</Label>
      {events&&<Action colors={c} label={all?'Ver calendário do mês':'Todos os eventos'} onPress={()=>{setDay(undefined);setAll(!all)}}/>}
      {day&&<Action colors={c} label="Ver mês" onPress={()=>setDay(undefined)}/>}
      {+start(today)!==+month&&<Action colors={c} label="Mês atual" onPress={()=>move(start(today))}/>}
    </View>
    {guest&&!events?<Action colors={c} label="Entrar para ver minhas atualizações" onPress={()=>login?.()}/>:<>
      <Status colors={c} busy={data.busy} error={data.error} retry={()=>void data.refresh()} empty={!visible.length?'Nenhum '+(events?'evento':'capítulo')+' programado para este '+(day?'dia.':'mês.'):undefined}/>
      {visible.map(({item,range:[a,b]})=>{
        if('scheduled_for' in item)return <Pressable accessibilityRole="button" key={item.id} onPress={()=>navigate('/historia/'+item.story_id)} style={[panel(c),styles.row]}>
          {!!item.story_cover_url&&<Image source={{uri:contentUri(item.story_cover_url)}} style={{width:54,height:78,borderRadius:7}}/>}
          <View style={{flex:1,gap:4}}>
            <Text style={{fontWeight:'700',color:c.accent}}>{new Date(a).toLocaleString('pt-BR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</Text>
            <Label colors={c}>{item.story_title}</Label><Label colors={c} muted>{nameOf(item.author)} · Cap. {item.chapter_number} {item.chapter_title}</Label>
          </View>
        </Pressable>
        const details=eventContent(item);
        return <View key={item.id} style={panel(c)}>
          <Label colors={c}>{item.title}</Label>
          <Label colors={c} muted>{format(new Date(a))+' a '+format(new Date(b))}</Label>
          {open===item.id&&<>
            {details.images.map(img=><Image key={img.id} accessibilityLabel={img.alt} resizeMode="contain" style={{height:190,width:'100%'}} source={{uri:contentUri(eventImageUrl(item.id,img))}}/>)}
            {[details.description,details.format,details.eligibility,details.entry_limit,details.instructions,details.rules,...details.topics.map(t=>t.title+'\n'+t.text)].filter(Boolean).map((t,i)=><Label key={i} colors={c}>{t}</Label>)}
          </>}
          <Action colors={c} label={open===item.id?'Fechar detalhes':'Ver evento'} onPress={()=>setOpen(open===item.id?undefined:item.id)}/>
        </View>
      })}
    </>}
  </Page>
}
