import {ArticleEditor} from './NativeJournal';
import {Intro,Heading,Metrics,Choices,Banner,panel} from './NativePanels';
import { Alert } from './NativeChrome';
import React, { useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { reprimandLevels, reprimandRules, suspensionDays, type ReprimandLevel, type ReprimandRule } from '../lib/moderation/reprimands';
import type { WorkItem, WorkListItem, TeamDepartment } from '../lib/team/work-types';
import { Action, Field, Label, Page, RailTabs, Status, attach, dateOf, messageOf, styles, useResource, type Colors, type Navigate } from './NativeUI';
import { contentUri, queryPath, send } from './pilot-api';

export type StaffAccess = {
  allowed?: boolean; moderation_allowed?: boolean; workspace_allowed?: boolean;
  users_manage?: boolean; applications_view?:boolean; moderation_reports?: boolean; moderation_manage?: boolean; reprimand_level?: number; triage_allowed?: boolean;
};

function useStaffAction() {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const locked=useRef(false);
  async function run(task:()=>Promise<unknown>) {
    if (locked.current) return;
    locked.current=true;setBusy(true);setError('');
    try { await task(); }
    catch (failure) { setError(messageOf(failure)); }
    finally { locked.current=false;setBusy(false); }
  }
  return {busy,error,run};
}

const adminAreas = {
  'Resumo':'overview','Departamentos':'departments','Cargos':'roles','Integrantes':'members',
  'Vagas':'opportunities','Candidaturas':'applications','Contas':'users','Histórico':'audit',
} as const;
type AdminArea = keyof typeof adminAreas;
type AdminRow = {id?:string;user_id?:string;name?:string;title?:string;username?:string;display_name?:string;
  description?:string;status?:string;account_status?:string;action?:string;created_at?:string;
  applicant?:{username:string;display_name?:string};department_id?:string; badge_title?:string; badge_description?:string; permission_codes?:string[];
  interview?:{phase:number;title:string;prompt:string;response?:string;due_at:string};
  opportunity?:{id:string;department_id?:string;title:string;questions?:{id:string;prompt:string}[]};
  answers?:Record<string,string>;internal_notes?:string;
  department?:{name?:string};role?:{name?:string};profile?:{username?:string;display_name?:string}};
type AdminData = {is_platform_admin?:boolean;stats?:Record<string,number|null>} & Partial<Record<typeof adminAreas[AdminArea],AdminRow[]>>;
const adminStats:Record<string,string>={users:'Contas',departments:'Departamentos',roles:'Cargos',members:'Integrantes'};

function RoleEditor({colors, row, refresh}:{colors:Colors; row:AdminRow; refresh:()=>Promise<unknown>}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [badge, setBadge] = useState('');
  const [badgeDescription, setBadgeDescription] = useState('');
  const action = useStaffAction();
  if (!row.id || !row.status || !Array.isArray(row.permission_codes)) return null;
  if (!editing) return <Action colors={colors} label="Editar cargo" onPress={()=>{
    setName(row.name ?? ''); setDescription(row.description ?? '');
    setBadge(row.badge_title ?? ''); setBadgeDescription(row.badge_description ?? ''); setEditing(true);
  }}/>;
  return <>
    <Field colors={colors} accessibilityLabel="Nome do cargo" placeholder="Nome do cargo" value={name} onChangeText={setName} maxLength={80}/>
    <Field colors={colors} accessibilityLabel="Descrição do cargo" placeholder="Descrição do cargo" value={description} onChangeText={setDescription} maxLength={1000} multiline/>
    <Field colors={colors} accessibilityLabel="Título do selo" placeholder="Título do selo" value={badge} onChangeText={setBadge} maxLength={80}/>
    <Field colors={colors} accessibilityLabel="Descrição do selo" placeholder="Descrição do selo" value={badgeDescription} onChangeText={setBadgeDescription} maxLength={120}/>
    <Action colors={colors} label="Salvar cargo" disabled={!name.trim() || action.busy} onPress={()=>void action.run(async()=>{
      await send('/api/admin/manage',{resource:'role',id:row.id,name,description,badge_title:badge,badge_description:badgeDescription,status:row.status,permission_codes:row.permission_codes},'PATCH');
      await refresh(); setEditing(false);
    })}/>
    <Action colors={colors} label="Cancelar" disabled={action.busy} onPress={()=>setEditing(false)}/>
    <Status colors={colors} busy={action.busy} error={action.error}/>
  </>;
}

function ApplicationReview({colors,row,refresh}:{colors:Colors;row:AdminRow;refresh:()=>Promise<unknown>}) {
  const [notes,setNotes] = useState(row.internal_notes ?? '');
  const [decision,setDecision] = useState('');
  const [role,setRole] = useState('');
  const [prompt,setPrompt] = useState('');
  const [days,setDays] = useState('7');
  const action = useStaffAction();
  const roles = useResource<AdminData>(decision==='approved' ? '/api/admin/manage?resource=roles' : null);
  const choices = (roles.value?.roles ?? []).filter(item=>item.department_id===row.opportunity?.department_id && item.status==='active');
  const phase = (row.interview?.phase ?? 1) + 1;
  const pending = !!row.interview && !row.interview.response;
  const titles:Record<string,string> = {in_review:'Salvar análise',interview:'Enviar atividade',approved:'Aprovar candidatura',rejected:'Recusar candidatura'};
  const save = ()=>void action.run(async()=>{
    await send('/api/admin/applications',{id:row.id,status:decision,internal_notes:notes,confirm:true,
      ...(decision==='approved' && {role_id:role}),
      ...(decision==='interview' && {phase,title:'Atividade da fase '+phase,prompt,due_at:new Date(Date.now()+Number(days)*86400000).toISOString()})},'PATCH');
    setDecision(''); await refresh();
  });
  return <>
    {row.interview && <View><Label colors={colors}>{row.interview.title}</Label><Label colors={colors}>{row.interview.prompt}</Label>
      <Label colors={colors} muted>{row.interview.response || 'Aguardando entrega até '+dateOf(row.interview.due_at)}</Label></View>}
    {(row.status==='submitted' || row.status==='in_review') && <>
      <Field colors={colors} accessibilityLabel="Observações internas" placeholder="Observações internas" value={notes} onChangeText={setNotes} multiline maxLength={8000}/>
      {Object.entries(titles).map(([value,label])=><Action key={value} colors={colors} label={label} disabled={action.busy || (pending && (value==='approved'||value==='interview'))} onPress={()=>setDecision(value)}/>)}
      {decision==='approved' && <>
        <Label colors={colors}>Escolha o cargo da vaga</Label>
        <Status colors={colors} busy={roles.busy} error={roles.error} retry={()=>void roles.refresh()} empty={roles.value && !choices.length ? 'Nenhum cargo ativo neste departamento.' : undefined}/>
        {choices.map(item=><Action key={item.id} colors={colors} label={(role===item.id?'Selecionado · ':'')+(item.name ?? 'Cargo')} onPress={()=>setRole(item.id ?? '')}/>)}
      </>}
      {decision==='interview' && <>
        <Field colors={colors} accessibilityLabel="Enunciado da atividade" placeholder="Enunciado da atividade (mínimo de 20 caracteres)" value={prompt} onChangeText={setPrompt} maxLength={4000} multiline/>
        <Label colors={colors}>Prazo em dias</Label><Field colors={colors} accessibilityLabel="Prazo em dias" value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={3}/>
      </>}
      {!!decision && <Action colors={colors} label={'Confirmar · '+titles[decision]} disabled={action.busy || (decision==='approved' && !choices.some(item=>item.id===role)) || (decision==='interview' && (prompt.trim().length<20 || !/^[1-9]\d{0,2}$/.test(days)))} onPress={save}/>}
      <Status colors={colors} busy={action.busy} error={action.error}/>
    </>}
  </>;
}

function AccountStatus({colors,row,refresh}:{colors:Colors;row:AdminRow;refresh:()=>Promise<unknown>}) {
  const [editing,setEditing]=useState(false);
  const [reason,setReason]=useState('');
  const [notice,setNotice]=useState('');
  const action=useStaffAction();
  const suspend=row.account_status==='active';
  const label=suspend ? 'Suspender conta' : 'Reativar conta';
  const confirm=()=>Alert.alert(label,suspend ? 'As sessões atuais serão encerradas.' : 'A pessoa poderá entrar novamente.',[
    {text:'Cancelar',style:'cancel'},{text:suspend ? 'Suspender' : 'Reativar',onPress:()=>void action.run(async()=>{
      await send('/api/admin/manage',{resource:'user_status',user_id:row.user_id,status:suspend ? 'suspended' : 'active',reason,confirm:true});
      setEditing(false);setReason('');setNotice(suspend ? 'Conta suspensa.' : 'Conta reativada.');await refresh();
    })},
  ]);
  return <>
    {editing && suspend && <Field colors={colors} placeholder="Motivo da suspensão" accessibilityLabel="Motivo da suspensão"
      value={reason} onChangeText={setReason} multiline maxLength={2000}/>}
    <Action colors={colors} label={label} disabled={action.busy || (editing && suspend && !reason.trim())}
      onPress={()=>suspend && !editing ? setEditing(true) : confirm()}/>
    <Status colors={colors} busy={action.busy} error={action.error}/>
    {!!notice && <Label colors={colors}>{notice}</Label>}
  </>;
}

export function NativeAdmin({colors,navigate,access}:{colors:Colors;navigate:Navigate;access:StaffAccess}) {
  const [tab,setTab]=useState<AdminArea>('Resumo');
  const [application,setApplication]=useState<string>();
  const [search,setSearch]=useState('');
  const [term,setTerm]=useState('');
  const key=adminAreas[tab];
  const data=useResource<AdminData>(key==='overview' ? '/api/admin/overview' :
    key==='applications' ? '/api/admin/applications' : key==='users' && term.length<2 ? null : queryPath('/api/admin/manage',{resource:key,q:key==='users' ? term : undefined}));
  const rows=key==='overview' ? [] : data.value?.[key] ?? [];
  return <Page colors={colors}>
    <Intro colors={colors} kicker="Nooklie • Administração" title="Painel da equipe" info="Gerencie departamentos, cargos e integrantes com segurança."/>
    {data.value?.is_platform_admin && <Text style={{color:colors.accent,fontWeight:'700'}}>Administração principal</Text>}
    <Choices colors={colors} items={Object.keys(adminAreas).filter(label=>label!=='Candidaturas' || access.applications_view)} value={tab} change={value=>{setApplication(undefined);setTab(value as AdminArea)}}/>
    {key==='overview' ? <Heading colors={colors}>Visão geral</Heading> : key==='opportunities'||key==='applications' ?
      <Banner colors={colors}><Intro colors={colors} icon="briefcase-outline" title={key==='opportunities'?'Vagas da equipe':'Candidaturas'}/>
        {access.applications_view && <Action colors={colors} icon="document-text-outline" label="Exemplo do acordo de nomeação" onPress={()=>navigate('/admin/termo-de-nomeacao')}/>}
        <Action colors={colors} label="Ver vagas abertas" primary onPress={()=>navigate('/oportunidades')}/>
      </Banner> : <Heading colors={colors}>{key==='users'?'Gerenciar usuários':tab}</Heading>}
    {key==='users' && <View style={styles.row}>
      <Field colors={colors} style={{flex:1}} placeholder="Buscar por @usuário" accessibilityLabel="Buscar contas"
        value={search} onChangeText={setSearch} onSubmitEditing={()=>setTerm(search.trim().replace(/^@/,''))} autoCapitalize="none"/>
      <Action colors={colors} label="Buscar" onPress={()=>setTerm(search.trim().replace(/^@/,''))}/>
    </View>}
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}
      empty={data.value && key!=='overview' && !rows.length ? 'Nenhum resultado nesta área.' : undefined}/>
    {key==='overview' && <Metrics colors={colors} values={Object.fromEntries(Object.entries(data.value?.stats??{}).map(([name,n])=>[adminStats[name]??name,n]))}/>}
    {rows.map(row=>{
      const username=row.username ?? row.profile?.username ?? row.applicant?.username;
      const title=row.name || row.title || row.display_name || row.profile?.display_name || row.applicant?.display_name || username || row.action;
      return <View key={row.id ?? row.user_id} style={panel(colors)}>
        <Heading colors={colors}>{title}</Heading>
        <Label colors={colors} muted>{[row.department?.name,row.role?.name,row.opportunity?.title,row.status || row.account_status,dateOf(row.created_at)].filter(Boolean).join(' · ')}</Label>
        {!!row.description && <Label colors={colors}>{row.description}</Label>}
        {!!username && <Action colors={colors} label={'Ver @'+username} onPress={()=>navigate('/perfil/'+encodeURIComponent(username))}/>}
        {key==='roles' && <RoleEditor colors={colors} row={row} refresh={()=>data.refresh(true)}/>}
        {key==='users' && access.users_manage && row.user_id && row.account_status && <AccountStatus colors={colors} row={row} refresh={()=>data.refresh(true)}/>}
        {key==='applications' && row.id && <>
          <Action colors={colors} label={application===row.id ? 'Fechar candidatura' : 'Ver candidatura'}
            onPress={()=>setApplication(application===row.id ? undefined : row.id)}/>
          {application===row.id && Object.entries(row.answers ?? {}).map(([id,answer])=><View key={id} style={{gap:3}}>
            <Label colors={colors} muted>{row.opportunity?.questions?.find(question=>question.id===id)?.prompt ?? 'Resposta'}</Label>
            <Label colors={colors}>{answer}</Label>
          </View>)}
          {application===row.id && <ApplicationReview colors={colors} row={row} refresh={()=>data.refresh(true)}/>}
          {application===row.id && !!row.internal_notes && <Label colors={colors} muted>{row.internal_notes}</Label>}
        </>}

      </View>;
    })}
  </Page>;
}

const moderationAreas = {
  'Denúncias':'/api/admin/reports','Ouvidoria':'/api/moderation/inbox','Chat':'/api/chat/reports',
  'Repreensões':'/api/moderation/reprimands','Observação':'/api/moderation/triage',
} as const;
type ModerationArea = keyof typeof moderationAreas;
type Case = { id:string;subject?:string;reason?:string;details?:string;status:string;internal_notes?:string;response?:string;
  reporter?:string|{username:string};target?:string|{username:string}; content_hidden?:boolean;
  content?:{title?:string;body?:string};evidence?:{body?:string;has_attachment?:boolean};created_at?:string;
  username?:string;target_username?:string;level?:ReprimandLevel;summary?:string;rule?:ReprimandRule;
  revoked_at?:string;appeal_status?:string;appeal_reason?:string;decision_reason?:string;evidence_links?:string[];
  evidence_files?:string[];expires_at?:string;delete_at?:string };
type TriageSuggestion={id:string;subject:string;details:string;useful:number;not_useful:number;vote?:number|null};
type ModerationData={reports?:Case[];tickets?:Case[];cases?:Case[];items?:Case[];
  state?:{canReview:number};observed?:{username:string;reason:string}[];suggestions?:TriageSuggestion[];hasMore?:boolean;has_more?:boolean};
const caseLabels:Record<string,string>={pending:'Pendente',in_review:'Em análise',resolved:'Resolvida',dismissed:'Encerrada',reviewed:'Revisada'};

function CaseCard({item,tab,colors,navigate,canManage,refresh}:{
  item:Case;tab:ModerationArea;colors:Colors;navigate:Navigate;canManage:boolean;refresh:()=>Promise<unknown>;
}) {
  const [notes,setNotes]=useState(item.internal_notes ?? '');
  const [warning,setWarning]=useState(false);
  const [warningReason,setWarningReason]=useState('');
  const [response,setResponse]=useState(item.response ?? '');
  const action=useStaffAction();
  const endpoint=moderationAreas[tab];
  const target=typeof item.target==='string' ? item.target : item.target?.username ?? item.target_username ?? item.username;
  const reporter=typeof item.reporter==='string' ? item.reporter : item.reporter?.username;
  function update(status:string,contentAction?:'hide'|'restore') {
    const submit=()=>void action.run(async()=>{
      const fields=tab==='Denúncias' ? {status,internal_notes:notes,confirm:status!=='in_review',...(contentAction && {content_action:contentAction})}
        : tab==='Ouvidoria' ? {status,notes,response} : {};
      await send(endpoint,{id:item.id,...fields},'PATCH');
      await refresh();
    });
    if(status==='in_review') submit();
    else Alert.alert('Confirmar decisão',contentAction==='hide' ? 'Resolver e ocultar o conteúdo?' :
      contentAction==='restore' ? 'Resolver e restaurar o conteúdo?' : 'Registrar esta decisão?',[
        {text:'Cancelar',style:'cancel'},{text:'Confirmar',onPress:submit},
      ]);
  }
  const open=['pending','in_review','open'].includes(item.status);
  return <View style={panel(colors)}>
    <Heading colors={colors}>{item.subject || item.reason || item.summary || target || 'Ocorrência'}</Heading>
    <Label colors={colors} muted>{[caseLabels[item.status] ?? item.status,dateOf(item.created_at),reporter && 'Relato de @'+reporter,item.level && 'Nível '+item.level].filter(Boolean).join(' · ')}</Label>
    {!!item.details && <Label colors={colors}>{item.details}</Label>}
    {!!(item.content?.body || item.content?.title || item.evidence?.body) && <Label colors={colors}>{item.content?.body || item.content?.title || item.evidence?.body}</Label>}
    {item.evidence?.has_attachment && <Label colors={colors} muted>Mensagem com anexo</Label>}
    {!!target && <Action colors={colors} label={'Ver @'+target} onPress={()=>navigate('/perfil/'+encodeURIComponent(target))}/>}
    {open && canManage && tab!=='Repreensões' && <>
      {tab!=='Chat' && <Field colors={colors} placeholder="Observações internas" accessibilityLabel="Observações internas"
        value={notes} onChangeText={setNotes} multiline maxLength={8000}/>}
      {tab==='Ouvidoria' && <Field colors={colors} placeholder="Resposta à pessoa que enviou" accessibilityLabel="Resposta"
        value={response} onChangeText={setResponse} multiline maxLength={5000}/>}
      <View style={styles.wrap}>
        {tab!=='Chat' && <Action colors={colors} label="Em análise" disabled={action.busy} onPress={()=>update('in_review')}/>}
        <Action colors={colors} label={tab==='Chat' ? 'Marcar como revisada' : 'Resolver'} disabled={action.busy} onPress={()=>update('resolved')}/>
        {tab!=='Chat' && <Action colors={colors} label="Encerrar" disabled={action.busy} onPress={()=>update('dismissed')}/>}
        {tab==='Denúncias' && item.content && <Action colors={colors} label={item.content_hidden ? 'Resolver e restaurar' : 'Resolver e ocultar'}
          disabled={action.busy} onPress={()=>update('resolved',item.content_hidden ? 'restore' : 'hide')}/>}
      </View>
    </>}
    {canManage && tab!=='Repreensões' && target && <Action colors={colors} label={warning ? 'Cancelar orientação' : 'Orientar usuário'}
      disabled={action.busy} onPress={()=>setWarning(!warning)}/>}
    {warning && <>
      <Field colors={colors} placeholder="Motivo da orientação" value={warningReason} onChangeText={setWarningReason} multiline maxLength={2000}/>
      <Action colors={colors} label="Enviar orientação" disabled={action.busy || warningReason.trim().length<10} onPress={()=>Alert.alert(
        'Enviar orientação?', 'A pessoa receberá a mensagem com a justificativa.',[{text:'Cancelar',style:'cancel'},{text:'Enviar',
          onPress:()=>void action.run(async()=>{
            await send('/api/moderation/warnings',{source_type:tab==='Chat' ? 'chat' : tab==='Ouvidoria' ? 'support' : 'report',
              source_id:item.id,reason:warningReason.trim()});
            setWarning(false);setWarningReason('');
          })}])}/>
    </>}
    <Status colors={colors} busy={action.busy} error={action.error}/>
  </View>;
}

const reprimandEndpoint='/api/moderation/reprimands';
type Measure={level:ReprimandLevel;days:number};
const defaultMeasure:Measure={level:1,days:suspensionDays[0]};
function MeasurePicker({colors,value,change,max}:{colors:Colors;value:Measure;change:(value:Measure)=>void;max:number}) {
  return <>
    <RailTabs colors={colors} items={Object.entries(reprimandLevels).filter(([level])=>Number(level)<=max).map(([,label])=>label)}
      value={reprimandLevels[value.level]} change={label=>{
        const level=Number(Object.entries(reprimandLevels).find(([,name])=>name===label)?.[0] ?? 1) as ReprimandLevel;
        change({...value,level});
      }}/>
    {value.level===4 && <RailTabs colors={colors} items={suspensionDays.map(days=>days+' dias')} value={value.days+' dias'}
      change={label=>change({...value,days:parseInt(label,10)})}/>}
    {value.level===5 && <Label colors={colors} muted>Encerra as sessões. A pessoa pode se manifestar por e-mail em até 24 horas e a conta poderá ser excluída após 48 horas.</Label>}
  </>;
}

function ReprimandForm({colors,max,refresh}:{colors:Colors;max:number;refresh:()=>Promise<unknown>}) {
  const [expanded,setExpanded]=useState(false);
  const [username,setUsername]=useState('');
  const [rule,setRule]=useState<ReprimandRule>();
  const [reason,setReason]=useState('');
  const [links,setLinks]=useState('');
  const [mode,setMode]=useState('Salvar para análise');
  const [measure,setMeasure]=useState(defaultMeasure);
  const [images,setImages]=useState<ImagePicker.ImagePickerAsset[]>([]);
  const id=useRef<string>(undefined);
  const action=useStaffAction();
  const modes:Record<string,string>={'Salvar para análise':'open','Encaminhar à moderação':'forward','Aplicar agora':'apply'};
  async function pick() {
    await action.run(async()=>{
      const selected=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:.75,
        allowsMultipleSelection:true,selectionLimit:3});
      if(!selected.canceled) setImages(selected.assets.slice(0,3));
    });
  }
  async function submit() {
    await action.run(async()=>{
      id.current ??= randomUUID();
      const form=new FormData();
      const fields={id:id.current,username,rule:rule ?? '',reason,links,mode:modes[mode],level:String(measure.level),days:String(measure.days)};
      Object.entries(fields).forEach(([key,value])=>form.append(key,value));
      images.forEach(image=>attach(form,'evidence',image));
      await send(reprimandEndpoint,form);
      id.current=undefined;setExpanded(false);setUsername('');setReason('');setLinks('');setImages([]);setRule(undefined);
      setMode('Salvar para análise');setMeasure(defaultMeasure);await refresh();
    });
  }
  return <View style={panel(colors)}>
    <Action colors={colors} label={expanded ? 'Fechar formulário' : 'Registrar ocorrência'} onPress={()=>setExpanded(!expanded)} disabled={action.busy}/>
    {expanded && <>
      <Field colors={colors} placeholder="@usuário" accessibilityLabel="Usuário envolvido" value={username} onChangeText={setUsername}
        autoCapitalize="none" autoCorrect={false} maxLength={31}/>
      <Label colors={colors}>Regra violada</Label>
      <RailTabs colors={colors} items={Object.values(reprimandRules)} value={rule ? reprimandRules[rule] : ''}
        change={label=>setRule(Object.entries(reprimandRules).find(([,value])=>value===label)?.[0] as ReprimandRule)}/>
      <Field colors={colors} placeholder="Justificativa" accessibilityLabel="Justificativa" value={reason} onChangeText={setReason} multiline maxLength={2000}/>
      <Field colors={colors} placeholder="Links de evidência, um por linha" accessibilityLabel="Links de evidência"
        value={links} onChangeText={setLinks} multiline maxLength={2505}/>
      <Action colors={colors} label={images.length ? images.length+' imagem(ns) selecionada(s)' : 'Anexar imagens'} onPress={()=>void pick()} disabled={action.busy}/>
      {images.length>0 && <Action colors={colors} label="Remover anexos" onPress={()=>setImages([])} disabled={action.busy}/>}
      <RailTabs colors={colors} items={Object.keys(modes)} value={mode} change={setMode}/>
      {modes[mode]==='apply' && <MeasurePicker max={max} colors={colors} value={measure} change={setMeasure}/>}
      <Action colors={colors} label="Registrar" primary disabled={action.busy || !rule || !username.trim() || reason.trim().length<10}
        onPress={()=>modes[mode]==='apply' ? Alert.alert('Aplicar medida?',reprimandLevels[measure.level]+' para '+username,[
          {text:'Cancelar',style:'cancel'},{text:'Aplicar',onPress:()=>void submit()},
        ]) : void submit()}/>
      <Status colors={colors} busy={action.busy} error={action.error}/>
    </>}
  </View>;
}

function ReprimandCard({item,colors,max,canReview,refresh,navigate}:{navigate:Navigate;item:Case;colors:Colors;max:number;canReview:boolean;refresh:()=>Promise<unknown>}) {
  const action=useStaffAction();
  const [measure,setMeasure]=useState(defaultMeasure);
  const [reason,setReason]=useState('');
  const unresolved=item.status==='pending' || (item.status==='forwarded' && max===5);
  const reviewable=canReview && item.status==='applied' && !item.revoked_at;
  function decide(command:string,label:string,fields?:object) {
    Alert.alert(label,'A decisão será registrada no histórico.',[
      {text:'Cancelar',style:'cancel'},{text:'Confirmar',onPress:()=>void action.run(async()=>{
        await send(reprimandEndpoint,{id:item.id,action:command,...fields},'PATCH');await refresh();
      })},
    ]);
  }
  return <View style={panel(colors)}>
    <Label colors={colors}>@{item.username} · {item.level ? reprimandLevels[item.level] : item.rule ? reprimandRules[item.rule] : 'Ocorrência'}</Label>
    <Label colors={colors} muted>{item.revoked_at ? 'Revogada' : ({forwarded:'Encaminhada',applied:'Medida aplicada'} as Record<string,string>)[item.status] ?? caseLabels[item.status]} · {dateOf(item.created_at)}</Label>
    {!!item.reason && <Label colors={colors}>{item.reason}</Label>}
    {!!item.expires_at && <Label colors={colors} muted>Término previsto · {dateOf(item.expires_at)}</Label>}
    {!!item.delete_at && !item.revoked_at && <Label colors={colors} muted>Exclusão prevista · {dateOf(item.delete_at)}</Label>}
    {item.evidence_files?.map((file,index)=><Image key={file} source={{uri:contentUri(reprimandEndpoint+'/evidence/'+item.id+'/'+encodeURIComponent(file))}}
      accessibilityLabel={'Evidência '+(index+1)} resizeMode="contain" style={{height:180,width:'100%'}}/>)}
    {item.evidence_links?.filter(url=>url.startsWith('https://')).map((url,index)=><Action key={url} colors={colors} label={'Link de evidência '+(index+1)}
      onPress={()=>url.startsWith('https://nooklie.app/')?navigate(url):void Linking.openURL(url).catch(()=>{})}/>)}
    {!!item.appeal_reason && <Label colors={colors}>Recurso · {item.appeal_reason}</Label>}
    {!!item.decision_reason && <Label colors={colors}>Decisão · {item.decision_reason}</Label>}
    {unresolved && <>
      <MeasurePicker colors={colors} value={measure} change={setMeasure} max={max}/>
      <View style={styles.wrap}>
        <Action colors={colors} label="Aplicar medida" primary disabled={action.busy} onPress={()=>decide('apply',reprimandLevels[measure.level]+' para @'+item.username,measure)}/>
        {item.status==='pending' && <Action colors={colors} label="Encaminhar" disabled={action.busy} onPress={()=>decide('escalate','Encaminhar ocorrência?')}/>}
        <Action colors={colors} label="Encerrar ocorrência" disabled={action.busy} onPress={()=>decide('dismiss','Encerrar sem aplicar medida?')}/>
      </View>
    </>}
    {reviewable && <>
      <Field colors={colors} placeholder="Justificativa da revisão" accessibilityLabel="Justificativa da revisão" value={reason}
        onChangeText={setReason} multiline maxLength={2000}/>
      <View style={styles.wrap}>
        {item.appeal_status==='pending' && <Action colors={colors} label="Manter medida" disabled={action.busy || reason.trim().length<10}
          onPress={()=>decide('uphold','Manter medida?',{reason})}/>}
        <Action colors={colors} label="Revogar medida" disabled={action.busy || reason.trim().length<10}
          onPress={()=>decide('revoke','Revogar medida?',{reason})}/>
      </View>
    </>}
    <Status colors={colors} busy={action.busy} error={action.error}/>
  </View>;
}

function TriagePanel({data,colors,navigate,refresh}:{data:ModerationData;colors:Colors;navigate:Navigate;refresh:()=>Promise<unknown>}) {
  const [username,setUsername]=useState('');
  const [reason,setReason]=useState('');
  const action=useStaffAction();
  function submit(body:object) {
    void action.run(async()=>{await send(moderationAreas.Observação,body);await refresh();});
  }
  return <>
    <Label colors={colors}>Perfis em observação</Label>
    <Field colors={colors} placeholder="@usuário" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={31}/>
    <Field colors={colors} placeholder="Comportamento observado" value={reason} onChangeText={setReason} multiline maxLength={1000}/>
    <Action colors={colors} label="Adicionar à observação" disabled={action.busy || !username.trim() || reason.trim().length<10}
      onPress={()=>submit({action:'watch',username,reason})}/>
    {data.observed?.map(item=><View key={item.username} style={panel(colors)}>
      <Action colors={colors} label={'@'+item.username} onPress={()=>navigate('/perfil/'+encodeURIComponent(item.username))}/>
      <Label colors={colors}>{item.reason}</Label>
      <Action colors={colors} label="Retirar da observação" disabled={action.busy} onPress={()=>submit({action:'unwatch',username:item.username})}/>
    </View>)}
    <Label colors={colors}>Sugestões</Label>
    {data.suggestions?.map(item=><View key={item.id} style={panel(colors)}>
      <Label colors={colors}>{item.subject}</Label><Label colors={colors} muted>{item.details}</Label>
      <View style={styles.wrap}>
        <Action colors={colors} label={'Útil · '+item.useful} primary={item.vote===1} disabled={action.busy}
          onPress={()=>submit({action:'vote',id:item.id,useful:true})}/>
        <Action colors={colors} label={'Pouco útil · '+item.not_useful} primary={item.vote===0} disabled={action.busy}
          onPress={()=>submit({action:'vote',id:item.id,useful:false})}/>
      </View>
    </View>)}
    <Status colors={colors} busy={action.busy} error={action.error}/>
  </>;
}

export function NativeModeration({colors,navigate,access,reprimands}:{reprimands?:boolean;colors:Colors;navigate:Navigate;access:StaffAccess}) {
  const tabs:ModerationArea[]=[];
  if (access.moderation_reports ?? access.moderation_allowed) tabs.push('Denúncias','Ouvidoria','Chat');
  if (access.reprimand_level) tabs.push('Repreensões');
  if (access.triage_allowed) tabs.push('Observação');
  const [selected,setSelected]=useState<ModerationArea|undefined>(reprimands && access.reprimand_level?'Repreensões':undefined);
  const [page,setPage]=useState(1);
  const [username,setUsername]=useState('');
  const [term,setTerm]=useState('');
  const [filter,setFilter]=useState('Todos');
  const filters:Record<string,string>={'Todos':'all','Em análise':'pending','Ativas':'active','Recursos':'appeals','Encaminhadas':'forwarded'};
  const tab=selected ?? tabs[0];
  const data=useResource<ModerationData>(tab ? queryPath(moderationAreas[tab],{
    page:tab==='Repreensões' || tab==='Observação' ? String(page) : undefined,
    username:tab==='Repreensões' ? term : undefined,filter:tab==='Repreensões' ? filters[filter] : undefined,
  }) : null);
  const rows=data.value?.reports ?? data.value?.tickets ?? data.value?.cases ?? data.value?.items ?? [];
  return <Page colors={colors}>
    <Intro colors={colors} kicker="Cuidar da comunidade" title="Central de moderação" icon="shield-checkmark-outline" info="Analise os relatos, registre decisões e oriente as pessoas envolvidas."/>
    <Action colors={colors} icon="heart-outline" label="NookCare" onPress={()=>navigate('/moderacao/nookcare')}/>
    <Choices colors={colors} items={tabs} value={tab || ''} change={value=>{setPage(1);setSelected(value as ModerationArea);}}/>
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}
      empty={!tab ? 'Área reservada à equipe de moderação.' : data.value && tab!=='Observação' && !rows.length ? 'Nenhuma ocorrência nesta área.' : undefined}/>
    {tab==='Repreensões' && <>
      <ReprimandForm colors={colors} max={access.reprimand_level ?? 1} refresh={()=>data.refresh()}/>
      <RailTabs colors={colors} items={Object.keys(filters)} value={filter} change={value=>{setFilter(value);setPage(1);}}/>
      <View style={styles.row}>
        <Field colors={colors} style={{flex:1}} placeholder="Buscar por @usuário" accessibilityLabel="Buscar ocorrências"
          value={username} onChangeText={setUsername} onSubmitEditing={()=>{setTerm(username.trim());setPage(1);}}/>
        <Action colors={colors} label="Buscar" onPress={()=>{setTerm(username.trim());setPage(1);}}/>
      </View>
    </>}
    {tab && rows.map(item=>tab==='Repreensões' ? <ReprimandCard navigate={navigate} key={tab+item.id}
      item={item} colors={colors} max={access.reprimand_level ?? 1} canReview={Boolean(data.value?.state?.canReview)} refresh={()=>data.refresh()}/>
      : <CaseCard key={tab+item.id} item={item} tab={tab} colors={colors} navigate={navigate}
        canManage={Boolean(access.moderation_manage)} refresh={()=>data.refresh()}/>)}
    {tab==='Observação' && data.value && <TriagePanel data={data.value} colors={colors} navigate={navigate} refresh={()=>data.refresh(true)}/>}
    <View style={styles.wrap}>
      {page>1 && <Action colors={colors} label="Página anterior" onPress={()=>setPage(page-1)}/>}
      {(data.value?.hasMore || data.value?.has_more) && <Action colors={colors} label="Próxima página" onPress={()=>setPage(page+1)}/>}
    </View>
  </Page>;
}

type WorkData = { departments:TeamDepartment[]; department?:TeamDepartment; items:WorkListItem[]; item?:WorkItem;
  permissions?:{review:boolean;publish:boolean};canEditDraft?:boolean;hasMore?:boolean };
const workLabels={draft:'Rascunho',review:'Em revisão',approved:'Aprovada',published:'Publicada',todo:'A fazer',doing:'Em andamento',done:'Concluído'};

function WorkEditor({data,colors,done}:{data:WorkData;colors:Colors;done:(id:string)=>void}) {
  const item=data.item;
  const department=data.department!;
  const journal=department.slug==='jornal-nooklie';
  const [title,setTitle]=useState(item?.title ?? '');
  const [summary,setSummary]=useState(item?.summary ?? '');
  const [body,setBody]=useState(item?.body ?? '');
  const [note,setNote]=useState('');
  const [status,setStatus]=useState(item?.status ?? 'todo');
  const action=useStaffAction();
  const reviewing=item?.status==='review' && data.permissions?.review;
  const publishing=item?.status==='approved' && data.permissions?.publish;
  const editable=!item || !journal || data.canEditDraft || reviewing || (item.status==='published' && data.permissions?.publish);
  function submit(command:string) {
    const perform=()=>void action.run(async()=>{
      const result=await send<{id:string}>('/api/team/work',{
        department:department.slug,action:command,id:item?.id,revision:item?.revision,title,summary,body,status,note,
      });
      done(result.id);
    });
    if(command!=='publish') perform();
    else Alert.alert('Publicar matéria?', 'A matéria será exibida no Jornal Nooklie.',[
      {text:'Cancelar',style:'cancel'},{text:'Publicar',onPress:perform},
    ]);
  }
  const ready=Boolean(title.trim() && summary.trim() && body.trim());
  return <View style={{gap:12}}>
    {item && <Label colors={colors} muted>{workLabels[item.status]}</Label>}
    <Field colors={colors} placeholder="Título" accessibilityLabel="Título" value={title} onChangeText={setTitle} maxLength={160} editable={Boolean(editable)}/>
    <Field colors={colors} placeholder="Resumo" accessibilityLabel="Resumo" value={summary} onChangeText={setSummary} maxLength={350} multiline editable={Boolean(editable)}/>
    {journal ? <ArticleEditor colors={colors} body={body} change={setBody} editable={Boolean(editable)}/> :
      <Field colors={colors} placeholder="Descrição da tarefa" accessibilityLabel="Texto"
        value={body} onChangeText={setBody} maxLength={50000} multiline style={{minHeight:220}} editable={Boolean(editable)}/>}
    {!!item?.review_note && <Label colors={colors} muted>{item.review_note}</Label>}
    {!journal && item && <RailTabs colors={colors} items={[workLabels.todo,workLabels.doing,workLabels.done]} value={workLabels[status]}
      change={value=>setStatus(value===workLabels.todo ? 'todo' : value===workLabels.doing ? 'doing' : 'done')}/>}
    {reviewing && <Field colors={colors} placeholder="Orientações para revisão" accessibilityLabel="Orientações para revisão"
      value={note} onChangeText={setNote} maxLength={2000} multiline/>}
    <View style={styles.wrap}>
      {editable && <Action colors={colors} label={item ? 'Salvar alterações' : 'Criar rascunho'} primary disabled={action.busy || !title.trim()}
        onPress={()=>submit(item ? 'save' : 'create')}/>}
      {data.canEditDraft && <Action colors={colors} label="Enviar para revisão" disabled={action.busy || !ready} onPress={()=>submit('submit')}/>}
      {reviewing && <><Action colors={colors} label="Aprovar" disabled={action.busy || !ready} onPress={()=>submit('approve')}/>
        <Action colors={colors} label="Devolver para ajustes" disabled={action.busy || !note.trim()} onPress={()=>submit('return')}/></>}
      {publishing && <Action colors={colors} label="Publicar matéria" primary disabled={action.busy} onPress={()=>submit('publish')}/>}
    </View>
    <Status colors={colors} busy={action.busy} error={action.error}/>
  </View>;
}

export function NativeTeamWork({colors,navigate,area,item}:{colors:Colors;navigate:Navigate;area?:string;item?:string}) {
  const [page,setPage]=useState(1);
  const [mine,setMine]=useState(false);
  const [filter,setFilter]=useState('');
  const endpoint='/api/team/work';
  const data=useResource<WorkData>(queryPath(endpoint,{area:area==='moderacao' ? undefined : area,item:item==='novo' ? undefined : item,
    page:String(page),mine:mine ? '1' : undefined,status:filter || undefined}));
  const journal=area==='jornal-nooklie';
  const route=(params:Record<string,string|undefined>)=>queryPath('/equipe/central',params);
  return <Page colors={colors}>
    <Label colors={colors} title>{journal ? 'Central do Jornal' : 'Central da Equipe'}</Label>
    <Status colors={colors} busy={data.busy} error={data.error} retry={()=>void data.refresh()}/>
    {!!data.value && !!area && !item && <RailTabs colors={colors} items={data.value.departments.map(entry=>entry.name)}
      value={data.value.departments.find(entry=>entry.slug===area)?.name ?? ''}
      change={value=>navigate(route({area:data.value?.departments.find(entry=>entry.name===value)?.slug}))}/>}
    {area==='moderacao' && <Action colors={colors} label="Abrir Central de Moderação" onPress={()=>navigate('/moderacao')}/>}
    {!area && data.value?.departments.some(entry=>["suporte","comunidade","equipe-editorial"].includes(entry.slug)) && <Action colors={colors} icon="add-circle-outline" label="Novo guia de ajuda" onPress={()=>navigate("/equipe/documentos")}/> }
    {!area && data.value && <View>
      <Text style={{fontSize:13,fontWeight:'700',color:colors.muted,paddingBottom:8}}>Departamentos</Text>
      {data.value.departments.map(entry=>{
        const icons:Record<string,React.ComponentProps<typeof Ionicons>['name']>={moderacao:'shield-checkmark-outline','jornal-nooklie':'newspaper-outline',design:'brush-outline',eventos:'calendar-outline',comunidade:'people-outline','equipe-editorial':'book-outline',suporte:'help-buoy-outline','recursos-humanos':'person-add-outline',financeiro:'wallet-outline'};
        return <Pressable accessibilityRole="button" key={entry.id} onPress={()=>navigate(route({area:entry.slug}))}
          style={({pressed})=>[styles.row,{minHeight:58,paddingVertical:9,gap:14,borderTopWidth:0.6,borderColor:colors.border,backgroundColor:pressed?colors.surface:colors.bg}]}>
          <Ionicons name={icons[entry.slug]??'briefcase-outline'} size={22} color={colors.accent}/>
          <Text style={{flex:1,color:colors.fg,fontSize:15,fontWeight:'600'}}>{entry.name}</Text>
          <Ionicons name="chevron-forward" color={colors.muted} size={16}/>
        </Pressable>
      })}
    </View>}
    {data.value?.department && (item ? <WorkEditor key={data.value.item?.revision ?? 'new'} data={data.value} colors={colors}
      done={id=>{if(id===item) void data.refresh();else navigate(route({area,item:id}));}}/> : <>
      <View style={styles.wrap}>
        <Action colors={colors} primary label={journal ? 'Nova matéria' : 'Nova tarefa'} onPress={()=>navigate(route({area,item:'novo'}))}/>
        <Action colors={colors} label={mine ? 'Ver todos os itens' : 'Ver meus itens'} onPress={()=>{setPage(1);setMine(!mine);}}/>
      </View>
      <RailTabs colors={colors} items={['Todos',...(journal ? ['Rascunho','Em revisão','Aprovada','Publicada'] : ['A fazer','Em andamento','Concluído'])]}
        value={workLabels[filter as keyof typeof workLabels] ?? 'Todos'}
        change={label=>{setPage(1);setFilter(Object.entries(workLabels).find(([,value])=>value===label)?.[0] ?? '');}}/>
      {!data.value.items.length && <Label colors={colors} muted>Nenhum item encontrado.</Label>}
      {data.value.items.map(entry=><View key={entry.id} style={[styles.card,{borderColor:colors.border}]}>
        <Text style={{color:colors.fg,fontWeight:'800',fontSize:17}}>{entry.title}</Text>
        <Label colors={colors} muted>{[workLabels[entry.status],entry.author_name,dateOf(entry.updated_at)].filter(Boolean).join(' · ')}</Label>
        <Action colors={colors} label="Abrir" onPress={()=>navigate(route({area,item:entry.id}))}/>
      </View>)}
      <View style={styles.wrap}>
        {page>1 && <Action colors={colors} label="Página anterior" onPress={()=>setPage(page-1)}/>}
        {data.value.hasMore && <Action colors={colors} label="Próxima página" onPress={()=>setPage(page+1)}/>}
      </View>
    </>)}
  </Page>;
}
