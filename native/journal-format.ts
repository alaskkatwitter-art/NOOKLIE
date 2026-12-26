export const commands=['Negrito','Itálico','Título','Subtítulo','Lista','Numerar','Citação','Link','Separador'] as const;
export type Command=typeof commands[number];

export function formatArticle(body:string,start:number,end:number,command:Command){
  const selected=body.slice(start,end);
  let replacement:string, offset=0, length=0;
  if(command==='Separador'){
    const divider=(start && body[start-1]!=='\n'?'\n':'')+'---\n';
    replacement=divider+selected;
    offset=divider.length;
  } else if(command==='Link'){
    const prefix='['+(selected||'Texto do link').replace(/[\r\n]+/g,' ')+'](';
    replacement=prefix+'https://)';
    offset=prefix.length;
    length=8;
  } else if(command==='Negrito'||command==='Itálico'){
    const mark=command==='Negrito'?'**':'*';
    replacement=(selected||'texto').split('\n').map(line=>line?mark+line+mark:'').join('\n');
    offset=mark.length;
    length=Math.max(0,replacement.length-2*offset);
  } else {
    start=body.slice(0,start).lastIndexOf('\n')+1;
    const stop=body.indexOf('\n',end>start && body[end-1]==='\n'?end-1:end);
    end=stop<0?body.length:stop;
    const marker={'Título':'## ','Subtítulo':'### ','Lista':'- ','Numerar':'1. ','Citação':'> '}[command];
    const lines=body.slice(start,end)||(['Lista','Numerar'].includes(command)?'Item':command);
    replacement=lines.split('\n').map((line,i)=>(command==='Numerar'?(i+1)+'. ':marker)+line.replace(/^(#{2,3} |- |\d+\. |> )/,'')).join('\n');
    offset=marker.length;
    length=replacement.length-offset;
  }
  return {value:body.slice(0,start)+replacement+body.slice(end),selection:{start:start+offset,end:start+offset+length}};
}
