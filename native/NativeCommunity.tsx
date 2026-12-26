import { Alert } from './NativeChrome';
import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { Account, Avatar, dateOf, nameOf, NativeVideo } from './NativeUI';
import { Props, usePage } from './CommunityUI';
import { plainText } from './NativeExtras';
import { serviceCategories, serviceStates } from '../lib/community/options';
import { roomLabels, Room, RoomDetails, Message, Person } from '../lib/community/entre-nooks';
const enc = encodeURIComponent;
export function Requests({ colors: c, navigate }: Props) {
  const { page, data, card, text, btn, post } = usePage<{
    requests: { requester_id: string; profile: Account }[];
  }>(c, 'Solicitações de seguidores', '/api/follows/requests');
  return page(
    data?.requests.length === 0
      ? text('Nenhuma solicitação pendente.')
      : data?.requests.map(({ profile: p, requester_id: id }) =>
          card(
            id,
            nameOf(p),
            <>
              <Avatar colors={c} person={p} />
              {p?.username && btn('@' + p.username, () => navigate('/perfil/' + enc(p.username!)))}
              {['accept', 'deny'].map((a) => (
                <View key={a}>
                  {btn(
                    a === 'accept' ? 'Aceitar' : 'Negar',
                    () => post({ requester_id: id, action: a }, undefined, undefined, 'PATCH'),
                    a === 'accept',
                  )}
                </View>
              ))}
            </>,
          ),
        ),
  );
}
export function Invites({ colors: c, navigate }: Props) {
  const {
    page,
    data: d,
    btn,
    text,
    post,
  } = usePage<{
    username: string;
    is_private: boolean;
    participating: boolean;
    registrations: number;
    readers: { username: string; created_at: string }[];
  }>(c, 'Convites de autores', '/api/author-invites');
  return page(
    d && (
      <>
        {d.is_private ? (
          text('Seu perfil precisa ser público para receber leitores pelo convite.')
        ) : d.participating ? (
          <>
            {text(d.registrations + ' cadastros')}
            {btn(
              'Compartilhar convite',
              () =>
                void Share.share({ message: 'https://nooklie.app/convite/' + enc(d.username) }).catch(
                  () => {},
                ),
              true,
            )}
            {d.readers.map((p) => (
              <View key={p.username}>
                {btn('@' + p.username + ' · ' + dateOf(p.created_at), () =>
                  navigate('/perfil/' + enc(p.username)),
                )}
              </View>
            ))}
          </>
        ) : (
          btn('Participar', () => post({}), true)
        )}
      </>
    ),
  );
}
export function Join({ colors: c, navigate, id }: Props) {
  const { page, data, btn, post } = usePage<{ group: { name: string } }>(
    c,
    'Convite de grupo',
    '/api/chat/groups/join?token=' + enc(id || ''),
  );
  return page(
    data &&
      btn(
        'Entrar em ' + data.group.name,
        () =>
          post<{ thread_id: string }>({ token: id }, undefined, (r) =>
            navigate('/chat?thread=' + enc(r.thread_id)),
          ),
        true,
      ),
  );
}
export function Support({ colors: c }: Props) {
  const { page, data, card, btn, text, input, pick, f, set, post } = usePage<{
    tickets: {
      id: string;
      subject: string;
      details: string;
      response: string;
      status: string;
      created_at: string;
    }[];
  }>(c, 'Ouvidoria', '/api/support');
  const states: Record<string, string> = {
    pending: 'Recebido',
    in_review: 'Em análise',
    resolved: 'Respondido',
    dismissed: 'Encerrado',
  };
  return page(
    <>
      {card(
        'new',
        'Novo relato',
        <>
          {pick(
            'category',
            {
              help: 'Preciso de ajuda',
              feedback: 'Sugestão ou opinião',
              safety: 'Denúncia',
              bug: 'Aviso de bug',
              appeal: 'Revisão de uma decisão',
            },
            'help',
          )}
          {input('subject', 'Assunto')}
          {input('details', 'Detalhes', true, 5000)}
          {input('target', '@username (opcional)')}
          {btn(
            'Enviar relato',
            () => {
              const form = new FormData();
              form.append('target_username', (f.target || '').trim().replace(/^@/, '').toLowerCase());
              form.append('category', f.category || 'help');
              for (const k of ['subject', 'details', 'target']) form.append(k, f[k] || '');
              void post(form, undefined, () => ['subject', 'details', 'target'].forEach((k) => set(k, '')));
            },
            true,
            !f.subject?.trim() || !f.details?.trim(),
          )}
        </>,
      )}
      {data?.tickets.map((t) =>
        card(
          t.id,
          t.subject,
          <>
            {text(dateOf(t.created_at) + ' · ' + (states[t.status] || t.status), true)}
            {text(t.details)}
            {!!t.response && text(t.response)}
          </>,
        ),
      )}
    </>,
  );
}
type Character = {
  id: string;
  name: string;
  universe: string;
  biography: string;
  approved_at: string;
  source_url: string;
};
export function Characters({ colors: c, navigate, id }: Props) {
  const [term, search] = useState('');
  const {
    page,
    data: d,
    card,
    btn,
    text,
    input,
    f,
    post,
  } = usePage<{ favorites: Character[]; characters: Character[] }>(
    c,
    'Personagens favoritos',
    '/api/characters?' + (id ? 'id=' + enc(id) : 'q=' + enc(term)),
  );
  const favorite = d?.favorites.some((x) => x.id === id);
  const row = (x: Character) =>
    card(
      x.id,
      x.name,
      <>
        {text(x.universe, true)}
        {id ? (
          <>
            {text(x.biography)}
            {!!x.source_url && text(x.source_url, true)}
            {!!x.approved_at &&
              btn(
                favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos',
                () => post({ action: 'favorite', id, enabled: !favorite }),
                true,
              )}
          </>
        ) : (
          btn('Ver personagem', () => navigate('/personagens/' + enc(x.id)))
        )}
      </>,
    );
  const x = d?.characters[0] ?? d?.favorites.find((a) => a.id === id);
  return page(
    id ? (
      x && row(x)
    ) : (
      <>
        {input('q', 'Buscar personagem', false, 100)}
        {btn('Buscar', () => search(f.q || ''), true)}
        {!term && d?.favorites.map(row)}
        {text('Catálogo')}
        {d?.characters.map(row)}
        {d && !d.characters.length && text('Nenhum personagem encontrado.')}
        {card(
          'suggest',
          'Sugerir personagem',
          <>
            {input('name', 'Nome')}
            {input('universe', 'Universo')}
            {input('biography', 'Biografia', true, 4000)}
            {input('source_url', 'Link da fonte')}
            {btn(
              'Enviar para revisão',
              () => post({ ...f, action: 'submit' }),
              true,
              !f.name || !f.biography,
            )}
          </>,
        )}
      </>
    ),
  );
}
type Invite = {
  id: string;
  title: string;
  story_title: string;
  owner: boolean;
  reader_name: string;
  author_name: string;
  accepted_at: string;
};
type Draft = {
  story_title: string;
  title: string;
  body: string;
  accepted: boolean;
  owner: boolean;
  notes: { id: string; excerpt: string; body: string }[];
};
export function Beta({ colors: c, navigate, query }: Props) {
  const id = query('invite');
  const {
    page,
    data: d,
    text,
    input,
    btn,
    card,
    f,
    set,
    post,
  } = usePage<{ invites?: Invite[]; draft?: Draft }>(
    c,
    'Leitura beta',
    '/api/beta-reading' + (id ? '?invite=' + enc(id) : ''),
  );
  const a = d?.draft;
  return page(
    <>
      {d?.invites?.length === 0 && text('Você ainda não tem convites de leitura beta.')}
      {d?.invites?.map((i) =>
        card(
          i.id,
          i.story_title,
          <>
            {text(i.title + ' · ' + (i.owner ? i.reader_name : i.author_name))}
            {!i.owner && !i.accepted_at
              ? btn('Aceitar convite', () => post({ action: 'accept', invite_id: i.id }), true)
              : btn('Abrir capítulo', () => navigate('/leitura-beta?invite=' + enc(i.id)))}
            {i.owner &&
              btn('Revogar convite', () =>
                Alert.alert('Revogar este convite?', i.title, [
                  { text: 'Cancelar' },
                  { text: 'Revogar', onPress: () => void post({ action: 'revoke', invite_id: i.id }) },
                ]),
              )}
          </>,
        ),
      )}
      {a && (
        <>
          {card('draft', a.title, text(plainText(a.body || '')))}
          {a.notes?.map((n) => card(n.id, n.excerpt, text(n.body)))}
          {!a.owner && a.accepted && (
            <>
              {input('excerpt', 'Trecho')}
              {input('body', 'Comentário', true, 2000)}
              {btn(
                'Enviar comentário',
                () =>
                  post({ action: 'note', invite_id: id, ...f }, undefined, () => {
                    set('body', '');
                    set('excerpt', '');
                  }),
                true,
                !f.body,
              )}
            </>
          )}
        </>
      )}
    </>,
  );
}
type Provider = Account & {
  profile_id: string;
  headline: string;
  bio: string;
  categories: (keyof typeof serviceCategories)[];
  availability: keyof typeof serviceStates;
};
type Request = {
  id: string;
  title: string;
  brief: string;
  incoming: number;
  status: string;
  provider_username: string;
  requester_username: string;
};
export function Services({ colors: c, navigate }: Props) {
  const {
    page,
    data: d,
    text,
    input,
    btn,
    card,
    pick,
    f,
    post,
  } = usePage<{ providers: Provider[]; requests: Request[]; viewer: string }>(
    c,
    'Designers e serviços',
    '/api/services',
  );
  return page(
    <>
      {btn('Leitura beta', () => navigate('/leitura-beta'))}
      {pick('tab', { p: 'Profissionais', r: 'Pedidos' }, 'p')}
      {f.tab === 'r'
        ? d?.requests.map((r) =>
            card(
              r.id,
              r.title,
              <>
                {text(
                  '@' + (r.incoming ? r.requester_username : r.provider_username) + ' · ' + r.status,
                  true,
                )}
                {text(r.brief)}
                {Object.entries(
                  r.status === 'pending'
                    ? r.incoming
                      ? { accepted: 'Aceitar', declined: 'Recusar' }
                      : { cancelled: 'Cancelar pedido' }
                    : r.status === 'accepted' && r.incoming
                      ? { completed: 'Concluir' }
                      : {},
                ).map(([status, label]) => (
                  <View key={status}>{btn(label, () => post({ action: 'status', id: r.id, status }))}</View>
                ))}
              </>,
            ),
          )
        : d?.providers.map((p) =>
            card(
              p.profile_id,
              nameOf(p),
              <>
                <Avatar colors={c} person={p} />
                {text(p.headline)}
                {text(p.bio, true)}
                {text(serviceStates[p.availability])}
                {btn('Ver perfil', () => navigate('/perfil/' + enc(p.username || '')))}
                {p.availability !== 'closed' && p.profile_id !== d.viewer && (
                  <>
                    {pick(
                      p.profile_id,
                      Object.fromEntries(p.categories.map((k) => [k, serviceCategories[k]])),
                    )}
                    {!!f[p.profile_id] && (
                      <>
                        {input(p.profile_id + 't', 'Título')}
                        {input(p.profile_id + 'b', 'Descreva seu pedido', true, 3000)}
                        {btn(
                          'Enviar pedido',
                          () =>
                            post({
                              action: 'request',
                              provider: p.profile_id,
                              category: f[p.profile_id],
                              title: f[p.profile_id + 't'],
                              brief: f[p.profile_id + 'b'],
                            }),
                          true,
                          !f[p.profile_id + 't'] || !f[p.profile_id + 'b'],
                        )}
                      </>
                    )}
                  </>
                )}
              </>,
            ),
          )}
    </>,
  );
}
type Job = {
  id: string;
  title: string;
  description: string;
  requirements: string;
  openings: number;
  closes_at: string;
  questions: { id: string; prompt: string; required?: boolean }[];
};
type Application = { id: string; opportunity_id: string; status: string; opportunity?: { title: string } };
export function Jobs({ colors: c, navigate, query }: Props) {
  const mine = query('minhas') === '1';
  const {
    page,
    data: d,
    card,
    btn,
    text,
    f,
    input,
    post,
  } = usePage<{ opportunities?: Job[]; applications?: Application[] }>(
    c,
    'Oportunidades',
    mine ? '/api/applications/mine' : '/api/opportunities',
  );
  const status: Record<string, string> = {
    submitted: 'Enviada',
    in_review: 'Em análise',
    approved: 'Aprovada',
    rejected: 'Recusada',
    cancelled: 'Cancelada',
  };
  return page(
    <>
      {btn(mine ? 'Ver vagas' : 'Minhas candidaturas', () =>
        navigate(mine ? '/oportunidades' : '/oportunidades?minhas=1'),
      )}
      {d?.opportunities?.length === 0 && text('Nenhuma vaga aberta.')}
      {d?.applications?.length === 0 && text('Nenhuma candidatura encontrada.')}
      {d?.applications?.map((a) =>
        card(a.id, a.opportunity?.title || 'Candidatura', text(status[a.status] || a.status)),
      )}
      {d?.opportunities?.map((j) =>
        card(
          j.id,
          j.title,
          <>
            {text(j.openings + ' vaga(s) · até ' + dateOf(j.closes_at), true)}
            {text(j.description)}
            {text(j.requirements)}
            {j.questions.map((q) => (
              <View key={q.id}>
                {text(q.prompt)}
                {input(j.id + q.id, 'Sua resposta', true, 3000)}
              </View>
            ))}
            {btn(
              'Enviar candidatura',
              () =>
                Alert.alert('Enviar candidatura?', j.title, [
                  { text: 'Cancelar' },
                  {
                    text: 'Enviar',
                    onPress: () =>
                      void post(
                        {
                          opportunity_id: j.id,
                          answers: Object.fromEntries(j.questions.map((q) => [q.id, f[j.id + q.id] || ''])),
                        },
                        undefined,
                        () => navigate('/oportunidades?minhas=1'),
                      ),
                  },
                ]),
              true,
              j.questions.some((q) => q.required && !f[j.id + q.id]?.trim()),
            )}
          </>,
        ),
      )}
    </>,
  );
}
type Challenge = {
  id: string;
  title: string;
  kind: string;
  author: string;
  prompt: string;
  assigned?: string;
  joined: number;
  incoming: number;
  declined: number;
  registration_until: string;
  due_at: string;
  entry_release_at: string;
  submissions: { id: string; title: string }[];
};
export function Challenges({ colors: c, navigate, query }: Props) {
  const id = query('id');
  const {
    page,
    data: d,
    card,
    btn,
    text,
    input,
    f,
    post,
  } = usePage<{ challenges: Challenge[] }>(
    c,
    'Desafios de escrita',
    '/api/writing-challenges' + (id ? '?id=' + enc(id) : ''),
  );
  return page(
    d?.challenges.length === 0
      ? text('Nenhum desafio disponível.')
      : d?.challenges.map((x) => {
          const open = Date.parse(x.registration_until) > Date.now(),
            direct = x.kind === 'direct';
          return card(
            x.id,
            x.title,
            <>
              {text('@' + x.author + ' · Entrega até ' + dateOf(x.due_at), true)}
              {text(x.prompt)}
              {!!x.assigned && text('Você tirou @' + x.assigned)}
              {open && !x.joined && (!direct || (!!x.incoming && !x.declined)) && (
                <>
                  {btn(
                    direct ? 'Aceitar desafio' : 'Inscrever-se',
                    () => post({ action: 'join', id: x.id }),
                    true,
                  )}
                  {direct && btn('Recusar', () => post({ action: 'decline', id: x.id }))}
                </>
              )}
              {!!x.joined &&
                Date.parse(x.due_at) > Date.now() &&
                (x.kind !== 'secret_santa' || !!x.assigned) &&
                (!x.entry_release_at || Date.parse(x.entry_release_at) > Date.now()) && (
                  <>
                    {input(x.id, 'Link da história')}
                    {btn(
                      'Entregar história',
                      () =>
                        post({
                          action: 'submit',
                          id: x.id,
                          story: f[x.id]
                            .trim()
                            .replace(/^https?:\/\/(www\.)?nooklie\.app\/historia\//, '')
                            .split(/[?#]/)[0],
                          release: null,
                        }),
                      true,
                      !f[x.id],
                    )}
                  </>
                )}
              {!id && btn('Ver entregas', () => navigate('/desafios?id=' + enc(x.id)))}
              {x.submissions?.map((s) => (
                <View key={s.id}>
                  {btn(s.title || 'Ler história', () => navigate('/historia/' + enc(s.id)))}
                </View>
              ))}
            </>,
          );
        }),
  );
}
export function Entre({ colors: c, navigate, query }: Props) {
  const room = query('room'),
    kind = query('kind') || 'week';
  const path = room
    ? 'room&id=' + enc(room)
    : kind === 'week' || kind === 'common'
      ? kind
      : 'rooms&kind=' + enc(kind);
  const {
    page,
    data: d,
    card,
    btn,
    text,
    f,
    input,
    post,
    set,
  } = usePage<
    Partial<RoomDetails> & {
      rooms?: Room[];
      question?: string;
      people?: (Person & { story_title: string })[];
    }
  >(c, 'Entre Nooks', '/api/entre-nooks?view=' + path);
  function info(x: Room) {
    return card(
      x.id,
      x.title,
      <>
        {text('@' + x.username + ' · ' + x.members + ' participantes', true)}
        {text(x.body)}
        {x.story_id && btn(x.story_title || 'Ler história', () => navigate('/historia/' + enc(x.story_id!)))}
        {room
          ? !!x.active &&
            !x.owner &&
            btn(x.joined ? 'Sair do encontro' : 'Participar', () =>
              post({ action: x.joined ? 'leave' : 'join', room: x.id }),
            )
          : btn('Abrir encontro', () => navigate('/entre-nooks?room=' + enc(x.id)), true)}
      </>,
    );
  }
  return page(
    <>
      {!room && (
        <View style={{ gap: 6 }}>
          {Object.entries({ week: 'Pergunta da semana', ...roomLabels, common: 'Leituras em comum' }).map(
            ([k, v]) => (
              <View key={k}>{btn(v, () => navigate('/entre-nooks?kind=' + k), k === kind)}</View>
            ),
          )}
        </View>
      )}
      {d?.rooms?.map(info)}
      {d?.rooms?.length === 0 && text('Nenhum encontro disponível.')}
      {d?.room && info(d.room)}
      {d?.people?.map((p) =>
        card(
          p.id,
          p.story_title,
          btn('@' + p.username, () => navigate('/perfil/' + enc(p.username))),
        ),
      )}
      {!!d?.question && text(d.question)}
      {(!!d?.question || (!!d?.room?.joined && !!d.room.active)) && (
        <>
          {input('body', 'Sua resposta', true, 1000)}
          {btn(
            'Enviar',
            () => post({ action: 'say', room: room || null, body: f.body }, undefined, () => set('body', '')),
            true,
            !f.body?.trim(),
          )}
        </>
      )}
      {d?.messages?.map((m) => card(m.id, '@' + m.username, text(m.body)))}
    </>,
  );
}
export function Video({ colors: c, id }: Props) {
  const { page } = usePage(c, 'Vídeo do Nooklie', null);
  return page(<NativeVideo source={'https://nooklie.app/api/nook-posts/video/' + enc(id || '')} />);
}
