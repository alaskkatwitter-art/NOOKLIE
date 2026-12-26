import React,{useRef,useState} from 'react';
import {Linking,ScrollView,Text,View} from 'react-native';
import {Action,Field,type Colors} from './NativeUI';
import {Alert} from './NativeChrome';
import {commands,formatArticle,type Command} from './journal-format';

export function ArticleText({body,colors:c}:{body:string;colors:Colors}){
  let number=0;
  return <View style={{gap:10}}>{body.replace(/\r\n?/g,'\n').split('\n').map((line,i)=>{
    if(!/^\d+\. /.test(line)) number=0;
    if(!line.trim()) return null;
    if(line==='---') return <View key={i} style={{height:1,backgroundColor:c.border,marginVertical:6}}/>;
    const title=line.startsWith('## ')?24:line.startsWith('### ')?20:0;
    const quote=line.startsWith('> ');
    const value=line.replace(/^(#{2,3} |> )/,'').replace(/^- /,'• ').replace(/^\d+\. /,()=>++number+'. ');
    return <Text key={i} selectable style={[{color:c.fg,fontSize:16,lineHeight:25},
      title>0 && {fontSize:title,lineHeight:title+7,fontWeight:'700'},
      quote && {borderLeftWidth:3,borderColor:c.accent,paddingLeft:12,fontStyle:'italic'}]}>
      {value.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((part,k)=>{
        if(k%2===0) return part;
        const link=part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if(link) return <Text key={k} accessibilityRole="link" style={{color:c.accent,textDecorationLine:'underline'}}
          onPress={()=>void Linking.openURL(link[2]).catch(()=>Alert.alert('Não foi possível abrir o link.'))}>{link[1]}</Text>;
        return part.startsWith('**')?<Text key={k} style={{fontWeight:'bold'}}>{part.slice(2,-2)}</Text>:
          <Text key={k} style={{fontStyle:'italic'}}>{part.slice(1,-1)}</Text>;
      })}
    </Text>;
  })}</View>;
}

export function ArticleEditor({body,change,colors,editable}:{body:string;change:(s:string)=>void;colors:Colors;editable:boolean}){
  const range=useRef({start:0,end:0});
  const [selection,select]=useState<typeof range.current>();
  const [preview,setPreview]=useState(false);
  function apply(command:Command){
    const next=formatArticle(body,range.current.start,range.current.end,command);
    if(next.value.length>50000) return Alert.alert('A matéria ultrapassa 50.000 caracteres.');
    change(next.value);
    range.current=next.selection;
    select(next.selection);
  }
  if(!editable) return <ArticleText body={body} colors={colors}/>;
  return <>
    <Action colors={colors} label={preview?'Voltar a editar':'Prévia da matéria'} onPress={()=>setPreview(!preview)}/>
    {preview?<ArticleText colors={colors} body={body}/>:<>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6}}>
        {commands.map(cmd=><Action key={cmd} colors={colors} label={cmd} onPress={()=>apply(cmd)}/>)}
      </ScrollView>
      <Field colors={colors} placeholder="Texto da matéria" accessibilityLabel="Texto da matéria"
        selection={selection} onSelectionChange={e=>{range.current=e.nativeEvent.selection;select(undefined)}}
        value={body} onChangeText={change} maxLength={50000} multiline style={{minHeight:220}}/>
    </>}
  </>;
}
