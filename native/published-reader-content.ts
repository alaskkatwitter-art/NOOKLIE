import {DomUtils, parseDocument} from 'htmlparser2';

type Node = ReturnType<typeof parseDocument>['children'][number];
type Element = Extract<Node, {children: unknown; attribs: unknown}>;
const isTag=(node:Node):node is Element=>node.type==='tag';
export type ReaderPage = 'ajuda'|'politicas'|'termos'|'privacidade'|'sobre'|'medidas-de-imagens';
type Section = {title:string; body:string};
export type PublishedPage = {sections:Section[]; guides:Section[]; updated?:string};

function text(node:Node):string {
  return DomUtils.textContent(node).replace(/\s+/g,' ').trim();
}

function inline(nodes:Node[]):string {
  return nodes.map(node=>{
    if (node.type==='text') return node.data.replace(/\s+/g,' ').replace(/[\\*`\[\]<>]/g,'\\$&');
    if (!isTag(node) || node.name==='svg') return '';
    if (node.name==='br') return '  \n';
    const value=inline(node.children);
    if (node.name==='strong' || node.name==='b') return '**'+value.trim()+'**';
    if (node.name==='em' || node.name==='i') return '*'+value.trim()+'*';
    if (node.name==='a') {
      try {
        const url=new URL(node.attribs.href,'https://nooklie.app');
        if (url.protocol==='https:' || url.protocol==='http:') return '['+value+']('+url.href.replace(/\)/g,'%29')+')';
      } catch {}
    }
    return value;
  }).join('');
}

function parts(node:Element):string[] {
  if (['nav','footer','svg','button','img'].includes(node.name) || node.attribs['aria-hidden']==='true') return [];
  const value=()=>inline(node.children).trim();
  if (/^h[2-6]$/.test(node.name)) return ['## '+text(node)];
  if (node.name==='hr') return ['---'];
  if (node.name==='tr') {
    const cells=node.children.filter(isTag).filter(child=>child.name==='td');
    return cells.length ? [cells.map(text).filter(Boolean).join(' · ')] : [];
  }
  if (node.name==='ol' || node.name==='ul') {
    return node.children.filter(isTag).filter(child=>child.name==='li').map((item,index) =>
      (node.name==='ol' ? String(index+1)+'. ' : '- ')+inline(item.children).trim());
  }
  if (node.name==='p' || node.name==='blockquote') return [(node.name==='blockquote' ? '> ' : '')+value()];
  return node.children.filter(isTag).flatMap(parts);
}

export function parsePublishedReaderPage(source:string, page:ReaderPage):PublishedPage {
  if (source.length>1_500_000) throw Error('Documento público grande demais.');
  const main=DomUtils.findOne(node=>node.name==='main',parseDocument(source).children);
  if (!main) throw Error('Documento público indisponível.');
  if (page==='ajuda') {
    const guides=DomUtils.findAll(node=>node.name==='details', main.children).map(guide=>{
      const summary=guide.children.find(node=>isTag(node) && node.name==='summary');
      const title=summary ? text(summary) : '';
      const body=guide.children.filter(isTag).filter(node=>node!==summary).flatMap(parts).filter(Boolean).join('\n');
      return {title,body};
    }).filter(guide=>guide.title && guide.body);
    return {sections:[],guides};
  }
  const article=DomUtils.findOne(node=>node.name==='article',main.children) ?? main;
  const updatedNode=DomUtils.findOne(node=>node.name==='p' && /^(?:Atualizad[ao] em |Versão [\d.]+ · Publicada em )/i.test(text(node)),article.children);
  const updated=updatedNode ? text(updatedNode) : undefined;
  const sections:Section[]=[];
  let title='', lines:string[]=[];
  for (const line of article.children.filter(isTag).flatMap(parts)) {
    if (line.startsWith('## ')) {
      if (title || lines.length) sections.push({title,body:lines.join('\n')});
      title=line.slice(3);
      lines=[];
    } else if (line && line!==updated) lines.push(line);
  }
  if (title || lines.length) sections.push({title,body:lines.join('\n')});
  if (!sections.some(section=>section.body)) throw Error('Documento público vazio.');
  return {sections,guides:[],updated};
}
