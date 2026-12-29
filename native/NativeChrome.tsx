import React, {useEffect,useRef,useState} from 'react';
import {FlatList,Keyboard,Modal,Pressable,ScrollView,Text,View,StyleSheet,type FlatListProps,type ScrollViewProps,type AlertButton,type AlertOptions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type {Colors} from './NativeUI';

export function Chrome({children,dock}:React.PropsWithChildren<{dock:React.ReactNode}>) {
  const [keyboard,setKeyboard]=useState(Keyboard.isVisible());
  const viewport=useRef<View>(null);
  const [inset,setInset]=useState(0);
  const measure=React.useCallback(()=>{
    viewport.current?.measureInWindow((_x,y,_width,height)=>{
      const metrics=Keyboard.metrics();
      setInset(metrics ? Math.max(0,Math.min(height,y+height-metrics.screenY)) : 0);
    });
  },[]);
  useEffect(()=>{
    const open=Keyboard.addListener('keyboardDidShow',()=>{setKeyboard(true);measure()});
    const close=Keyboard.addListener('keyboardDidHide',()=>{setKeyboard(false);setInset(0)});
    return ()=>{open.remove();close.remove()};
  },[measure]);

  return <>
    <View collapsable={false} ref={viewport} onLayout={measure} style={{flex:1,paddingBottom:keyboard?inset:0}}>
      {children}
    </View>
    {!keyboard && dock}
  </>;
}

export function Timeline<T>(props:FlatListProps<T>){
  return <FlatList {...props}/>;
}
export function Vertical(props:ScrollViewProps){
  return <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" {...props}/>;
}

type Sheet={title:string;message?:string;buttons:AlertButton[];options?:AlertOptions};
let present:((s:Sheet)=>void)|undefined;
export const Alert={alert(title:string,message?:string,buttons?:AlertButton[],options?:AlertOptions){
  present?.({title,message,buttons:buttons?.length?buttons:[{text:'Entendi',style:'cancel'}],options});
}};
export function Sheets({colors:c}:{colors:Colors}){
  const [queue,set]=useState<Sheet[]>([]);
  useEffect(()=>{
    const push=(s:Sheet)=>set(old=>[...old,s]);
    present=push;
    return ()=>{if(present===push)present=undefined};
  },[]);
  const s=queue[0];
  if(!s)return null;
  function finish(button?:AlertButton){
    set(old=>old.filter(x=>x!==s));
    if(button)button.onPress?.();
    else s.options?.onDismiss?.();
  }
  const cancel=s.buttons.find(b=>b.style==='cancel');
  const close=()=>finish(cancel);
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#0008'}}>
      <Pressable accessibilityLabel="Fechar" onPress={close} style={StyleSheet.absoluteFill}/>
      <SafeAreaView edges={['bottom','left','right']} style={{maxHeight:'85%',width:'100%',maxWidth:560,alignSelf:'center',backgroundColor:c.bg,borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:20,paddingBottom:8}}>
        <View style={{alignSelf:'center',width:34,height:4,borderRadius:3,marginVertical:12,backgroundColor:c.border}}/>
        <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0}}>
          <Text accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:22,color:c.fg}}>{s.title}</Text>
          {!!s.message&&<Text style={{fontSize:15,lineHeight:22,color:c.muted,marginTop:4}}>{s.message}</Text>}
          <View style={{height:12}}/>
          {s.buttons.filter(b=>b!==cancel).map((button,i)=>{
            const ink=button.style==='destructive'?c.error:c.accent;
            const icon=button.style==='destructive'?'alert-circle-outline':s.title==='Nooklar'?(button.text==='Com comentário'?'create-outline':'repeat-outline'):'chevron-forward';
            return <Pressable key={i} accessibilityRole="button" onPress={()=>finish(button)} style={({pressed})=>({backgroundColor:pressed?c.surface:c.bg,flexDirection:'row',gap:14,alignItems:'center',minHeight:54,borderTopWidth:StyleSheet.hairlineWidth,borderColor:c.border})}>
              <Ionicons name={icon} size={22} color={ink}/>
              <Text style={{flex:1,fontSize:16,fontWeight:'600',color:button.style==='destructive'?ink:c.fg}}>{button.text}</Text>
            </Pressable>
          })}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={close} style={{alignItems:'center',justifyContent:'center',minHeight:48,backgroundColor:c.surface,borderRadius:24,marginVertical:6}}>
          <Text style={{fontWeight:'700',color:c.fg}}>{cancel?.text||'Fechar'}</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  </Modal>
}
