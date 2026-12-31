import React from 'react';
import { Props, usePage } from './CommunityUI';

export function Business({ colors: c, navigate, query }: Props) {
  const highlights = query('aba') === 'grifos';
  type Row = {
    id: string;
    title: string;
    views: number;
    readers: number;
    days: number;
    chapter_id: string;
    quote: string;
  };
  const { page, data, card, text, btn } = usePage<Row[]>(
    c,
    'NookBusiness',
    highlights ? '/nookbusiness/highlights' : '/nookbusiness/report',
  );
  return page(
    <>
      {btn('Temas do perfil', () => navigate('/configuracoes/perfil'))}
      {btn(highlights ? 'Desempenho das histórias' : 'Meus grifos', () =>
        navigate(highlights ? '/nookbusiness' : '/nookbusiness?aba=grifos'),
      )}
      {text(highlights ? 'Meus grifos' : 'Desempenho nos últimos 30 dias')}
      {data?.length === 0 && text('Nenhum registro neste período.')}
      {data?.map((r, i) =>
        highlights
          ? card(
              r.id,
              '',
              <>
                {text(r.quote)}
                {btn('Ler capítulo', () =>
                  navigate('/capitulo-publicado/' + encodeURIComponent(r.chapter_id)),
                )}
              </>,
            )
          : card(
              String(i),
              r.title,
              text(r.views + ' visualizações · ' + r.readers + ' leitores · ' + r.days + ' dias de leitura'),
            ),
      )}
    </>,
  );
}
