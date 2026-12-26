import {unzipSync,strFromU8} from 'fflate'
export async function importChapter(file){
 const xml=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>e.name==='word/document.xml'&&e.originalSize<8000000})['word/document.xml']
 if(!xml)throw Error('Documento inválido ou muito extenso.')
 const doc=new DOMParser().parseFromString(strFromU8(xml),'application/xml')
 const div=document.createElement('div')
 for(const node of doc.getElementsByTagNameNS('*','p')){
  const p=document.createElement('p')
  p.textContent=Array.from(node.getElementsByTagNameNS('*','t'),t=>t.textContent).join('')
  div.append(p)
 }
 return {html:div.innerHTML}
}
