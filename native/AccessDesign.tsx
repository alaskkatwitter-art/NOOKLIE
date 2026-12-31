import React,{useState} from 'react';
import {Pressable,Text,View,ScrollView,TextInput,StyleSheet,useWindowDimensions,type TextInputProps} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type {Colors} from './NativeUI';

export const rose:Colors={dark:true,bg:'#10070c',fg:'#fffafb',accent:'#ff8ec7',onAccent:'#1a0911',muted:'#d4bec9',surface:'#2a1621',border:'#63354b',error:'#ffadba'};
export const look=StyleSheet.create({
  title:{fontFamily:'serif',fontWeight:'bold',fontSize:31,lineHeight:37,color:rose.fg},
  text:{color:rose.fg,fontSize:16,lineHeight:23},
  small:{fontSize:14,color:rose.muted,lineHeight:20},
  link:{fontWeight:'700',textDecorationLine:'underline',color:rose.accent},
  row:{flexDirection:'row',alignItems:'center',gap:10},
  card:{backgroundColor:'#1d0e16',borderRadius:19,borderWidth:1,borderColor:'#331824',padding:17,gap:14},
  page:{padding:20,paddingBottom:48,gap:17,width:'100%',maxWidth:590,alignSelf:'center',flexGrow:1},
});
export function Button({label,press,primary=false,disabled,round,grow}:{label:string;press:()=>void;primary?:boolean;disabled?:boolean;round?:boolean;grow?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={press}
    style={({pressed})=>({flex:grow?1:undefined,opacity:disabled?.55:pressed?.72:1,justifyContent:'center',alignItems:'center',minHeight:round?54:48,paddingVertical:9,paddingHorizontal:12,borderRadius:round?30:10,borderWidth:1,borderColor:primary?rose.accent:rose.border,backgroundColor:primary?rose.accent:rose.surface})}>
    <Text style={{textAlign:'center',color:primary?rose.onAccent:rose.fg,fontWeight:'bold',fontSize:round?16:14}}>{label}</Text>
  </Pressable>
}
export function Back({press,disabled}:{press:()=>void;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityLabel="Voltar" disabled={disabled} onPress={press} style={{width:44,height:44,backgroundColor:'#1d0e16',borderWidth:1,borderColor:rose.border,borderRadius:24,justifyContent:'center',alignItems:'center'}}><Ionicons name="chevron-back" size={18} color={rose.fg}/></Pressable>
}
export function Entry({label,...props}:TextInputProps&{label:string}){
  const [visible,show]=useState(false);
  return <View style={[look.row,{borderWidth:1,borderRadius:17,backgroundColor:rose.surface,borderColor:rose.border,paddingHorizontal:16,paddingVertical:7}]}>
    <View style={{flex:1}}>
      <Text style={{fontSize:12,fontWeight:'700',color:rose.accent}}>{label}</Text>
      <TextInput {...props} autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} secureTextEntry={props.secureTextEntry&&!visible} placeholderTextColor="#bd9ead" selectionColor={rose.accent} style={{padding:0,minHeight:29,color:rose.fg,fontSize:16}}/>
    </View>
    {props.secureTextEntry&&<Pressable accessibilityRole="button" accessibilityLabel={(visible?'Ocultar ':'Mostrar ')+label} hitSlop={8} onPress={()=>show(!visible)}><Ionicons name={visible?'eye-off-outline':'eye-outline'} color={rose.muted} size={21}/></Pressable>}
  </View>
}
export function AuthFrame({signup,back,change,busy,children}:React.PropsWithChildren<{signup?:boolean;back:()=>void;change:()=>void;busy:boolean}>){
  const {height}=useWindowDimensions();
  return <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{flexGrow:1,backgroundColor:rose.bg}}>
    <View style={{flexGrow:1,width:'100%',maxWidth:560,alignSelf:'center'}}>
      <View style={{height:Math.max(162,Math.min(302,height*(signup?.24:.335))),padding:16,overflow:'hidden'}}>
        <View pointerEvents="none" style={{position:'absolute',bottom:-32,left:0,right:0,height:178,flexDirection:'row',justifyContent:'center',gap:'4%'}}>
          {[-14,0,14].map(a=><View key={a} style={{width:'26%',backgroundColor:a?'#8d4566':rose.accent,borderRadius:17,top:a?29:0,transform:[{rotate:(a+'deg') as `${number}deg`}]}}/>)}
        </View>
        <Back press={back} disabled={busy}/>
      </View>
      <View style={{backgroundColor:'#190c13',borderTopLeftRadius:36,borderTopRightRadius:36,borderTopWidth:1,borderColor:rose.border,padding:23,paddingBottom:48,gap:13,flexGrow:1}}>
        <View style={[look.row,{backgroundColor:rose.surface,padding:4,borderRadius:30,gap:0}]}>
          {['Entrar','Criar conta'].map((label,i)=>{
            const selected=!!i===!!signup;
            return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected}} disabled={busy||selected} onPress={change} style={{flex:1,alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:24,backgroundColor:selected?rose.accent:'transparent'}}>
              <Text style={{color:selected?rose.onAccent:rose.fg,fontWeight:'700'}}>{label}</Text>
            </Pressable>
          })}
        </View>
        <Text accessibilityRole="header" style={[look.title,{fontSize:29}]}>{signup?'Comece sua história':'Que bom te ver de novo'}</Text>
        {children}
      </View>
    </View>
  </ScrollView>
}
