import Ionicons from '@expo/vector-icons/Ionicons';
import {Field} from './NativeUI';
import { Alert } from './NativeChrome';
import React, { useState } from 'react';
import { FlatList, View, Text, Pressable } from 'react-native';
import { Image } from 'expo-image';
import * as Picker from 'expo-document-picker';
import { Props, usePage } from './CommunityUI';
import { Action, attach, Label, Page, Status, useResource } from './NativeUI';
import { contentUri } from './pilot-api';
import type { DiscoveryHome, DiscoveryStory, ReadingEntry } from '../lib/discovery/types';
import {
  moderationDate,
  permanentBanAppealEmail,
  PersonalReprimand,
  reprimandLevels,
  reprimandRules,
} from '../lib/moderation/reprimands';
import { departmentGuides } from '../lib/team/roles';
import { agreementTitle, agreementClauses } from '../lib/team/agreement';
export function Home({ colors: c, navigate }: Props) {
  const { page, data: h, btn, card, input, f, post } = usePage<DiscoveryHome>(c, 'Olá!', '/api/discovery');
  const [removed, R] = useState<ReadingEntry>();
  function shelf(title: string, rows: (DiscoveryStory | ReadingEntry)[]) {
    if (!rows?.length) return null;
    return (
      <View key={title} style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '800', color: c.fg }}>
          {title}
        </Text>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          initialNumToRender={4}
          data={rows}
          keyExtractor={(x) => x.id}
          renderItem={({ item: x }) => {
            const reading = 'chapter_id' in x;
            return (
              <View style={{ width: 140, marginRight: 14, gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    navigate(reading ? '/capitulo-publicado/' + x.chapter_id : '/historia/' + x.id)
                  }
                  style={{ gap: 6 }}
                >
                  <Image
                    source={contentUri(x.cover_url)}
                    style={{ width: 140, height: 202, borderRadius: 14, backgroundColor: c.surface }}
                    contentFit={x.cover_orientation === 'landscape' ? 'contain' : 'cover'}
                  />
                  <Text numberOfLines={2} style={{ color: c.fg, fontWeight: '700', fontSize: 16 }}>
                    {x.title}
                  </Text>
                  <Text numberOfLines={2} style={{ color: c.muted }}>
                    {reading
                      ? x.chapter_title + ' · ' + Math.round(x.progress_percent) + '%'
                      : '@' + x.username}
                  </Text>
                  {!reading && !!(x.work_has_ai || x.cover_has_ai || x.has_content_warnings) && (
                    <Text style={{ color: c.accent }}>
                      {[
                        x.work_has_ai ? 'Texto com IA' : '',
                        x.cover_has_ai ? 'Capa com IA' : '',
                        x.has_content_warnings ? 'Avisos de conteúdo' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  )}
                </Pressable>
                {reading &&
                  btn('Retirar', () =>
                    post({ story_id: x.id, hidden: true }, '/api/reading-progress', () => R(x), 'PATCH'),
                  )}
              </View>
            );
          }}
        />
      </View>
    );
  }
  return page(
    <>
      {card(
        'discover',
        h?.user.display_name || h?.user.username || 'Nooklie',
        <>
          {input('q', 'Histórias e autores', false, 100)}
          {btn('Buscar', () => navigate('/explorar?q=' + encodeURIComponent(f.q?.trim() || '')), true)}
          <View style={{ flexWrap: 'wrap', flexDirection: 'row', gap: 6 }}>
            {btn('Biblioteca', () => navigate('/biblioteca'))}
            {btn('Meus fandoms', () => navigate('/preferencias'))}
            {btn('Calendário', () => navigate('/calendario'))}
          </View>
        </>,
      )}
      {removed &&
        btn('Desfazer remoção', () =>
          post({ story_id: removed.id, hidden: false }, '/api/reading-progress', () => R(undefined), 'PATCH'),
        )}
      {h && (
        <>
          {shelf('Continuar lendo', h.continue_reading)}
          {shelf('Dos gêneros que você lê', h.for_you)}
          {shelf('Histórias da semana', h.weekly)}
          {shelf('Mais acessadas', h.most_viewed)}
          {shelf('Mais lidas', h.most_read)}
          {shelf(
            h.favorite_fandoms?.length
              ? 'Novas histórias dos seus fandoms'
              : 'Novas histórias para descobrir',
            h.new_fandom,
          )}
          {shelf('Novas vozes, novos mundos', h.new_voices)}
          {h.events?.map((x) => shelf('Evento · ' + x.title, x.stories))}
        </>
      )}
    </>,
  );
}
export function History({ colors: c }: Props) {
  const { data, page, text, card, input, btn, post, f } = usePage<{ cases: PersonalReprimand[] }>(
    c,
    'Minhas repreensões',
    '/api/moderation/reprimands/mine',
  );
  return page(
    data?.cases.length === 0
      ? text('Sua conta não tem repreensões registradas.')
      : data?.cases.map((x) =>
          card(
            x.id,
            'Nível ' + x.level + ' · ' + reprimandLevels[x.level],
            <>
              {text(reprimandRules[x.rule], true)}
              {text(x.reason)}
              {text('Aplicada em ' + moderationDate(x.applied_at), true)}
              {x.revoked_at
                ? text('Revogada')
                : x.expires_at &&
                  text((x.active ? 'Válida até ' : 'Encerrada em ') + moderationDate(x.expires_at))}
              {!!x.decision_reason && text(x.decision_reason)}
              {x.appeal_status
                ? text(
                    {
                      pending: 'Recurso enviado e aguardando análise.',
                      upheld: 'A medida foi mantida.',
                      revoked: 'A medida foi revogada.',
                    }[x.appeal_status],
                  )
                : !x.revoked_at &&
                  x.level >= 2 &&
                  (x.level === 5 && x.appeal_until ? (
                    <>
                      {x.delete_at && text('Exclusão marcada para ' + moderationDate(x.delete_at))}
                      {text(
                        Date.parse(x.appeal_until) > Date.now()
                          ? 'Envie seu recurso até ' +
                              moderationDate(x.appeal_until) +
                              ' para ' +
                              permanentBanAppealEmail
                          : 'Prazo encerrado.',
                      )}
                    </>
                  ) : (
                    <>
                      {input(x.id, 'Explique por que a medida deve ser revista', true, 2000)}
                      {btn(
                        'Enviar recurso',
                        () => post({ id: x.id, reason: f[x.id] }),
                        true,
                        (f[x.id]?.trim().length || 0) < 10,
                      )}
                    </>
                  ))}
            </>,
          ),
        ),
  );
}
export function Team({ colors: c, navigate }: Props) {
  const {page,btn,text}=usePage(c,'Guia de cargos',null);
  const [search,setSearch]=useState('');
  const [open,toggle]=useState<string>();
  const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const roles=Object.entries(departmentGuides).map(([key,body])=>({
    key,body,title:key.replaceAll('-',' ').replace(/^./,x=>x.toUpperCase()).replace('Moderacao','Moderação').replace('Politicas','Políticas').replace('nooklie','Nooklie')
  })).filter(r=>normalize(r.title+' '+r.body).includes(normalize(search.trim())));
  return page(<>
    <Field colors={c} accessibilityLabel="Buscar cargo" placeholder="Buscar cargo ou atividade" value={search} onChangeText={setSearch}/>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
      {text(roles.length===1?'1 cargo':roles.length+' cargos',true)}
      {btn('Ver vagas',()=>navigate('/oportunidades'))}
    </View>
    {!roles.length && text('Nenhum cargo encontrado.')}
    {roles.map(({key,title,body})=>{
      const active=open===key;
      return <View key={key} style={{borderBottomWidth:0.6,borderColor:c.border,paddingBottom:10,gap:8}}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:active}} onPress={()=>toggle(active?undefined:key)}
          style={{flexDirection:'row',gap:12,minHeight:48,alignItems:'center'}}>
          <View style={{backgroundColor:c.surface,borderRadius:14,padding:10}}>
            <Ionicons name={/Modera/.test(title)?'shield-checkmark-outline':/Design/.test(title)?'color-palette-outline':/Suporte/.test(title)?'headset-outline':/editorial|Leitura/.test(title)?'book-outline':'people-outline'} size={21} color={c.accent}/>
          </View>
          <Text style={{flex:1,color:c.fg,fontFamily:'nkoutfit',fontSize:17}}>{title}</Text>
          <Ionicons name={active?'chevron-up':'chevron-down'} color={c.muted} size={18}/>
        </Pressable>
        {active && text(body)}
      </View>
    })}
  </>);
}
export function Agreement({ colors: c }: Props) {
  const { page, card, text } = usePage(c, 'Exemplo do acordo de nomeação', null);
  return page(
    <>
      {text(agreementTitle)}
      {agreementClauses.map((x) => card(x.title, x.title, text(x.text)))}
    </>,
  );
}
export function Donations({ colors: c }: Props) {
  const {
    page,
    data: d,
    btn,
    text,
    post,
  } = usePage<{ supporter: boolean; receipt?: { status: 'pending' | 'approved' | 'rejected' } }>(
    c,
    'Doação voluntária',
    '/api/doacoes/comprovante',
  );
  const [file, F] = useState<Picker.DocumentPickerAsset>();
  async function choose() {
    try {
      const r = await Picker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        copyToCacheDirectory: true,
      });
      if (r.canceled) return;
      const a = r.assets[0];
      if ((a.size || 0) > 5 * 1024 * 1024) {
        Alert.alert('Escolha um arquivo de até 5 MB.');
        return;
      }
      F(a);
    } catch {
      Alert.alert('Não foi possível abrir o arquivo.');
    }
  }
  return page(
    <>
      {text('Comprovante de doação')}
      {d?.supporter
        ? text('Selo de apoiador ativo.')
        : d && (
            <>
              {d.receipt &&
                text(
                  {
                    pending: 'Comprovante em análise.',
                    approved: 'Comprovante aprovado.',
                    rejected: 'Comprovante recusado.',
                  }[d.receipt.status],
                )}
              {(!d.receipt || d.receipt.status === 'rejected') && (
                <>
                  {text(
                    'Se você já fez uma doação, envie seu comprovante em PDF, JPG, PNG ou WebP de até 5 MB.',
                    true,
                  )}
                  {btn('Escolher arquivo', choose)}
                  {file && (
                    <>
                      {text(file.name)}
                      {btn(
                        'Enviar comprovante',
                        () => {
                          const form = new FormData();
                          attach(form, 'receipt', {
                            uri: file.uri,
                            fileName: file.name,
                            mimeType: file.mimeType,
                          });
                          void post(form, undefined, () => F(undefined));
                        },
                        true,
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
    </>,
  );
}
export function Guides({ colors: c, navigate }: Props) {
  const { page, btn, input, f, post, text } = usePage(c, 'Novo guia de ajuda', null);
  const [saved, S] = useState(false);
  function save(action: 'save' | 'publish') {
    void post(
      { kind: 'guide', action, revision: 0, title: f.title, category: f.category || '', draft: f.draft },
      '/api/team/documents',
      () => S(true),
    );
  }
  return page(
    saved ? (
      <>
        {text('Guia registrado na Central da Equipe.')}
        {btn('Voltar à central', () => navigate('/equipe/central'))}
      </>
    ) : (
      <>
        {input('title', 'Título', false, 160)}
        {input('category', 'Categoria', false, 80)}
        {input('draft', 'Conteúdo do guia', true, 50000)}
        {btn('Salvar rascunho', () => save('save'), false, !f.title?.trim())}
        {btn(
          'Publicar guia',
          () =>
            Alert.alert('Publicar este guia?', f.title, [
              { text: 'Cancelar' },
              { text: 'Publicar', onPress: () => save('publish') },
            ]),
          true,
          !f.title?.trim() || !f.draft?.trim(),
        )}
      </>
    ),
  );
}
