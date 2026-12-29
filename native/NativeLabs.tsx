import Ionicons from '@expo/vector-icons/Ionicons';
import {RailTabs} from './NativeUI';
import {LinearGradient} from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Share, View, Text, Pressable } from 'react-native';
import { Props, usePage } from './CommunityUI';
import {
  experiments,
  labPaths,
  LabState,
  HiddenStory,
  Letter,
  Collection,
  collectibles,
  StudioDocument,
  StudioCard,
  cardKinds,
  suggestionStatuses,
  Suggestion,
} from '../lib/community/nooklie-labs';
import {
  decorAccess,
  decorCatalog,
  missions,
  RoomState,
  slotNames,
  slots,
  Slot,
  Decor,
  roomMonthLabel,
} from '../lib/community/nookroom';
const enc = encodeURIComponent;
type LabsData = Partial<LabState & Collection> & {
  stories?: HiddenStory[];
  letters?: Letter[];
  receive?: boolean;
  recipients?: { id: string; username: string }[];
  documents?: StudioDocument[];
  cards?: StudioCard[];
  suggestions?: Suggestion[];
  more?: boolean;
};
export function Labs({ colors: c, navigate, id, query }: Props) {
  const document = query('document'),
    [index, I] = useState(0);
  const key = (Object.keys(labPaths) as (keyof typeof labPaths)[]).find((k) => labPaths[k] === id);
  const view = key || (id === 'sugestoes' ? 'suggestions' : 'state');
  const {
    page,
    data: d,
    btn,
    card,
    text,
    f,
    input,
    pick,
    set,
    post,
  } = usePage<LabsData>(
    c,
    key ? experiments[key].title : id === 'sugestoes' ? 'Central de Sugestões' : 'Nooklie Labs',
    '/api/labs?view=' + view + '&page=' + index + (document ? '&document=' + enc(document) : ''),
  );
  const people = Object.fromEntries(
    (d?.cards || []).filter((x) => x.kind === 'character').map((x) => [x.id, x.title]),
  );
  return page(
    <>
      {!id && btn('Central de Sugestões', () => navigate('/labs/sugestoes'), true)}
      {d?.experiments?.map((x) =>
        card(
          x.experiment,
          experiments[x.experiment].title,
          <>
            {text(experiments[x.experiment].description, true)}
            {!!x.enabled && btn('Abrir', () => navigate('/labs/' + labPaths[x.experiment]), true)}
            {btn(
              x.enabled ? 'Desativar' : 'Ativar teste',
              () => post({ action: 'choose', experiment: x.experiment, enabled: !x.enabled }),
              false,
              !d.pilot && !x.released,
            )}
          </>,
        ),
      )}
      {view === 'suggestions' && (
        <>
          {input('title', 'Título')}
          {input('body', 'Descreva a sua ideia', true, 2000)}
          {btn(
            'Enviar sugestão',
            () =>
              post({ action: 'suggest', title: f.title, body: f.body }, undefined, () => {
                set('title', '');
                set('body', '');
              }),
            true,
            !f.title || !f.body,
          )}
          {d?.suggestions?.map((x) =>
            card(
              x.id,
              x.title,
              <>
                {text(suggestionStatuses[x.status], true)}
                {text(x.body)}
                {btn((x.voted ? 'Retirar voto' : 'Votar') + ' · ' + x.votes, () =>
                  post({ action: 'vote', id: x.id, enabled: !x.voted }),
                )}
              </>,
            ),
          )}
          {index > 0 && btn('Anterior', () => I(index - 1))}
          {d?.more && btn('Próxima', () => I(index + 1))}
        </>
      )}
      {d?.stories?.map((x) =>
        card(
          x.id,
          x.title,
          <>
            {text('@' + x.username)}
            {btn('Ver história', () => navigate('/historia/' + enc(x.id)), true)}
          </>,
        ),
      )}
      {view === 'collection' &&
        d &&
        Object.entries(collectibles).map(([k, x]) =>
          card(
            k,
            x.name,
            <>
              {text(x.kind, true)}
              {text(d.owned?.includes(k) ? 'Desbloqueado' : x.goal)}
              {d.owned?.includes(k) &&
                (k === 'ring' || k === 'sky') &&
                btn((k === 'ring' ? d.frame : d.background) ? 'Remover do perfil' : 'Usar no perfil', () =>
                  post({
                    action: 'appearance',
                    kind: k === 'ring' ? 'frame' : 'background',
                    enabled: !(k === 'ring' ? d.frame : d.background),
                  }),
                )}
            </>,
          ),
        )}
      {d?.letters && (
        <>
          {btn(d.receive ? 'Pausar recebimento' : 'Receber cartas', () =>
            post({ action: 'receive', enabled: !d.receive }),
          )}
          {!!d.recipients?.length &&
            card(
              'letter',
              'Nova carta',
              <>
                {pick('thread', Object.fromEntries(d.recipients.map((r) => [r.id, '@' + r.username])))}
                {input('body', 'Escreva sua carta', true, 2500)}
                {btn(
                  'Enviar carta',
                  () =>
                    post(
                      {
                        action: 'letter',
                        thread: f.thread,
                        body: f.body,
                        paper: 'linen',
                        seal: 'cloud',
                        envelope: 'classic',
                      },
                      undefined,
                      () => set('body', ''),
                    ),
                  true,
                  !f.thread || !f.body,
                )}
              </>,
            )}
          {d.letters.map((x) =>
            card(
              x.id,
              (x.outgoing ? 'Para @' : 'De @') + x.username,
              <>
                {text(x.body)}
                {btn('Abrir conversa', () => navigate('/chat?thread=' + enc(x.thread_id)))}
              </>,
            ),
          )}
        </>
      )}
      {d?.documents?.map((x) => (
        <View key={x.id}>{btn(x.title, () => navigate('/labs/nookstudio?document=' + enc(x.id)))}</View>
      ))}
      {d?.documents?.length === 0 && btn('Criar no NookDocs', () => navigate('/nookdocs'))}
      {d?.cards && (
        <>
          {card(
            'new',
            'Nova ficha',
            <>
              {pick('kind', cardKinds, 'character')}
              {input('title', 'Título', false, 100)}
              {input('body', 'Anotações', true, 2500)}
              {f.kind === 'event' && input('date', 'AAAA-MM-DD')}
              {f.kind === 'inspiration' && input('image', 'URL da imagem')}
              {f.kind === 'relationship' && (
                <>
                  {text('Origem')}
                  {pick('source', people)}
                  {text('Destino')}
                  {pick('target', people)}
                  {pick('relation', { parent: 'Parentesco direto', other: 'Outra relação' }, 'other')}
                </>
              )}
              {btn(
                'Salvar ficha',
                () =>
                  post(
                    {
                      action: 'card',
                      document,
                      kind: f.kind || 'character',
                      revision: 0,
                      relation: f.relation || 'other',
                      ...f,
                      body: f.body || '',
                    },
                    undefined,
                    () => {
                      set('title', '');
                      set('body', '');
                    },
                  ),
                true,
                !f.title,
              )}
            </>,
          )}
          {d.cards.map((x) =>
            card(
              x.id,
              x.title,
              <>
                {text(cardKinds[x.kind], true)}
                {!!x.event_date && text(x.event_date)}
                {!!x.source_id && !!x.target_id && text(people[x.source_id] + ' → ' + people[x.target_id])}
                {text(x.body)}
                {!!x.image && text(x.image)}
              </>,
            ),
          )}
        </>
      )}
    </>,
  );
}
export function Room({ colors: c, navigate, id, query }: Props) {
  const [draft, D] = useState<Decor>(),
    [slot, S] = useState<Slot>('wall');
  const { page, data, card, text, btn, post, pick, f, busy } = usePage<{ room: RoomState }>(
    c,
    'NookRoom',
    id === 'convite' ? null : '/api/nookroom',
  );
  if (id === 'convite')
    return page(
      btn(
        'Confirmar visita',
        () => post({ action: 'visit', token: query('codigo') }, '/api/nookroom', () => navigate('/nookroom')),
        true,
        !query('codigo'),
      ),
    );
  const r = data?.room;
  const decor = draft ?? r?.decor;
  const swatches = React.useMemo(() => {
    if (!r || !decor) return {};
    return Object.fromEntries(slots.map(slot => [slot, decorAccess(slot, decor[slot], r)?.swatch]));
  }, [r, decor]);
  const options = React.useMemo(() => r ? decorCatalog[slot].map(item => ({
    item, access: decorAccess(slot, item.id, r),
  })) : [], [r, slot]);
  if (!r || !decor) return page(null);
  return page(
    <>
      {text(roomMonthLabel(r.month) + ' · ' + r.rescueCount + ' resgates', true)}
      {f.tab!=='goals'&&<View pointerEvents="none"><Bedroom swatches={swatches} fallback={c.surface}/></View>}
      {pick('tab', { room: 'Decorar', goals: 'Missões' }, 'room')}
      {f.tab === 'goals' ? (
        missions.map((m) =>
          card(
            m.id,
            m.title,
            <>
              {text(m.description)}
              {text(r.progress[m.id] + ' / ' + m.goal, true)}
              {m.href && btn('Ir para a missão', () => navigate(m.href!))}
              {btn(
                r.claimed.includes(m.id) ? 'Resgatado' : 'Resgatar',
                () => post({ action: 'claim', month: r.month, mission: m.id }),
                true,
                r.claimed.includes(m.id) || r.progress[m.id] < m.goal || !!draft,
              )}
            </>,
          ),
        )
      ) : (
        <>
          <RailTabs colors={c} items={slots.map(s=>slotNames[s])} value={slotNames[slot]}
            change={name=>{const next=slots.find(s=>slotNames[s]===name);if(next)S(next)}}/>
          {options.map(({item: o, access: a}) => {
            return (
              <Pressable
                key={slot+o.id}
                accessibilityRole="button"
                accessibilityState={{selected:decor[slot]===o.id,disabled:busy||!a?.available}}
                disabled={busy || !a?.available}
                onPress={() => D({ ...decor, [slot]: o.id })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderWidth: 1,
                  borderRadius: 18,
                  backgroundColor:decor[slot]===o.id?c.surface:c.bg,
                  borderColor: decor[slot] === o.id ? c.accent : c.border,
                }}
              >
                <View style={{ width: 25, height: 25, borderRadius: 13, backgroundColor: o.swatch }} />
                <Text style={{ color: c.fg, flex: 1 }}>
                  {o.name}
                  {!a?.available ? ' · ' + (a?.mission?.title || a?.unlockAt + ' resgates') : ''}
                </Text>
                {decor[slot]===o.id?<Ionicons name="checkmark-circle" color={c.accent} size={22}/>:!a?.available?<Ionicons name="lock-closed-outline" color={c.muted} size={18}/>:null}
              </Pressable>
            );
          })}
          {btn(
            'Salvar quarto',
            () => post({ action: 'save', revision: r.revision, decor }, undefined, () => D(undefined)),
            true,
            !draft,
          )}
        </>
      )}
      {btn(
        'Compartilhar convite',
        () =>
          void Share.share({
            message: 'https://nooklie.app/nookroom/convite?codigo=' + enc(r.invitation),
          }).catch(() => {}),
      )}
    </>,
  );
}


const Bedroom=React.memo(function Bedroom({swatches,fallback}:{swatches:Partial<Record<Slot,string>>;fallback:string}){
  const color = (slot:Slot) => swatches[slot] ?? fallback;
  const skin=color('skin'),hair=color('hair'),cloth=color('outfit');
  return <LinearGradient accessible accessibilityLabel="Prévia do quarto" colors={[color('wall'),color('wall'),'#402738']} style={{height:224,borderRadius:22,overflow:'hidden',alignItems:'center'}}>
    <View style={{position:'absolute',bottom:0,width:'100%',height:70,backgroundColor:'#89584c',borderTopWidth:6,borderColor:'#edc7a4'}}>
      {[15,36,59].map(top=><View key={top} style={{position:'absolute',top,width:'100%',height:1,backgroundColor:'#593c394d'}}/>)}
    </View>
    <View style={{position:'absolute',bottom:8,width:'78%',height:54,borderRadius:100,backgroundColor:color('rug'),padding:5}}>
      <View style={{flex:1,borderRadius:90,borderWidth:2,borderColor:'#ffffff66'}}/>
    </View>
    <LinearGradient colors={['#373761','#c387ab']} style={{position:'absolute',left:'7%',top:20,width:'22%',height:84,borderRadius:9,borderWidth:5,borderColor:'#ffe3bc'}}>
      <Ionicons name="moon" color="#ffebb4" size={19} style={{margin:6}}/>
      <View style={{position:'absolute',left:'48%',width:4,height:'100%',backgroundColor:'#ffe3bc'}}/>
      <View style={{position:'absolute',top:34,width:'100%',height:4,backgroundColor:'#ffe3bc'}}/>
    </LinearGradient>
    <View style={{position:'absolute',right:'19%',top:18,padding:6,borderWidth:4,borderColor:'#ffe8cd',backgroundColor:color('print'),transform:[{rotate:'4deg'}]}}>
      <Ionicons name="planet-outline" size={26} color="#fff3db"/>
    </View>
    <View style={{position:'absolute',right:'4%',bottom:42,alignItems:'center'}}>
      <View style={{position:'absolute',top:-23,width:104,height:104,borderRadius:52,backgroundColor:color('lamp'),opacity:.24}}/>
      <View style={{width:48,height:38,borderTopLeftRadius:26,borderTopRightRadius:26,backgroundColor:color('lamp'),borderBottomWidth:4,borderColor:'#ffe8a7'}}/>
      <View style={{height:68,width:5,backgroundColor:'#482e39'}}/><View style={{width:36,height:6,borderRadius:5,backgroundColor:'#482e39'}}/>
    </View>
    <View style={{position:'absolute',bottom:53,left:'8%',alignItems:'center'}}>
      <View style={{width:56,height:58,backgroundColor:'#644135',padding:5,gap:5}}>
        {[0,1].map(row=><View key={row} style={{flex:1,flexDirection:'row',gap:2,alignItems:'flex-end',backgroundColor:'#422f30'}}>
          {['#e59a88','#f7c884','#87aa97','#b792ba','#eeceab'].map((backgroundColor,i)=><View key={i} style={{width:7,height:15+(i+row)%3*3,backgroundColor,borderBottomWidth:3,borderColor:'#fff4'}}/>)}
        </View>)}
      </View>
    </View>
    <View style={{position:'absolute',bottom:25,left:'19%',alignItems:'center'}}>
      {[-42,0,42].map((a,i)=><View key={a} style={{position:'absolute',bottom:20,left:i*12-5,width:17,height:i===1?44:32,borderRadius:15,backgroundColor:color('plant'),transform:[{rotate:a+'deg'}]}}/>)}
      <View style={{width:32,height:27,backgroundColor:'#d17e68',borderTopWidth:6,borderColor:'#ffb48a',borderRadius:8}}/>
    </View>
    <View style={{position:'absolute',bottom:31,alignItems:'center'}}>
      <View style={{width:94,height:58,backgroundColor:cloth,borderRadius:29,borderBottomWidth:8,borderColor:'#0002'}}/>
      <View style={{position:'absolute',bottom:48,width:78,height:78,borderRadius:38,backgroundColor:hair,alignItems:'center'}}>
        <View style={{marginTop:19,width:68,height:57,borderRadius:29,backgroundColor:skin,alignItems:'center'}}>
          <View style={{flexDirection:'row',gap:23,marginTop:21}}>{[0,1].map(i=><View key={i} style={{width:6,height:9,backgroundColor:'#331f29',borderRadius:4}}/>)}</View>
          <View style={{width:11,height:6,borderBottomWidth:2,borderColor:'#602f37',borderRadius:6}}/>
        </View>
        <View style={{position:'absolute',left:4,top:10,width:44,height:22,backgroundColor:hair,borderRadius:20,transform:[{rotate:'-24deg'}]}}/>
        <Ionicons name="star" color="#ffdf8a" size={15} style={{position:'absolute',right:6,top:14}}/>
      </View>
      <Ionicons name="book" color="#47527a" size={56} style={{position:'absolute',bottom:-4}}/>
      {['left','right'].map(side=><View key={side} style={{position:'absolute',bottom:12,left:side==='left'?12:66,width:16,height:16,borderRadius:9,backgroundColor:skin}}/>)}
    </View>
  </LinearGradient>
});
