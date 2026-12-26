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
  if (!r) return page(null);
  const decor = draft || r.decor;
  const color = (s: Slot) => decorAccess(s, decor[s], r)?.swatch || c.surface;
  return page(
    <>
      {text(roomMonthLabel(r.month) + ' · ' + r.rescueCount + ' resgates', true)}
      <View
        accessibilityLabel="Prévia do quarto"
        style={{
          height: 204,
          overflow: 'hidden',
          borderRadius: 22,
          backgroundColor: color('wall'),
          alignItems: 'center',
          justifyContent: 'flex-end',
        }}
      >
        <View
          style={{ position: 'absolute', bottom: 0, width: '100%', height: 56, backgroundColor: '#926851' }}
        />
        <View
          style={{
            width: '74%',
            height: 40,
            borderRadius: 80,
            backgroundColor: color('rug'),
            bottom: 10,
            position: 'absolute',
          }}
        />
        <View
          style={{
            borderWidth: 6,
            borderColor: '#faead9',
            backgroundColor: color('print'),
            width: 67,
            height: 80,
            position: 'absolute',
            top: 20,
            left: '9%',
          }}
        />
        <View
          style={{
            width: 5,
            height: 98,
            backgroundColor: '#402c25',
            position: 'absolute',
            bottom: 34,
            right: '15%',
          }}
        />
        <View
          style={{
            width: 52,
            height: 40,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: color('lamp'),
            position: 'absolute',
            bottom: 116,
            right: '9%',
          }}
        />
        <View
          style={{
            width: 42,
            height: 55,
            borderRadius: 22,
            backgroundColor: color('plant'),
            position: 'absolute',
            bottom: 29,
            left: '14%',
          }}
        />
        <View
          style={{
            width: 52,
            height: 55,
            borderRadius: 30,
            backgroundColor: color('skin'),
            borderTopWidth: 18,
            borderColor: color('hair'),
          }}
        />
        <View
          style={{
            width: 70,
            height: 62,
            borderRadius: 22,
            backgroundColor: color('outfit'),
            marginBottom: 24,
          }}
        />
      </View>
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
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {slots.map((s) => (
              <View key={s}>{btn(slotNames[s], () => S(s), slot === s)}</View>
            ))}
          </View>
          {decorCatalog[slot].map((o) => {
            const a = decorAccess(slot, o.id, r);
            return (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                disabled={busy || !a?.available}
                onPress={() => D({ ...decor, [slot]: o.id })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderWidth: 1,
                  borderRadius: 18,
                  borderColor: decor[slot] === o.id ? c.accent : c.border,
                }}
              >
                <View style={{ width: 25, height: 25, borderRadius: 13, backgroundColor: o.swatch }} />
                <Text style={{ color: c.fg, flex: 1 }}>
                  {o.name}
                  {!a?.available ? ' · ' + (a?.mission?.title || a?.unlockAt + ' resgates') : ''}
                </Text>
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
