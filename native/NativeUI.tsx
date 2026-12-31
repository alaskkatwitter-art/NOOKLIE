import {bevel,paper} from './native-themes';
import { Vertical } from './NativeChrome';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {Image} from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { Icon } from './NooklieShell';
import type { PilotColors } from './NativeReader';
import { api, contentUri, imageUri } from './pilot-api';

export type Colors = PilotColors & { onAccent: string; dark: boolean };
export type Navigate = (path: string) => void;
export type Account = { id?: string; username?: string; display_name?: string | null; avatar_url?: string | null; verified?: boolean; is_official?: boolean; display_verified?: boolean | null; is_verified?: boolean | null; staff_group?: string | null };
export const nameOf = (account?: Account | null) => account?.display_name || account?.username || 'Pessoa do Nooklie';
export const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Tente novamente.';
export function dateOf(value?: string | null) {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR', {day:'numeric',month:'short'});
}
export function attach(form: FormData, key: string, file: {uri: string; fileName?: string | null; mimeType?: string | null; type?: string | null}) {
  const type = file.mimeType || (file.type === 'video' ? 'video/mp4' : 'image/jpeg');
  form.append(key, {uri:file.uri,name:file.fileName || 'arquivo.' + type.split('/')[1].replace('jpeg','jpg'),type} as unknown as Blob);
}

export function useResource<T>(endpoint: string | null, pollMs = 0, guest = false) {
  const [value,setValue] = useState<T>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(Boolean(endpoint));
  const request = useRef(0);
  const loading = useRef(false);
  const refresh = useCallback(async (quiet = false) => {
    if (!endpoint || (quiet && loading.current)) return;
    const id = ++request.current;
    loading.current = true;
    if (!quiet) { setBusy(true); setError(''); }
    try {
      const data = await api<T>(endpoint,{guest});
      if (request.current === id) { setValue(data); setError(''); }
      return data;
    } catch (failure) {
      if (request.current === id && !quiet) setError(messageOf(failure));
    } finally {
      if (request.current === id) { setBusy(false); loading.current = false; }
    }
  }, [endpoint,guest]);
  useEffect(() => {
    setValue(undefined); setError(''); setBusy(Boolean(endpoint));
    void refresh();
    const timer = pollMs ? setInterval(() => void refresh(true), pollMs) : undefined;
    return () => { request.current++; loading.current = false; clearInterval(timer); };
  }, [refresh,pollMs,endpoint]);
  return { value, setValue, error, busy, refresh };
}

export function Label({ colors, children, muted, title }: React.PropsWithChildren<{ colors:Colors; muted?:boolean; title?:boolean }>) {
  return <Text accessibilityRole={title ? 'header' : undefined}
    style={{color:muted ? colors.muted : colors.fg,fontFamily:title?'nkoutfit':'nkdmsans',fontSize:title ? 23 : 15,flexShrink:1,lineHeight:title ? 30 : 22}}>{children}</Text>;
}

export function Action({ colors, label, icon, onPress, primary, disabled, style }: {
  colors: Colors; label: string; icon?: Icon; onPress: () => void; primary?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,{borderColor:colors.border,backgroundColor:primary ? colors.accent : pressed ? colors.surface : 'transparent',alignSelf:primary?undefined:'flex-start',paddingHorizontal:primary?18:5,opacity:disabled ? .45 : pressed ? .7 : 1},style,colors.retro && {...bevel(pressed),backgroundColor:primary?colors.accent:colors.surface}]}>
    {icon && <Ionicons name={icon} size={18} color={primary ? colors.onAccent : colors.accent} />}
    <Text style={{flexShrink:1,fontWeight:'700',color:primary ? colors.onAccent : colors.accent}}>{label}</Text>
  </Pressable>;
}

export function Glyph({ colors, label, icon, onPress, selected, disabled }: {
  colors:Colors; label:string; icon:Icon; onPress:()=>void; selected?:boolean; disabled?:boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:pressed ? colors.border : 'transparent',opacity:disabled ? .35 : 1}]}>
    <Ionicons name={icon} color={selected ? colors.accent : colors.muted} size={21}/>
  </Pressable>;
}

export function Field({ colors, style, ...props }: TextInputProps & { colors:Colors }) {
  return <TextInput {...props} placeholderTextColor={colors.muted} selectionColor={colors.accent}
    style={[styles.input,{backgroundColor:colors.surface,color:colors.fg,borderColor:colors.border},props.multiline && {minHeight:110,textAlignVertical:'top'},colors.retro && paper,style]}/>;
}

export function Tabs({ colors, items, value, change }: { colors:Colors; items:readonly string[]; value:string; change:(value:string)=>void }) {
  return <RailTabs colors={colors} items={items} value={value} change={change}/>;
}

export function Status({ colors, busy, error, retry, empty }: {colors:Colors;busy?:boolean;error?:string;retry?:()=>void;empty?:string}) {
  if (busy) return <ActivityIndicator accessibilityLabel="Carregando" color={colors.accent} style={{padding:16}}/>;
  if (error) return <View style={{gap:8,padding:10,alignItems:'flex-start'}}>
    <Text accessibilityRole="alert" style={{color:colors.error}}>{error}</Text>
    {retry && <Action colors={colors} label="Tentar novamente" onPress={retry}/>}
  </View>;
  return empty ? <Label colors={colors} muted>{empty}</Label> : null;
}

export function Page({ colors, children }: React.PropsWithChildren<{colors:Colors}>) {
  return <Vertical keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page} style={{flex:1,backgroundColor:colors.bg}}>{children}</Vertical>;
}

export function Avatar({ person, colors, size = 42, source }: {person?:Account|null;colors:Colors;size?:number;source?:string}) {
  const uri = contentUri(source || person?.avatar_url);
  const [failed,setFailed] = useState<string>();
  return <View style={{width:size,height:size,borderRadius:size/2,backgroundColor:colors.border,overflow:'hidden',alignItems:'center',justifyContent:'center'}}>
    {uri && uri!==failed ? <Image autoplay={false} cachePolicy="disk" recyclingKey={uri} source={{uri}} onError={()=>setFailed(uri)} style={{width:size,height:size}}/> :
      <Text style={{color:colors.accent,fontWeight:'800',fontSize:size*.35}}>{(person?.display_name || person?.username || 'N').charAt(0).toUpperCase()}</Text>}
  </View>;
}

export function NativeVideo({ source, fit = 'contain', autoPlay=false }: { autoPlay?:boolean;source:string; fit?:'contain'|'cover' }) {
  const player = useVideoPlayer(source,p=>{if(autoPlay)p.play()});
  return <VideoView player={player} nativeControls contentFit={fit} style={{width:'100%',height:210}}/>;
}

export function NativeAudio({ source }: { source:string }) {
  const player = useVideoPlayer(source);
  return <VideoView player={player} nativeControls style={{width:'100%',height:66}}/>;
}

export function localUrl(path: string) { return imageUri(path) || 'https://nooklie.app'; }

export const styles = StyleSheet.create({
  page:{padding:16,paddingBottom:24,gap:14,flexGrow:1},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  wrap:{flexDirection:'row',flexWrap:'wrap',gap:8},
  card:{borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:12,gap:8},
  action:{flexDirection:'row',alignItems:'center',justifyContent:'center',minHeight:44,gap:7,borderRadius:24,maxWidth:"100%"},
  input:{minHeight:46,borderWidth:1,borderRadius:13,paddingHorizontal:12,paddingVertical:9,fontSize:15},
  fab:{position:'absolute',bottom:16,right:16,width:56,height:56,borderRadius:28,alignItems:'center',justifyContent:'center',elevation:8},
});

export function RailTabs({ colors, items, value, change }: {
  colors:Colors; items:readonly string[]; value:string; change:(value:string)=>void;
}) {
  const rail=useRef<ScrollView>(null);
  const positions=useRef(new Map<string,number>());
  const width=useRef(0);
  const center=()=>rail.current?.scrollTo({x:Math.max(0,(positions.current.get(value)??0)-width.current/2),animated:false});
  useEffect(center,[value]);
  return <ScrollView ref={rail} accessibilityRole="tablist" horizontal showsHorizontalScrollIndicator={false}
    onLayout={e=>{width.current=e.nativeEvent.layout.width;center()}}
    style={{flexGrow:0,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}
    contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingHorizontal:4,gap:4,alignItems:'center'}}>
    {items.map(item=>{
      const active=item===value;
      return <Pressable key={item} onLayout={({nativeEvent:{layout}})=>{positions.current.set(item,layout.x+layout.width/2);if(active)center()}} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>change(item)}
        style={{...(colors.retro?{...bevel(active),backgroundColor:active?'#eee':colors.surface}:{}),minHeight:46,paddingHorizontal:11,justifyContent:'center',alignItems:'center',gap:4,paddingTop:5}}>
        <Text style={{color:active ? colors.accent : colors.muted,fontSize:14,fontWeight:active ? '800' : '600'}}>{item}</Text>
        <View style={{width:active ? 16 : 0,height:3,borderRadius:3,backgroundColor:colors.accent}}/>
      </Pressable>;
    })}
  </ScrollView>;
}
