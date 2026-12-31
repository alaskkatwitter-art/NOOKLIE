import {bevel} from './native-themes';
import React from 'react';
import {Pressable, Text, View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {type Colors,styles} from './NativeUI';

type Base={colors:Colors};
export function panel(c:Colors) {
  return {backgroundColor:c.surface,borderColor:c.border,borderWidth:1,borderRadius:18,padding:16,gap:12,...(c.retro?bevel():{})};
}
export function Heading({colors:c,children}:React.PropsWithChildren<Base>) {
  return <Text accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:20,lineHeight:26,color:c.fg,flexShrink:1}}>{children}</Text>;
}
export function Intro({colors:c,kicker,title,info,icon,children}:React.PropsWithChildren<Base & {
  kicker?:string;title:string;info?:string;icon?:React.ComponentProps<typeof Ionicons>['name']
}>) {
  return <View style={{gap:8}}>
    {kicker && <Text style={{color:c.accent,fontSize:11,letterSpacing:2,fontWeight:'800'}}>{kicker.toUpperCase()}</Text>}
    <View style={styles.row}>
      {icon && <Ionicons name={icon} size={27} color={c.accent}/>}
      <Text accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:28,lineHeight:34,color:c.fg,flexShrink:1}}>{title}</Text>
    </View>
    {info && <Text style={{fontFamily:'nkdmsans',color:c.muted,fontSize:14,lineHeight:21}}>{info}</Text>}
    {children}
  </View>
}
export function Banner({colors:c,children}:React.PropsWithChildren<Base>) {
  if(c.retro) return <View style={panel(c)}>{children}</View>;
  return <LinearGradient start={{x:0,y:0}} end={{x:1,y:1}} colors={c.dark?['#281523','#191219']:[c.surface,c.bg]} style={[panel(c),{padding:21,borderRadius:24}]}>{children}</LinearGradient>
}
export function Choices({colors:c,items,value,change}:Base & {items:readonly string[];value:string;change:(item:string)=>void}) {
  return <View accessibilityRole="tablist" style={styles.wrap}>
    {items.map(item=><Pressable key={item} accessibilityRole="tab" accessibilityState={{selected:value===item}}
      onPress={()=>change(item)} style={({pressed})=>({backgroundColor:value===item?c.accent:c.surface,
        borderColor:value===item?c.accent:c.border,borderWidth:1,borderRadius:24,minHeight:44,maxWidth:'100%',paddingHorizontal:13,paddingVertical:9,justifyContent:'center',opacity:pressed?.7:1})}>
      <Text style={{color:value===item?c.onAccent:c.muted,fontSize:13,fontWeight:'700'}}>{item}</Text>
    </Pressable>)}
  </View>
}
export function Metrics({colors:c,values}:Base & {values:Record<string,number|null|undefined>}) {
  return <View style={styles.wrap}>{Object.entries(values).map(([name,value])=>value==null?null:
    <View key={name} style={[panel(c),{width:'48%',flexGrow:1,gap:4}]}>
      <Text style={{color:c.muted,fontSize:13}}>{name}</Text>
      <Text style={{color:c.accent,fontFamily:'nkoutfit',fontSize:25}}>{value.toLocaleString('pt-BR')}</Text>
    </View>)}</View>
}
