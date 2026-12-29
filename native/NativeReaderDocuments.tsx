import React, {useEffect,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {ArticleText} from './NativeJournal';
import {Heading,panel} from './NativePanels';
import {Status,type Colors} from './NativeUI';
import {imageUri} from './pilot-api';
import {parsePublishedReaderPage,type PublishedPage,type ReaderPage} from './published-reader-content';

const snapshots=new Map<ReaderPage,PublishedPage>();
export function usePublishedReaderPage(page?:ReaderPage) {
  const [attempt,retry]=useState(0);
  const [state,setState]=useState<{page?:ReaderPage;data?:PublishedPage;failed?:boolean;busy?:boolean}>({});
  useEffect(()=>{
    if (!page) return;
    const controller=new AbortController();
    const data=snapshots.get(page);
    let live=true;
    const timeout=setTimeout(()=>controller.abort(),10000);
    setState({page,data,busy:true});
    async function load() {
      try {
        const response=await fetch(imageUri('/'+page)!, {
          credentials:'omit',headers:{Accept:'text/html'},signal:controller.signal,
        });
        if (!response.ok) throw Error('Documento indisponível.');
        const result=parsePublishedReaderPage(await response.text(),page!);
        if (!live) return;
        snapshots.set(page!,result);
        setState({page,data:result});
      } catch {
        if (live) setState({page,data,failed:true});
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    return ()=>{live=false;clearTimeout(timeout);controller.abort()};
  },[page,attempt]);
  return {...(state.page===page ? state : {busy:Boolean(page)}),retry:()=>retry(value=>value+1)};
}

export function PublishedGuides({colors,query}:{colors:Colors;query:string}) {
  const result=usePublishedReaderPage('ajuda');
  const [expanded,expand]=useState<string>();
  const search=normalizeReaderText(query);
  const guides=result.data?.guides.filter(guide=>normalizeReaderText(guide.title+' '+guide.body).includes(search));
  return <View style={{gap:10}}>
    <Heading colors={colors}>Guias da equipe</Heading>
    <Status colors={colors} busy={result.busy && !result.data} retry={result.retry}
      error={result.failed ? 'Não foi possível atualizar os guias publicados.' : undefined}
      empty={guides?.length===0 ? search ? 'Nenhum guia encontrado.' : 'Os guias publicados pela equipe aparecerão aqui.' : undefined}/>
    {guides?.map((guide,index)=>{
      const id=index+':'+guide.title;
      return <View key={id} style={panel(colors)}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===id}} onPress={()=>expand(expanded===id ? undefined : id)}
          style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}>
          <Ionicons name="book-outline" size={20} color={colors.accent}/>
          <Text style={{flex:1,color:colors.fg,fontWeight:'700'}}>{guide.title}</Text>
          <Ionicons name={expanded===id ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted}/>
        </Pressable>
        {expanded===id && <ArticleText colors={colors} body={guide.body}/>}
      </View>;
    })}
  </View>;
}

export function normalizeReaderText(value:string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
}
