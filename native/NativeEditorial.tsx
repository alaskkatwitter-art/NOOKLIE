import {ArticleText} from './NativeJournal';
import {Heading,panel} from './NativePanels';
import {normalizeReaderText,usePublishedReaderPage} from './NativeReaderDocuments';
import React from 'react';
import {Field,Action,Status,styles} from './NativeUI';
import { View } from 'react-native';
import { Props, usePage } from './CommunityUI';
import { publicRules } from '../lib/policies/public-rules';
import { publicTerms } from '../lib/policies/public-terms';
import { newsArticles, isNewsArticle } from '../lib/news/articles';
import { articles } from './editorial-content';
import { NewsComments } from './NativeExtras';
const infoTitles = {
  sobre:'Sobre o Nooklie', privacidade:'Privacidade', politicas:'Políticas da comunidade',
  termos:'Termos de Uso', 'medidas-de-imagens':'Medidas de imagens',
} as const;

export function Editorial({colors:c,navigate,id='sobre',standalone}:Props & {standalone?:boolean}) {
  const news = isNewsArticle(id) ? newsArticles[id] : null;
  const info = Object.hasOwn(infoTitles,id) ? id as keyof typeof infoTitles : undefined;
  const heading = news?.title ?? (info ? infoTitles[info] : 'Arquivo do Jornal');
  const {page,text,btn} = usePage(c, heading, null);
  const published=usePublishedReaderPage(info);
  const [search,setSearch]=React.useState('');
  const term=normalizeReaderText(search);
  const fallback=id==='politicas' ? publicRules : id==='termos' ? publicTerms : (articles[id] || []).join('\n\n');
  const sections=published.data?.sections ?? (fallback ? fallback.split(/(?=^## )/m).map(part=>{
    const match=part.match(/^## ([^\n]+)\n?/);
    return {title:match?.[1] ?? '',body:match ? part.slice(match[0].length).trim() : part.trim()};
  }).filter(section=>section.body || section.title) : []);
  const matching=term ? sections.filter(section=>normalizeReaderText(section.title+' '+section.body).includes(term)) : sections;
  return page(<>
    {news && text(news.description,true)}
    {id==='arquivo' && Object.entries(newsArticles).map(([slug,article])=>
      <View key={slug}>{btn(article.title,()=>navigate('/noticias/'+slug))}</View>)}
    {!!published.data?.updated && text(published.data.updated,true)}
    {published.busy && !published.data && !sections.length && <Status colors={c} busy/>}
    {published.failed && <Status colors={c} retry={published.retry}
      error={sections.length ? 'Exibindo a cópia disponível. Não foi possível conferir a versão online.' : 'Não foi possível carregar o documento.'}/>}
    {sections.length>1 && <Field colors={c} accessibilityLabel="Buscar nesta página" placeholder="Buscar nesta página" value={search} onChangeText={setSearch}/>}
    {!!term && <View style={styles.wrap}>
      {text(matching.length+' '+(matching.length===1 ? 'seção encontrada' : 'seções encontradas'),true)}
      <Action colors={c} label="Limpar busca" onPress={()=>setSearch('')}/>
    </View>}
    {matching.map(({title,body},index)=><View key={index+':'+title} style={panel(c)}>
      {!!title && <Heading colors={c}>{title}</Heading>}
      {!!body && <ArticleText colors={c} body={body}/>}
    </View>)}
    {news && <NewsComments article={id} colors={c}/>}
    {!standalone && info && <View style={panel(c)}>
      <Heading colors={c}>Outras informações</Heading>
      {Object.entries(infoTitles).filter(([slug])=>slug!==info).map(([slug,label])=>
        <Action key={slug} colors={c} label={label} icon="chevron-forward" onPress={()=>navigate('/'+slug)}/>)}
      <Action colors={c} label="Central de ajuda" icon="help-buoy-outline" onPress={()=>navigate('/ajuda')}/>
    </View>}
    {!standalone && btn('Ouvidoria',()=>navigate('/ouvidoria'))}
  </>);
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
