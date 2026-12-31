import { profileFontFamily } from './native-themes';
import {Choices,panel,Heading} from './NativePanels';
import { Alert } from './NativeChrome';
import React, { useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { cacheDirectory, deleteAsync, downloadAsync } from 'expo-file-system/legacy';
import { LinearGradient } from 'expo-linear-gradient';
import { defaultImageFraming, type ImageFraming, type ProfileAnimation, type ProfileImageKind } from '../lib/profile/animation';
import { type ProfileAvatarPosition, type ProfileHeaderLayout } from '../lib/profile/appearance';
import { profileThemeVariables, maxProfileThemes, parseProfileTheme, profileThemePresets, themeColors, themeFonts, themeNameKey, type ProfileTheme, type ProfileThemeCollection } from '../lib/profile/themes';
import { Action, Avatar, Field, Glyph, Label, Page, Status, attach, messageOf, nameOf, styles, useResource, type Account, type Colors, type Navigate } from './NativeUI';
import { contentUri, send } from './pilot-api';

export type EditableProfile = Account & {
  bio?:string;pronouns?:string;cover_url?:string;avatar_animation?:ProfileAnimation|null;cover_animation?:ProfileAnimation|null;
  avatar_position?:ProfileAvatarPosition;header_layout?:ProfileHeaderLayout;spotify_link?:{url:string;title:string;artists?:string}|null;
};

type Photo = {uri:string;gif:boolean;kind:ProfileImageKind;remote?:boolean};
type PhotoResponse = Partial<Record<'avatar_url'|'cover_url',string>> &
  Partial<Record<'avatar_animation'|'cover_animation',ProfileAnimation|null>>;

export function CoverFade({background,immersive}:{background:string;immersive:boolean}) {
  return <LinearGradient pointerEvents="none" colors={[background+'00',background+'55',background+'db',background]}
    locations={[0,0.38,0.8,1]} style={{position:'absolute',bottom:0,left:0,right:0,height:immersive?'100%':'85%',zIndex:1}}/>;
}

export function ProfileMedia({uri,framing,play=false}:{uri:string;play?:boolean;framing?:ImageFraming|null}) {
  const clamp=(v:number|undefined,min:number,max:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
  const zoom=clamp(framing?.zoom,1,3,1),x=clamp(framing?.x,0,100,50),y=clamp(framing?.y,0,100,50);
  const shift=(value:number)=>((1-zoom)*value)+'%' as `${number}%`;
  return <Image autoplay={play} cachePolicy="disk" allowDownscaling recyclingKey={uri} source={uri} contentFit="cover" contentPosition={{left:x+'%',top:y+'%'}}
    style={{position:'absolute',width:`${zoom*100}%`,height:`${zoom*100}%`,left:shift(x),top:shift(y)}}/>;
}

export function NativeProfileEditor({colors,person,close,navigate,onHeader}:{onHeader:(layout:ProfileHeaderLayout,position:ProfileAvatarPosition)=>void;colors:Colors;person:EditableProfile;close:()=>void;navigate:Navigate}) {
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
  const avatar=contentUri(profile.avatar_url) ?? contentUri(profile.avatar_animation?.url);
  const cover=contentUri(profile.cover_url) ?? contentUri(profile.cover_animation?.url);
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
      <Action colors={colors} primary label="NookStudio · Nooklie.exe" onPress={()=>navigate('/nookstudio')}/>
      <View style={panel(colors)}>

      <Action colors={colors} label="Tema do aplicativo" icon="color-palette-outline" onPress={()=>navigate('/configuracoes?area=aparencia')}/>
      <Heading colors={colors}>Cabeçalho</Heading>
      <View style={{borderRadius:16,overflow:'hidden',backgroundColor:colors.bg}}>
        <View style={{height:layout==='immersive'?166:88,overflow:'hidden',backgroundColor:colors.border}}>
          {!!cover && <ProfileMedia uri={cover} framing={profile.cover_animation}/>}
          <CoverFade background={colors.bg} immersive={layout==='immersive'}/>
        </View>
        <View style={{flexDirection:position==='right'?'row-reverse':'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingBottom:10,marginTop:layout==='immersive'?-64:-14}}>
          <View style={{width:58,height:58,borderRadius:30,overflow:'hidden',borderColor:colors.bg,borderWidth:2}}>
            {avatar?<ProfileMedia uri={avatar} framing={profile.avatar_animation}/>:<Avatar person={profile} colors={colors} size={54}/>}
          </View>
          <Text numberOfLines={1} style={{flexShrink:1,fontFamily:'nkoutfit',fontSize:18,color:colors.fg,paddingTop:15}}>{nameOf(profile)}</Text>
        </View>
      </View>
      <Choices colors={colors} items={['Clássico','Imersivo']} value={layout==='classic' ? 'Clássico' : 'Imersivo'}
        change={value=>setLayout(value==='Clássico' ? 'classic' : 'immersive')}/>
      <Label colors={colors}>Posição do avatar</Label>
      <Choices colors={colors} items={['Esquerda','Direita']} value={position==='left' ? 'Esquerda' : 'Direita'}
        change={value=>setPosition(value==='Esquerda' ? 'left' : 'right')}/>
      <Action colors={colors} primary label="Salvar cabeçalho" disabled={busy} onPress={()=>void run(async()=>{
        await send('/api/profile/update',{header_layout:layout,avatar_position:position},'PATCH');
        onHeader(layout,position);
        setProfile(old=>({...old,header_layout:layout,avatar_position:position}));
        setNotice('Cabeçalho atualizado.');
      })}/>
      {!!notice&&<Label colors={colors}>{notice}</Label>}
      </View>
      <ThemeEditor colors={colors} person={profile}/>
    </>}
    <Status colors={colors} busy={busy} error={error}/>
    {tab!=='Temas' && !!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.accent}}>{notice}</Text>}
  </Page>;
}

function ThemeEditor({colors,person}:{colors:Colors;person:EditableProfile}) {
  const wide=useWindowDimensions().width>=640;
  const [advanced,setAdvanced]=useState(false);
  const [savedOpen,setSavedOpen]=useState(false);
  const [picker,setPicker]=useState<keyof typeof themeColors>();
  const cover=contentUri(person.cover_url);
  const data=useResource<ProfileThemeCollection>('/api/profile/themes');
  const [editing,setEditing]=useState<ProfileTheme>();

  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  const collection=data.value;

  function edit(theme:ProfileTheme) {
    setSavedOpen(false);setEditing({...theme});setError('');setNotice('');
  }
  async function save(drafts:ProfileTheme[],active:ProfileTheme|null,message:string) {
    if(!collection || lock.current) return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try {
      const saved=await send<ProfileThemeCollection>('/api/profile/themes',{revision:collection.revision,drafts,active},'PUT');
      data.setValue(saved);setNotice(message);
    } catch (failure) {setError(messageOf(failure));}
    finally {lock.current=false;setBusy(false);}
  }
  if(!collection)return <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/>;
  const draft=editing??collection.active??profileThemePresets[0];
  const pending=parseProfileTheme(draft);
  const theme=pending??collection.active??profileThemePresets[0];
  const fontFamily=profileFontFamily[draft.font];
  const key=themeNameKey(draft.name);
  const matches=(item:ProfileTheme)=>themeNameKey(item.name)===key;
  const exists=collection.drafts.some(matches);
  function persist(publish:boolean) {
    if(!collection||!pending)return;
    const drafts=exists?collection.drafts.map(t=>matches(t)?pending:t):[...collection.drafts,pending];
    if(drafts.length>maxProfileThemes){setError('Limite de 12 temas. Exclua um rascunho para salvar outro.');return;}
    void save(drafts,publish?pending:collection.active,publish?'Tema publicado no seu perfil.':'Rascunho salvo.');
  }
  const box={borderColor:colors.border,borderWidth:1,borderRadius:12,paddingHorizontal:12,minHeight:46,alignSelf:'stretch' as const};
  return <View style={{...panel(colors),backgroundColor:colors.bg}}>
    <Heading colors={colors}>Aparência do perfil · Meus temas</Heading>
    <Label colors={colors} muted>{collection.active?'Tema publicado: '+collection.active.name:'Seu perfil está usando o tema padrão.'}</Label>
    <Label colors={colors}>Galeria de temas</Label>
    <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:9}}>
      {profileThemePresets.map(item=>{
        const selected=item.name===draft.name;
        return <Pressable key={item.name} disabled={busy} accessibilityRole="button" accessibilityState={{selected}}
          onPress={()=>edit(item)} style={{width:wide?'32%':'48.5%'}}>
          <LinearGradient start={{x:0,y:0}} end={{x:1,y:.65}} colors={[item.background,item.gradient]}
            style={{borderRadius:12,borderWidth:selected?2:1,borderColor:selected?item.accent:item.border,minHeight:54,padding:6,justifyContent:'center'}}>
            <Text style={{textAlign:'center',fontWeight:'800',color:item.text,fontSize:12}}>{item.name}</Text>
          </LinearGradient>
        </Pressable>;
      })}
    </View>
    {!!collection.drafts.length&&<>
      <Label colors={colors}>Temas salvos</Label>
      <Action colors={colors} style={box} disabled={busy} icon={savedOpen?'chevron-up':'chevron-down'} label={exists?draft.name:'Escolha um tema salvo'} onPress={()=>setSavedOpen(!savedOpen)}/>
      {savedOpen&&collection.drafts.map(item=><Pressable key={item.name} accessibilityRole="button" disabled={busy} onPress={()=>edit(item)}
        style={{...box,backgroundColor:item.background,flexDirection:'row',alignItems:'center',gap:10}}>
        <View style={{backgroundColor:item.accent,width:18,height:18,borderRadius:9}}/><Text style={{color:item.text,flexShrink:1}}>{item.name}</Text>
      </Pressable>)}
    </>}
    <Action colors={colors} style={box} icon={advanced?'chevron-up':'chevron-down'} label="Personalizar cores e fonte" onPress={()=>setAdvanced(!advanced)}/>
    {advanced&&<>
      <Label colors={colors}>Nome do tema</Label>
      <Field colors={colors} editable={!busy} accessibilityLabel="Nome do tema" maxLength={48} value={draft.name} onChangeText={name=>setEditing({...draft,name})}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:12}}>
        {(Object.keys(themeColors) as (keyof typeof themeColors)[]).map(field=><Pressable key={field} accessibilityRole="button"
          onPress={()=>setPicker(field===picker?undefined:field)} style={{width:wide?'32%':'48%',gap:5,justifyContent:'flex-end'}}>
          <Text style={{color:colors.fg,fontSize:12}}>{themeColors[field]}</Text>
          <View style={{height:44,borderRadius:10,borderWidth:2,borderColor:field===picker?colors.accent:colors.border,backgroundColor:/^#[0-9a-f]{6}$/i.test(draft[field])?draft[field]:colors.surface}}/>
        </Pressable>)}
      </View>
      {picker&&<>
        <Label colors={colors}>{themeColors[picker]}</Label>
        <View style={styles.wrap}>{Array.from(new Set(profileThemePresets.flatMap(t=>[t[picker],t.accent,t.background,t.text]))).map(color=>
          <Pressable key={color} disabled={busy} accessibilityRole="button" accessibilityLabel={color} onPress={()=>setEditing({...draft,[picker]:color})}
            style={{height:34,width:34,borderRadius:17,backgroundColor:color,borderColor:colors.border,borderWidth:1}}/>)}</View>
        <Field colors={colors} editable={!busy} accessibilityLabel={themeColors[picker]} value={draft[picker]} maxLength={7} autoCapitalize="none"
          onChangeText={value=>setEditing({...draft,[picker]:value})}/>
      </>}
      <Label colors={colors}>Fonte</Label>
      <Choices colors={colors} items={Object.values(themeFonts)} value={themeFonts[draft.font]}
        change={font=>setEditing({...draft,font:(Object.entries(themeFonts).find(([,label])=>label===font)?.[0]??'dm') as ProfileTheme['font']})}/>
      <Text style={{fontFamily,fontSize:18,color:colors.fg,paddingVertical:8}}>{themeFonts[draft.font]} · Era uma vez uma história…</Text>
      {draft.font==='georgia'&&<Label colors={colors} muted>Android usa Gelasio, com as mesmas métricas da Georgia.</Label>}
      <Action colors={colors} style={box} label="Salvar rascunho" disabled={!pending||busy} onPress={()=>persist(false)}/>
      {exists&&<Action colors={colors} style={box} icon="trash-outline" label="Excluir rascunho" disabled={busy} onPress={()=>Alert.alert('Excluir rascunho?',draft.name,[
        {text:'Cancelar',style:'cancel'},{text:'Excluir',style:'destructive',onPress:()=>void save(collection.drafts.filter(t=>!matches(t)),collection.active,'Rascunho excluído.')}
      ])}/>}
    </>}
    <View style={{borderWidth:1,borderRadius:16,borderColor:theme.border,overflow:'hidden'}}>
      <LinearGradient colors={[theme.gradient,theme.background]} style={{height:96,overflow:'hidden'}}>
        {!!cover&&<ProfileMedia uri={cover}/>}
        <CoverFade background={theme.surface} immersive={person.header_layout==="immersive"}/>
      </LinearGradient>
      <View style={{backgroundColor:theme.surface,padding:16,gap:9,borderTopWidth:1,borderColor:theme.border}}>
        <Text style={{color:theme.text,fontFamily,fontSize:17}}>@{person.username}</Text>
        <Text style={{color:theme.text,fontFamily}}>Prévia do texto e dos cartões do perfil.</Text>
        <Text style={{alignSelf:'flex-start',paddingHorizontal:16,paddingVertical:8,borderRadius:22,backgroundColor:theme.accent,fontFamily,color:profileThemeVariables(theme)['--profile-theme-accent-text']}}>Seguir</Text>
      </View>
    </View>
    {!pending&&<Label colors={colors}>Confira o nome, as cores em #RRGGBB e o contraste do texto com o fundo, os cartões e o degradê.</Label>}
    <Status colors={colors} busy={busy} error={error} retry={()=>void data.refresh()}/>
    {!!notice&&<Label colors={colors}>{notice}</Label>}
    <Action colors={colors} primary label="Publicar no perfil" disabled={!pending||busy} onPress={()=>persist(true)}/>
    {collection.active&&<Action colors={colors} style={box} label="Usar tema padrão" disabled={busy} onPress={()=>{setEditing(undefined);void save(collection.drafts,null,'Tema padrão restaurado.')}}/>}
  </View>;
}
