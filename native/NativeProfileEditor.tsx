import {Choices,panel,Heading} from './NativePanels';
import { Alert } from './NativeChrome';
import {ThemePicker} from './NativeBusiness'
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { cacheDirectory, deleteAsync, downloadAsync } from 'expo-file-system/legacy';
import { LinearGradient } from 'expo-linear-gradient';
import { defaultImageFraming, type ImageFraming, type ProfileAnimation, type ProfileImageKind } from '../lib/profile/animation';
import { type ProfileAvatarPosition, type ProfileHeaderLayout } from '../lib/profile/appearance';
import { maxProfileThemes, parseProfileTheme, profileThemePresets, themeColors, themeFonts, themeNameKey, type ProfileTheme, type ProfileThemeCollection } from '../lib/profile/themes';
import { Action, Avatar, Field, Glyph, Label, Page, RailTabs, Status, attach, messageOf, nameOf, styles, useResource, type Account, type Colors, type Navigate } from './NativeUI';
import { contentUri, send } from './pilot-api';

export type EditableProfile = Account & {
  bio?:string;pronouns?:string;cover_url?:string;avatar_animation?:ProfileAnimation|null;cover_animation?:ProfileAnimation|null;
  avatar_position?:ProfileAvatarPosition;header_layout?:ProfileHeaderLayout;spotify_link?:{url:string;title:string;artists?:string}|null;
};

type Photo = {uri:string;gif:boolean;kind:ProfileImageKind;remote?:boolean};
type PhotoResponse = Partial<Record<'avatar_url'|'cover_url',string>> &
  Partial<Record<'avatar_animation'|'cover_animation',ProfileAnimation|null>>;

export function ProfileMedia({uri,framing}:{uri:string;framing?:ImageFraming|null}) {
  const {zoom,x,y}=framing ?? defaultImageFraming;
  const shift=(value:number)=>((1-zoom)*value)+'%' as `${number}%`;
  return <Image source={uri} contentFit="cover" contentPosition={{left:x+'%',top:y+'%'}}
    style={{position:'absolute',width:`${zoom*100}%`,height:`${zoom*100}%`,left:shift(x),top:shift(y)}}/>;
}

export function NativeProfileEditor({colors,person,close,navigate}:{colors:Colors;person:EditableProfile;close:()=>void;navigate:Navigate}) {
  const [profile,setProfile]=useState(person);
  const [tab,setTab]=useState('Fotos e capa');
  const [name,setName]=useState(person.display_name || '');
  const [bio,setBio]=useState(person.bio || '');
  const [pronouns,setPronouns]=useState(person.pronouns || '');
  const [layout,setLayout]=useState(person.header_layout || 'classic');
  const [position,setPosition]=useState(person.avatar_position || 'left');
  const [music,setMusic]=useState(person.spotify_link?.url || '');
  const [track,setTrack]=useState(person.spotify_link?.title || '');
  const [artists,setArtists]=useState(person.spotify_link?.artists || '');
  const [musicDirty,setMusicDirty]=useState(false);
  const [photo,setPhoto]=useState<Photo>();
  const [framing,setFraming]=useState(defaultImageFraming);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  async function run(task:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try { await task(); }
    catch (failure) { setError(messageOf(failure)); }
    finally { lock.current=false;setBusy(false); }
  }
  function existing(kind:ProfileImageKind) {
    const animation=profile[kind+'_animation' as 'avatar_animation'|'cover_animation'];
    const uri=contentUri(animation?.url) ?? contentUri(profile[kind+'_url' as 'avatar_url'|'cover_url']);
    if (uri) { setPhoto({uri,gif:!!animation,kind,remote:true});setFraming(animation ?? defaultImageFraming); }
  }
  async function pick(kind:ProfileImageKind) {
    await run(async()=>{
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,quality:1});
      if (result.canceled) return;
      const asset=result.assets[0];
      setFraming(defaultImageFraming);
      setPhoto({kind,uri:asset.uri,gif:asset.mimeType==='image/gif' || /\.gif$/i.test(asset.fileName ?? asset.uri)});
    });
  }
  async function upload() {
    if(!photo) return;
    await run(async()=>{
      const {kind,gif}=photo;
      const ratio=kind==='avatar' ? 1 : 3;
      let source=photo.uri;
      let localCopy:string|undefined;
      let preview:string|undefined;
      try {
        if(photo.remote) {
          if(!cacheDirectory) throw Error('Não foi possível preparar a imagem.');
          localCopy=cacheDirectory+'profile-photo-'+Date.now()+(gif ? '.gif' : '.jpg');
          const response=await downloadAsync(source,localCopy);
          if(response.status!==200) throw Error('Não foi possível baixar a imagem atual.');
          source=response.uri;
        }
        const original=await ImageManipulator.manipulate(source).renderAsync();
        const width=Math.max(1,Math.floor(Math.min(original.width,original.height*ratio)/framing.zoom));
        const height=Math.max(1,Math.floor(width/ratio));
        const crop=ImageManipulator.manipulate(original).crop({
          width,height,originX:Math.floor((original.width-width)*framing.x/100),
          originY:Math.floor((original.height-height)*framing.y/100),
        }).resize({width:Math.min(width,kind==='avatar' ? 320 : 900)});
        const thumbnail=await (await crop.renderAsync()).saveAsync({format:SaveFormat.JPEG,compress:.78});
        preview=thumbnail.uri;
        const form=new FormData();
        attach(form,'file',{uri:preview,fileName:kind+'.jpg',mimeType:'image/jpeg'});
        if(gif) {
          attach(form,'animation',{uri:source,fileName:kind+'.gif',mimeType:'image/gif'});
          form.append('framing',JSON.stringify({zoom:framing.zoom,x:framing.x,y:framing.y}));
        }
        const saved=await send<PhotoResponse>('/api/profile/'+kind,form);
        setProfile(current=>({...current,...saved}));setPhoto(undefined);setNotice('Imagem do perfil atualizada.');
      } finally {
        if(localCopy) void deleteAsync(localCopy,{idempotent:true}).catch(()=>{});
        if(preview) void deleteAsync(preview,{idempotent:true}).catch(()=>{});
      }
    });
  }
  const avatar=contentUri(profile.avatar_animation?.url) ?? contentUri(profile.avatar_url);
  const cover=contentUri(profile.cover_animation?.url) ?? contentUri(profile.cover_url);
  return <Page colors={colors}>
    <View style={styles.row}>
      <Glyph colors={colors} label="Voltar ao perfil" icon="arrow-back" disabled={busy} onPress={close}/>
      <Label colors={colors} title>Editar perfil</Label>
    </View>
    <Action colors={colors} label="Ver medidas de imagens" icon="resize-outline" onPress={()=>navigate('/medidas-de-imagens')}/>
    <Choices colors={colors} items={['Fotos e capa','Temas','Dados']} value={tab} change={value=>{if(!busy){setTab(value);setPhoto(undefined);setNotice('');setError('');}}}/>
    {tab==='Fotos e capa' && (photo ? <View style={panel(colors)}>
      <View style={{aspectRatio:photo.kind==='avatar' ? 1 : 3,width:'100%',maxWidth:photo.kind==='avatar' ? 220 : undefined,
        alignSelf:'center',overflow:'hidden',borderRadius:16,backgroundColor:colors.surface}}>
        <ProfileMedia uri={photo.uri} framing={framing}/>
      </View>
      {([['zoom','Zoom',1,3,.25],['x','Posição horizontal',0,100,10],['y','Posição vertical',0,100,10]] as const)
        .map(([key,label,min,max,step])=><View style={styles.row} key={key}>
          <Text style={{flex:1,color:colors.fg}}>{label} · {framing[key]}</Text>
          <Glyph colors={colors} label={'Diminuir '+label} icon="remove" disabled={busy || framing[key]<=min}
            onPress={()=>setFraming({...framing,[key]:Math.max(min,framing[key]-step)})}/>
          <Glyph colors={colors} label={'Aumentar '+label} icon="add" disabled={busy || framing[key]>=max}
            onPress={()=>setFraming({...framing,[key]:Math.min(max,framing[key]+step)})}/>
        </View>)}
      <View style={styles.wrap}><Action colors={colors} label="Salvar imagem" primary disabled={busy} onPress={()=>void upload()}/>
        <Action colors={colors} label="Cancelar" disabled={busy} onPress={()=>setPhoto(undefined)}/></View>
    </View> : <View style={panel(colors)}>
      <Heading colors={colors}>Fotos e enquadramento</Heading>
      <View style={{width:'100%',aspectRatio:3,borderRadius:15,overflow:'hidden',backgroundColor:colors.surface}}>
        {!!cover && <ProfileMedia uri={cover} framing={profile.cover_animation}/>}
      </View>
      <View style={{marginTop:-46,marginLeft:12,alignSelf:'flex-start',borderWidth:4,borderColor:colors.surface,borderRadius:48,backgroundColor:colors.bg,overflow:'hidden'}}>
        {avatar ? <View style={{width:84,height:84}}><ProfileMedia uri={avatar} framing={profile.avatar_animation}/></View>
          : <Avatar person={profile} colors={colors} size={84}/>}
      </View>
      {(['cover','avatar'] as const).map(kind=><View key={kind} style={[styles.wrap,{borderTopWidth:1,borderColor:colors.border,paddingTop:10}]}>
        <Action colors={colors} label={kind==='cover'?'Trocar capa':'Trocar foto'} icon={kind==='cover'?'image-outline':'camera-outline'} disabled={busy} onPress={()=>void pick(kind)}/>
        {!!(kind==='cover'?cover:avatar) && <Action colors={colors} icon="crop-outline" label={kind==='cover'?'Enquadrar capa':'Enquadrar foto'} disabled={busy} onPress={()=>existing(kind)}/>}
      </View>)}
    </View>)}
    {tab==='Dados' && <View style={panel(colors)}>
      <Label colors={colors}>Nome de exibição</Label>
      <Field colors={colors} accessibilityLabel="Nome de exibição" value={name} onChangeText={setName} maxLength={50} editable={!busy}/>
      <Label colors={colors}>Biografia</Label>
      <Field colors={colors} accessibilityLabel="Biografia" value={bio} onChangeText={setBio} maxLength={500} multiline editable={!busy}/>
      <Label colors={colors}>Pronomes</Label>
      <Field colors={colors} accessibilityLabel="Pronomes" value={pronouns} onChangeText={setPronouns} maxLength={40} editable={!busy}/>
      </View>}
    {tab==='Dados' && <View style={panel(colors)}>
      <Heading colors={colors}>Música do perfil</Heading>
      <Field colors={colors} accessibilityLabel="Link da música" placeholder="Link do Spotify ou YouTube" value={music} maxLength={1000}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!busy}
        onChangeText={value=>{setMusic(value);setTrack('');setArtists('');setMusicDirty(true);}}/>
      {!!music.trim() && <>
        <Field colors={colors} placeholder="Nome da música" accessibilityLabel="Nome da música" value={track} maxLength={300} editable={!busy}
          onChangeText={value=>{setTrack(value);setMusicDirty(true);}}/>
        <Field colors={colors} placeholder="Artistas" accessibilityLabel="Artistas" value={artists} maxLength={300} editable={!busy}
          onChangeText={value=>{setArtists(value);setMusicDirty(true);}}/>
      </>}
      <Action colors={colors} label="Salvar dados" primary disabled={busy} onPress={()=>void run(async()=>{
        await send('/api/profile/update',{display_name:name.trim(),bio:bio.trim(),pronouns:pronouns.trim() || null,
          ...(musicDirty && {spotify_url:music.trim(),spotify_title:track.trim(),spotify_artists:artists.trim()})},'PATCH');
        setMusicDirty(false);setNotice('Dados do perfil atualizados.');
      })}/>
    </View>}
    {tab==='Temas' && <>
      <View style={panel(colors)}>
      <ThemePicker colors={colors}/>
      <Action colors={colors} label="Tema do aplicativo" icon="color-palette-outline" onPress={()=>navigate('/configuracoes')}/>
      <Label colors={colors}>Cabeçalho</Label>
      <RailTabs colors={colors} items={['Clássico','Imersivo']} value={layout==='classic' ? 'Clássico' : 'Imersivo'}
        change={value=>setLayout(value==='Clássico' ? 'classic' : 'immersive')}/>
      <Label colors={colors}>Posição do avatar</Label>
      <RailTabs colors={colors} items={['Esquerda','Direita']} value={position==='left' ? 'Esquerda' : 'Direita'}
        change={value=>setPosition(value==='Esquerda' ? 'left' : 'right')}/>
      <Action colors={colors} primary label="Salvar cabeçalho" disabled={busy} onPress={()=>void run(async()=>{
        await send('/api/profile/update',{header_layout:layout,avatar_position:position},'PATCH');
        setNotice('Cabeçalho atualizado.');
      })}/>
      </View>
      <ThemeEditor colors={colors} person={profile}/>
    </>}
    <Status colors={colors} busy={busy} error={error}/>
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
  </Page>;
}

function ThemeEditor({colors,person}:{colors:Colors;person:EditableProfile}) {
  const data=useResource<ProfileThemeCollection>('/api/profile/themes');
  const [editing,setEditing]=useState<ProfileTheme>();
  const [original,setOriginal]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  const collection=data.value;
  const preview=parseProfileTheme(editing) ?? collection?.active;
  function edit(theme:ProfileTheme,existing=false) {
    setOriginal(existing ? themeNameKey(theme.name) : undefined);setEditing({...theme});setError('');setNotice('');
  }
  async function save(drafts:ProfileTheme[],active:ProfileTheme|null,message:string) {
    if(!collection || lock.current) return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try {
      const saved=await send<ProfileThemeCollection>('/api/profile/themes',{revision:collection.revision,drafts,active},'PUT');
      data.setValue(saved);setEditing(undefined);setNotice(message);
    } catch (failure) {setError(messageOf(failure));}
    finally {lock.current=false;setBusy(false);}
  }
  const pending=parseProfileTheme(editing);
  function saveDraft() {
    if(!collection || !pending) return;
    const key=themeNameKey(pending.name);
    if(collection.drafts.some(theme=>themeNameKey(theme.name)===key && key!==original)) {
      setError('Já existe um tema com esse nome.');return;
    }
    const drafts=original ? collection.drafts.map(theme=>themeNameKey(theme.name)===original ? pending : theme)
      : [...collection.drafts,pending];
    void save(drafts,collection.active,'Tema salvo em seus rascunhos.');
  }
  return <View style={panel(colors)}>
    <Label colors={colors} title>Temas do perfil</Label>
    <Status colors={colors} busy={data.busy || busy} error={data.error || error} retry={()=>void data.refresh()}/>
    {!!notice && <Label colors={colors}>{notice}</Label>}
    {preview && <LinearGradient colors={[preview.gradient,preview.background]} style={{padding:18,borderRadius:16,gap:8,borderWidth:1,borderColor:preview.border}}>
      <Text style={{color:preview.text,fontSize:20,fontWeight:'700',fontFamily:preview.font==='georgia' ? 'serif' : undefined}}>{nameOf(person)}</Text>
      <Text style={{color:preview.text}}>Prévia · {preview.name}</Text>
    </LinearGradient>}
    {collection && (editing ? <>
      <Field colors={colors} accessibilityLabel="Nome do tema" placeholder="Nome do tema" value={editing.name} maxLength={48}
        onChangeText={name=>setEditing({...editing,name})}/>
      {Object.entries(themeColors).map(([key,label])=>{
        const field=key as keyof typeof themeColors;
        return <View key={key} style={styles.row}>
          <Text style={{flex:1,color:colors.fg}}>{label}</Text>
          <Field colors={colors} accessibilityLabel={label} value={editing[field]} maxLength={7} autoCapitalize="none"
            onChangeText={value=>setEditing({...editing,[field]:value})}/>
        </View>;
      })}
      <RailTabs colors={colors} items={Object.values(themeFonts)} value={themeFonts[editing.font]}
        change={font=>setEditing({...editing,font:(Object.entries(themeFonts).find(([,label])=>label===font)?.[0] ?? 'dm') as ProfileTheme['font']})}/>
      {!pending && <Label colors={colors} muted>Confira o nome, os códigos #RRGGBB e o contraste do texto.</Label>}
      <View style={styles.wrap}>
        <Action colors={colors} label="Salvar tema" disabled={busy || !pending || (!original && collection.drafts.length>=maxProfileThemes)} onPress={saveDraft}/>
        <Action colors={colors} label="Aplicar ao perfil" primary disabled={busy || !pending}
          onPress={()=>{if(pending) void save(collection.drafts,pending,'Tema aplicado ao perfil.');}}/>
        <Action colors={colors} label="Cancelar" disabled={busy} onPress={()=>setEditing(undefined)}/>
      </View>
    </> : <>
      <Label colors={colors}>Temas prontos</Label>
      <View style={styles.wrap}>{profileThemePresets.map(theme=><Action colors={colors} key={theme.name} label={theme.name}
        disabled={busy} onPress={()=>edit(theme)}/>)}</View>
      <Action colors={colors} label="Personalizar um novo tema" disabled={busy} onPress={()=>edit({...profileThemePresets[0],name:''})}/>
      {!!collection.active && <Action colors={colors} label="Restaurar aparência padrão" disabled={busy}
        onPress={()=>void save(collection.drafts,null,'Aparência padrão restaurada.')}/>}
      {!!collection.drafts.length && <Label colors={colors}>Temas salvos</Label>}
      {collection.drafts.map(theme=><View key={theme.name} style={styles.wrap}>
        <Action colors={colors} label={theme.name} icon="create-outline" disabled={busy} onPress={()=>edit(theme,true)}/>
        <Glyph colors={colors} label={'Excluir tema '+theme.name} icon="trash-outline" disabled={busy} onPress={()=>Alert.alert('Excluir tema salvo?',theme.name,[
          {text:'Cancelar',style:'cancel'},{text:'Excluir',style:'destructive',
            onPress:()=>void save(collection.drafts.filter(item=>item.name!==theme.name),collection.active,'Rascunho removido.')},
        ])}/>
      </View>)}
    </>)}
  </View>;
}
