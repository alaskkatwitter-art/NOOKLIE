import React, {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Animated,FlatList,Keyboard,Modal,Pressable,ScrollView,Text,View,StyleSheet,type FlatListProps,type ScrollViewProps,type AlertButton,type AlertOptions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type {Colors} from './NativeUI';
import {useReducedMotion} from './NativeMotion';

const DockContext=createContext<((show:boolean)=>void)|undefined>(undefined);
export function Chrome({route,children,dock}:React.PropsWithChildren<{route:string;dock:React.ReactNode}>) {
  const [shown,show]=useState(true);
  const [keyboard,setKeyboard]=useState(Keyboard.isVisible());
  // Only reserve the part of the keyboard still covering the resized window.
  const viewport=useRef<View>(null);
  const [inset,setInset]=useState(0);
  const measure=React.useCallback(()=>{
    viewport.current?.measureInWindow((_x,y,_w,h)=>{
      const kb=Keyboard.metrics();
      setInset(kb?Math.max(0,Math.min(h,y+h-kb.screenY)):0);
    });
  },[]);
  useEffect(()=>{if(keyboard)measure();else setInset(0)},[keyboard,route,measure]);
  const progress=useRef(new Animated.Value(1)).current;
  const reduced=useReducedMotion();
  useEffect(()=>{
    const open=Keyboard.addListener('keyboardDidShow',()=>{setKeyboard(true);measure()});
    const close=Keyboard.addListener('keyboardDidHide',()=>{setKeyboard(false);show(true)});
    return ()=>{open.remove();close.remove()};
  },[]);
  useEffect(()=>show(true),[route]);
  const visible=shown&&!keyboard;
  useEffect(()=>{
    const animation=Animated.timing(progress,{toValue:visible?1:0,duration:reduced||keyboard?0:155,useNativeDriver:false});
    animation.start();
    return ()=>animation.stop();
  },[visible,keyboard,reduced,progress]);
  return <DockContext.Provider value={dock?show:undefined}>
    <View collapsable={false} ref={viewport} onLayout={measure} style={{flex:1,paddingBottom:keyboard?inset:0}}>
      {children}
    </View>
    {!!dock&&<Animated.View importantForAccessibility={visible?'auto':'no-hide-descendants'} pointerEvents={visible?'auto':'none'}
      style={{overflow:'hidden',height:Animated.multiply(progress,56),opacity:progress}}>{dock}</Animated.View>}
  </DockContext.Provider>;
}

// Only track gestures. List resizing and programmatic scrolling must not toggle the dock.
function useDockScroll():ScrollViewProps {
  const show=useContext(DockContext);
  const anchor=useRef<number|null>(null);
  useEffect(()=>{show?.(true)},[show]);
  if(!show)return {};
  return {scrollEventThrottle:32,
    onScrollBeginDrag:e=>{anchor.current=e.nativeEvent.contentOffset.y},
    onScrollEndDrag:e=>{
      const {contentOffset:{y},contentSize,layoutMeasurement}=e.nativeEvent;
      if(anchor.current!==null && y<anchor.current-3)show(true);
      if(y+layoutMeasurement.height>=contentSize.height-12)show(true);
      anchor.current=null;
    },
    onScroll:e=>{
      const {contentOffset:{y},contentSize,layoutMeasurement}=e.nativeEvent;
      if(y<=4||contentSize.height<=layoutMeasurement.height+y+12){show(true);anchor.current=anchor.current!==null&&y<=4?0:null;return}
      if(anchor.current===null)return;
      const dy=y-anchor.current;
      if(dy>20||dy< -6){show(dy<0);anchor.current=y}
    }};
}
export function Timeline<T>(props:FlatListProps<T>){
  return <FlatList {...useDockScroll()} {...props}/>;
}
export function Vertical(props:ScrollViewProps){
  return <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" {...useDockScroll()} {...props}/>;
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
