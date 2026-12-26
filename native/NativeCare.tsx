import {Intro,Metrics} from './NativePanels';
import { Alert } from './NativeChrome';
import React, { useState } from 'react';

import { Props, usePage } from './CommunityUI';
type Surface = keyof typeof spaces;
type Reason = string;
type Sensitivity = string;
const endpoint = '/api/moderation/nookcare';
const states = {
  pending: 'Aguardando análise',
  flagged: 'Sinalizado',
  forwarded: 'Encaminhado',
  approved: 'Aprovado',
  confirmed: 'Sinalização confirmada',
  dismissed: 'Encerrado sem aprovação',
  false_positive: 'Falso positivo',
};
const spaces = {
  feed: 'Publicações',
  comments: 'Comentários',
  replies: 'Respostas',
  quotes: 'Republicações com texto',
  edits: 'Edições',
};
const metricLabels = {
  revised: 'Revisões iniciadas',
  flagged: 'Sinalizações',
  held: 'Envios para análise',
  false_positive: 'Falsos positivos',
};
const actionLabels = {
  approve: 'Aprovar',
  confirm: 'Confirmar sinalização',
  false_positive: 'Marcar como falso positivo',
  escalate: 'Encaminhar para avaliação superior',
  dismiss: 'Encerrar sem aprovação',
};
type Case = {
  id: string;
  content_id: string;
  content_type: 'post' | 'comment';
  surface: Surface;
  level: number;
  reasons: Reason[];
  status: keyof typeof states;
  created_at: string;
  username: string;
  prior_confirmed: number;
  text: string | null;
  attachments: number;
  justification: string | null;
};
type Settings = {
  enabled: number;
  surfaces: Surface[];
  sensitivity: Sensitivity;
  expressions: string[];
  revision: number;
  runtime: boolean;
};
type Queue = {
  cases: Case[];
  hasMore: boolean;
  access: { can_decide: number; can_escalated: number };
  metrics: { event: keyof typeof metricLabels; total: number }[];
  settings: Settings | null;
};
export function Care({ colors: c, navigate }: Props) {
  const [index, I] = useState(1);
  const {
    page,
    data: q,
    card,
    text,
    input,
    btn,
    post,
    pick,
    f,
  } = usePage<Queue>(c, <Intro colors={c} kicker="Central de moderação" title="NookCare" icon="heart-outline"/>, endpoint + '?page=' + index);
  return page(
    <>
      {q && <Metrics colors={c} values={Object.fromEntries(q.metrics.map(m=>[metricLabels[m.event],Number(m.total)]))}/>}
      {q?.cases.length === 0 && text('Nenhuma ocorrência encontrada.')}
      {q?.cases.map((x) => {
        const options = Object.fromEntries(
          Object.entries(actionLabels).filter(
            ([v]) =>
              (v !== 'escalate' || x.status !== 'forwarded') &&
              (v !== 'approve' || x.level === 3) &&
              (v !== 'confirm' || x.level === 2),
          ),
        );
        return card(
          x.id,
          '@' + x.username + ' · ' + spaces[x.surface],
          <>
            {text(states[x.status] + ' · Nível ' + x.level, true)}
            {!!x.text && text(x.text)}
            {!!x.justification && text(x.justification)}
            {x.content_type === 'post' &&
              x.level === 2 &&
              btn('Abrir publicação', () => navigate('/feed?post=' + encodeURIComponent(x.content_id)))}
            {!!x.attachments
              ? text('Anexos pendentes de conferência.')
              : !!q.access.can_decide &&
                ['pending', 'flagged', 'forwarded'].includes(x.status) && (
                  <>
                    {pick(x.id, options)}
                    {input('r' + x.id, 'Justificativa', true, 2000)}
                    {btn(
                      'Registrar decisão',
                      () =>
                        Alert.alert(options[f[x.id]], '@' + x.username, [
                          { text: 'Cancelar' },
                          {
                            text: 'Confirmar',
                            onPress: () =>
                              void post(
                                { id: x.id, decision: f[x.id], reason: f['r' + x.id] },
                                endpoint,
                                undefined,
                                'PATCH',
                              ),
                          },
                        ]),
                      true,
                      !f[x.id] || !f['r' + x.id]?.trim(),
                    )}
                  </>
                )}
          </>,
        );
      })}
      {index > 1 && btn('Anterior', () => I(index - 1))}
      {q?.hasMore && btn('Próxima', () => I(index + 1))}
    </>,
  );
}
