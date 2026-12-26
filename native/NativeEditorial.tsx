import React from 'react';
import { Text, View } from 'react-native';
import { Props, usePage } from './CommunityUI';
import { publicRules } from '../lib/policies/public-rules';
import { publicTerms } from '../lib/policies/public-terms';
import { newsArticles, isNewsArticle } from '../lib/news/articles';
import { articles } from './editorial-content';
import { NewsComments } from './NativeExtras';
export function Editorial({
  colors: c,
  navigate,
  id = 'sobre',
  standalone,
}: Props & { standalone?: boolean }) {
  const titles: Record<string, string> = {
    sobre: 'Sobre o Nooklie',
    privacidade: 'Privacidade',
    politicas: 'Políticas da comunidade',
    termos: 'Termos de Uso',
    'medidas-de-imagens': 'Medidas de imagens',
    arquivo: 'Arquivo do Jornal',
  };
  const news = isNewsArticle(id) ? newsArticles[id] : null;
  const { page, text, btn } = usePage(c, news?.title || titles[id], null);
  const rows =
    id === 'politicas'
      ? publicRules.split(/\n\n+/)
      : id === 'termos'
        ? publicTerms.split(/\n\n+/)
        : articles[id] || [];
  return page(
    <>
      {news && text(news.description, true)}
      {id === 'arquivo' &&
        Object.entries(newsArticles).map(([slug, x]) => (
          <View key={slug}>{btn(x.title, () => navigate('/noticias/' + slug))}</View>
        ))}
      {rows.map((s, i) => (
        <Text
          key={i}
          selectable
          accessibilityRole={s.startsWith('## ')?'header':undefined}
          style={{
            fontFamily:s.startsWith('## ')?'nkoutfit':'nkdmsans',
            ...(s.startsWith('## ')?{marginTop:10,paddingVertical:8,paddingLeft:12,borderLeftWidth:3,borderColor:c.accent,backgroundColor:c.surface}:{}),
            color: c.fg,
            fontSize: s.startsWith('## ') ? 20 : 16,
            fontWeight: s.startsWith('## ') ? '700' : '400',
            lineHeight: 26,
          }}
        >
          {s.replace(/^## /, '')}
        </Text>
      ))}
      {news && <NewsComments article={id} colors={c} />}
      {!standalone && btn('Ouvidoria', () => navigate('/ouvidoria'))}
    </>,
  );
}
export function Connections({ colors: c, navigate }: Props) {
  const { page, card, text, btn } = usePage(c, 'Conexões e convites', null);
  return page(
    <>
      {card(
        'follow',
        'Solicitações de seguidores',
        <>
          {text('Acompanhe quem deseja seguir você.')}
          {btn('Ver solicitações', () => navigate('/solicitacoes'))}
        </>,
      )}
      {card(
        'invite',
        'Convites de autores',
        <>
          {text('Convide leitores e acompanhe seus convites.')}
          {btn('Ver convites', () => navigate('/convites'))}
        </>,
      )}
    </>,
  );
}
