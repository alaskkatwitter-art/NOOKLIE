import React from 'react';
import {Field,Action} from './NativeUI';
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
  const [search,setSearch]=React.useState('');
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const term=normalize(search);
  const matching=term?rows.filter(s=>normalize(s).includes(term)):rows;
  return page(
    <>
      {news && text(news.description, true)}
      {id === 'arquivo' &&
        Object.entries(newsArticles).map(([slug, x]) => (
          <View key={slug}>{btn(x.title, () => navigate('/noticias/' + slug))}</View>
        ))}
      {rows.length>2&&<Field colors={c} accessibilityLabel="Buscar nesta página" placeholder="Buscar nesta página" value={search} onChangeText={setSearch}/>}
      {!!term&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
        <Text style={{color:c.muted}}>{matching.length} {matching.length===1?'trecho encontrado':'trechos encontrados'}</Text>
        <Action colors={c} label="Limpar busca" onPress={()=>setSearch('')}/>
      </View>}
      {matching.map((s, i) => (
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
      {!standalone&&!!titles[id]&&id!=='arquivo'&&<View style={{borderTopWidth:1,borderColor:c.border,paddingTop:16,gap:5}}>
        <Text accessibilityRole="header" style={{color:c.fg,fontFamily:'nkoutfit',fontSize:19}}>Outras informações</Text>
        {Object.entries(titles).filter(([key])=>key!==id&&key!=='arquivo').map(([key,label])=>
          <Action key={key} colors={c} label={label} icon="chevron-forward" onPress={()=>navigate('/'+key)}/>)}
      </View>}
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
