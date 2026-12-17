import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PilotColors } from './NativeReader';
import { pilotRequest } from './pilot-api';
import { saveDeviceImage } from './nooklie-device';

export type PostImage = { url:string; id:string | null; number:number };
const reasons = [
  { key:'inappropriate',label:'Conteúdo impróprio' },
  { key:'harassment',label:'Assédio ou ofensa' },
  { key:'copyright',label:'Direitos autorais' },
  { key:'safety',label:'Segurança' },
  { key:'spam',label:'Spam' },
  { key:'other',label:'Outro motivo' },
];

export function PostImageViewer({ image, colors, close }: { image:PostImage | null; colors:PilotColors; close:()=>void }) {
  const [menu,setMenu] = useState(false);
  const [report,setReport] = useState(false);
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [failed,setFailed] = useState(false);
  useEffect(()=>{setMenu(false);setReport(false);setBusy(false);setFeedback('');setFailed(false);},[image]);
  if (!image) return null;
  const current = image;

  async function save() {
    if (busy) return;
    setMenu(false); setBusy(true); setFeedback('');
    try {
      const saved = await saveDeviceImage(current.url);
      setFeedback(saved ? 'Imagem salva em Imagens/nooklie.' : 'Download iniciado na pasta Imagens/nooklie.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível salvar a imagem.');
    } finally {setBusy(false);}
  }

  async function send(reason: string) {
    if (busy || !current.id) return;
    setReport(false); setBusy(true); setFeedback('');
    try {
      const response = await pilotRequest('/api/reports',{method:'POST',body:JSON.stringify({
        content_type:'post',content_id:current.id,reason,
        details:'Denúncia da imagem '+current.number+' desta publicação pelo aplicativo.',
      })});
      const result = await response.json().catch(()=>null);
      if (!response.ok) throw new Error(result?.error || 'Não foi possível enviar a denúncia.');
      setFeedback('A equipe de moderação recebeu sua denúncia.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível enviar a denúncia.');
    } finally {setBusy(false);}
  }

  function dismiss() {
    if (busy) return;
    if (menu || report) { setMenu(false); setReport(false); }
    else close();
  }

  return <Modal visible animationType="fade" onRequestClose={dismiss}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <View style={[styles.bar,{borderColor:colors.border}]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar imagem" style={styles.icon} disabled={busy} onPress={close}>
          <Ionicons name="close" size={25} color={colors.fg} />
        </Pressable>
        <Text accessibilityRole="header" style={{flex:1,color:colors.fg,fontSize:17,fontWeight:'800'}}>Imagem da publicação</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Opções da imagem" accessibilityState={{expanded:menu}}
          style={styles.icon} disabled={busy} onPress={()=>{setReport(false);setMenu(value=>!value);}}>
          <Ionicons name="ellipsis-vertical" size={23} color={colors.fg} />
        </Pressable>
      </View>
      <View style={styles.stage}>
        {failed ? <Text style={{color:colors.muted}}>Não foi possível abrir a imagem.</Text>
          : <Image accessibilityLabel="Imagem da publicação" source={{uri:current.url}} style={StyleSheet.absoluteFill}
              resizeMode="contain" onError={()=>setFailed(true)} />}
      </View>
      {busy && <ActivityIndicator color={colors.accent} style={{padding:12}} />}
      {!!feedback && <Text accessibilityLiveRegion="polite" style={{color:colors.fg,padding:14}}>{feedback}</Text>}
      {(menu || report) && <View style={[styles.menu,{backgroundColor:colors.surface,borderColor:colors.border}]}>
        {report ? <>
          <Text accessibilityRole="header" style={{color:colors.fg,padding:12,fontWeight:'800'}}>Motivo da denúncia</Text>
          {reasons.map(reason=><Pressable key={reason.key} accessibilityRole="button" style={styles.row} onPress={()=>void send(reason.key)}>
            <Text style={{color:colors.fg}}>{reason.label}</Text>
          </Pressable>)}
        </> : <>
          <Pressable accessibilityRole="button" accessibilityState={{disabled:!current.id}} disabled={!current.id}
            style={styles.row} onPress={()=>{setMenu(false);setReport(true);}}>
            <Ionicons name="flag-outline" size={19} color={current.id ? colors.accent : colors.muted} />
            <Text style={{color:current.id ? colors.fg : colors.muted}}>Denunciar imagem</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.row} onPress={()=>void save()}>
            <Ionicons name="download-outline" size={19} color={colors.accent} />
            <Text style={{color:colors.fg}}>Salvar imagem</Text>
          </Pressable>
        </>}
      </View>}
    </SafeAreaView>
  </Modal>;
}
const styles=StyleSheet.create({
  bar:{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:StyleSheet.hairlineWidth,padding:5},
  icon:{width:46,height:46,alignItems:'center',justifyContent:'center'},
  stage:{flex:1,justifyContent:'center',alignItems:'center'},
  menu:{position:'absolute',top:64,right:12,borderWidth:1,borderRadius:15,minWidth:188,padding:4,elevation:9},
  row:{minHeight:46,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:12},
});
