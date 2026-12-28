import DOMPurify from 'dompurify'
import {gzipSync,gunzipSync,zipSync,strToU8,strFromU8} from 'fflate'
const $=s=>document.querySelector(s),main=$('main'),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const clean=s=>DOMPurify.sanitize(s,{ALLOWED_TAGS:['div','p','br','span','b','strong','i','em','u','s','strike','h2','h3','ul','li','ol','blockquote','img','font'],ALLOWED_ATTR:['src','align','face','color','size'],ALLOW_DATA_ATTR:false,ALLOWED_URI_REGEXP:/^data:image\/(jpeg|png|webp);base64,/i})
const base=a=>btoa(strFromU8(a,true)),bytes=s=>strToU8(atob(s),true)
let owner,books,book,id,rev,key,salt,index,dirty,timer,saving,folder=''
async function api(path='',body){
 const r=await fetch('/nookme/books'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner,...body})}:{})})
 if(!r.ok)throw Error(({401:'Entre na sua conta para abrir a estante.',409:'Há outra versão salva. Exporte esta cópia antes de recarregar.',413:'A obra ultrapassou o limite. Exporte o texto e reduza as imagens.'})[r.status]||'Não foi possível acessar sua estante. Tente novamente.')
 const data=await r.json()
 if(data.owner&&owner&&owner!==data.owner)throw Error('A conta mudou. Recarregue a página.')
 return data
}
async function password(s,create=false){
 const d=$('dialog'),input=$('dialog input')
 $('#hint').textContent=create?'Use pelo menos 10 caracteres. Sem essa senha, não será possível recuperar a obra. Guarde uma cópia segura.':'Digite a senha particular desta obra.'
 input.minLength=10
 input.value=''
 d.returnValue=''
 d.showModal()
 await new Promise(resolve=>d.onclose=resolve)
 const value=input.value
 input.value=''
 if(d.returnValue!=='ok')return null
 const material=await crypto.subtle.importKey('raw',strToU8(value),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(s),hash:'SHA-256',iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
const random=n=>crypto.getRandomValues(new Uint8Array(n))
const chapter=()=>({name:'',html:'',words:0})
function total(){return book.chapters.reduce((a,c)=>a+c.words,0)}
function stats(){
 const n=total()
 $('#stats').innerHTML=n+' palavras · '+book.chapters.length+' cap.'+(book.goal?' · Meta de '+Number(book.goal)+'<progress max="'+Number(book.goal)+'" value="'+n+'"></progress>':'')
}
function change(){
 dirty=true
 clearTimeout(timer)
 $('#note').textContent='Alterações pendentes'
 timer=setTimeout(save,1500)
}
async function save(){
 if(saving)return saving
 if(!dirty)return true
 saving=(async()=>{
  try{
   while(dirty){
    dirty=false
    $('#note').textContent='Salvando…'
    const summary=JSON.stringify(key?{locked:true}:{title:book.title,folder:book.folder,thumb:book.thumb,done:book.done,count:book.chapters.length,words:total()})
    let data=gzipSync(strToU8(JSON.stringify(book)),{level:3}),iv
    if(key){
     iv=random(12)
     data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:strToU8(id)},key,data))
    }
    const payload=key?salt+'.'+base(iv)+'.'+base(data):base(data)
    rev=(await api('?id='+id,{summary,payload,rev})).rev
   }
   $('#note').textContent='Salvo só para mim'
   return true
  }catch(e){dirty=true;$('#note').textContent='Não salvo. '+e.message;return false}
 })()
 try{return await saving}finally{saving=null}
}
function shelf(){
 main.innerHTML=$('#welcome').innerHTML+'<div class="row spread"><h2>Minha estante particular</h2><button class="primary" id="new">+ Nova obra</button></div><p><small>Suas obras ficam fora do perfil, das buscas e do feed.</small></p><select aria-label="Pasta" id="folder"><option value="">Todas as pastas</option>'+[...new Set(books.map(x=>x.folder).filter(Boolean))].map(f=>'<option>'+esc(f)+'</option>').join('')+'</select><div class="grid"></div>'
 $('#new').onclick=()=>{id=crypto.randomUUID();key=null;rev=index=0;book={title:'',folder,goal:0,done:false,chapters:[chapter()]};edit();$('#title').focus()}
 $('#folder').value=folder
 $('#folder').onchange=e=>{folder=e.target.value;shelf()}
 books.filter(x=>!folder||x.folder===folder||x.locked).forEach(x=>{
  const a=document.createElement('button')
  a.className='book'
  a.innerHTML='<span class="cover">'+(x.thumb?'<img alt="" src="'+esc(x.thumb)+'">':'✦')+'</span><b>'+esc(x.locked?'Obra protegida':x.title||'Sem título')+'</b><small>'+(x.locked?'Abrir com senha':(x.done?'Concluída':'Em andamento')+' · '+x.count+' cap.<br>'+x.words+' palavras')+'</small>'
  a.onclick=async()=>{
   main.inert=true
   try{
    const row=await api('?id='+x.id)
    let [s,v,data]=row.payload.split('.')
    key=null
    if(v){
     key=await password(s)
     if(!key)return
     salt=s
     try{data=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(v),additionalData:strToU8(x.id)},key,bytes(data)))}catch{throw Error('Senha incorreta ou obra danificada.')}
    }else data=bytes(s)
    book=JSON.parse(strFromU8(gunzipSync(data)))
    id=x.id;rev=row.rev;index=0;edit()
   }catch(e){alert(e.message)}finally{main.inert=false}
  }
  $('.grid').append(a)
 })
 if(!books.length)main.insertAdjacentHTML('beforeend','<section>Seu primeiro universo começa aqui. Toque em <b>+ Nova obra</b> para escrever.</section>')
}
async function init(){
 book=key=null;books=[];folder='';
 main.innerHTML=$('#welcome').innerHTML+'Abrindo sua estante…'
 try{
  for(;;){
   const data=await api('?offset='+books.length)
   owner=data.owner
   books.push(...data.books.slice(0,50).map(x=>({...JSON.parse(x.summary),id:x.id})))
   if(data.books.length<=50)break
  }
  shelf()
 }catch(e){main.innerHTML=$('#welcome').innerHTML+'<h2>Minha estante particular</h2><p>'+esc(e.message)+'</p><a class="btn primary" href="/login?next=/nookme">Entrar no Nooklie</a>'}
}
async function picture(file,width){
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),scale=Math.min(1,width/Math.max(img.width,img.height))
 canvas.width=img.width*scale;canvas.height=img.height*scale
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
 img.close()
 return canvas.toDataURL('image/jpeg',.74)
}
const commands={bold:'B',italic:'Itálico',underline:'Sublinhar',strikeThrough:'Riscado',justifyLeft:'Esquerda',justifyCenter:'Centro',justifyFull:'Justificar',insertUnorderedList:'Lista',undo:'Desfazer',redo:'Refazer'}
function edit(){
 
 scrollTo(0,0)
 const c=book.chapters[index]
 main.innerHTML=`
 <div class="row spread"><button id="back">← Estante</button><button id="read">Ler</button><button id="save" class="primary">Salvar</button></div>
 <p role="status" id="note">${dirty?'Alterações pendentes':rev?'Salvo só para mim':'Nova obra particular'}</p>
 <div class="hide"><input id="title" aria-label="Título" maxlength="150" placeholder="Título da obra" style="font-size:25px;font-weight:700">
 <details><summary>Ficha da obra · capa, pasta e meta</summary>
 <div id="cover"></div><label>Capa<input id="file" type="file" accept="image/*"></label>
 <label>Sinopse<textarea id="syn" rows="3"></textarea></label><label>Personagens e notas<textarea id="cast" rows="3"></textarea></label>
 <label>Pasta<input id="folder" maxlength="70" placeholder="Ex. Meus romances"></label>
 <label>Meta de palavras<input id="goal" type="number" min="0"></label>
 <label><input id="done" style="width:auto;display:inline" type="checkbox"> Obra concluída · continua privada</label>
 </details><p id="stats"></p>
 <div class="row"><select aria-label="Capítulo" id="chap">${book.chapters.map((ch,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(ch.name||'Sem título')+'</option>').join('')}</select><button id="add">+ Capítulo</button></div>
 <input id="name" aria-label="Título do capítulo" placeholder="Título do capítulo" maxlength="150"></div>
 <div class="row tools"><button id="focus">Foco</button>${Object.entries(commands).map(([cmd,label])=>'<button data-cmd="'+cmd+'">'+label+'</button>').join('')}<select aria-label="Fonte" id="font"><option>Georgia</option><option>Arial</option><option>Verdana</option><option>Courier New</option></select><button id="image">Imagem</button><input type="file" accept="image/*" hidden id="pic" style="display:none"></div>
 <div class="paper" role="textbox" aria-label="Texto do capítulo" contenteditable="true" spellcheck="true"></div>
 <details class="hide"><summary>Privacidade, exportação e publicação</summary>
 <div class="row"><button id="lock">${key?'Remover senha':'Proteger com senha'}</button><button id="pdf">Imprimir / PDF</button><button id="epub">EPUB</button></div>
 <p>Os arquivos exportados ficam sem senha. Guarde-os em local seguro.</p>
 <details><summary>Preparar uma cópia pública</summary><p>Abra Criar História, preencha os dados e volte aqui. Escolha uma história vazia para copiar os capítulos com texto como rascunhos. Revise e publique no editor comum. O original fica privado.</p>
 <div class="row"><button id="copy">Copiar capítulo atual</button><button id="all">Copiar obra inteira</button><a class="btn" href="/criar" target="_blank" rel="noopener">Criar História ↗</a><button id="targetsBtn">Buscar histórias vazias</button></div><div id="targets" class="row"></div></details>
 <button id="del">Excluir obra</button></details>`
 $('#chap').value=index
 $('#chap').onchange=e=>{index=+e.target.value;edit()}
 $('#add').onclick=()=>{index=book.chapters.push(chapter())-1;change();edit()}
 $('#focus').onclick=()=>{main.classList.toggle('focus');$('.paper').focus()}
 for(const f of ['title','syn','cast','folder','goal','name']){
  const el=$('#'+f),obj=f==='name'?c:book
  el.value=obj[f]||''
  el.oninput=()=>{obj[f]=f==='goal'?Math.max(0,Number(el.value)):el.value;change();stats();if(f==='name')$('#chap').selectedOptions[0].textContent=(index+1)+' · '+c.name}
 }
 $('#done').checked=book.done
 $('#done').onchange=e=>{book.done=e.target.checked;change()}
 const showCover=()=>$('#cover').innerHTML=book.cover?'<img width="120" alt="Capa" src="'+esc(book.cover)+'">':''
 showCover()
 const paper=$('.paper')
 paper.innerHTML=clean(c.html)
 paper.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
 paper.ondrop=e=>e.preventDefault()
 paper.oninput=()=>{c.html=clean(paper.innerHTML);c.words=paper.innerText.match(/\S+/g)?.length||0;stats();change()}
 function cmd(name,val){paper.focus();document.execCommand(name,false,val)}
 document.querySelectorAll('[data-cmd]').forEach(el=>{el.onmousedown=e=>e.preventDefault();el.onclick=()=>cmd(el.dataset.cmd)})
 $('#font').onchange=e=>cmd('fontName',e.target.value)
 $('#image').onclick=()=>$('#pic').click()
 for(const selector of ['#file','#pic'])$(selector).onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  main.inert=true
  try{
   const src=await picture(file,900)
   if(selector==='#file'){book.thumb=await picture(file,140);book.cover=src;showCover();change()}
   else{main.inert=false;cmd('insertImage',src)}
  }catch{alert('Não foi possível abrir essa imagem.')}finally{main.inert=false}
 }
 stats()
 $('#save').onclick=()=>{if(!rev)change();save()}
 $('#back').onclick=async()=>{main.inert=true;if(await save()){main.classList.remove('focus');await init();scrollTo(0,0)}main.inert=false}
 $('#read').onclick=()=>{main.classList.remove('focus');read()}
 $('#lock').onclick=async()=>{
  main.inert=true
  clearTimeout(timer)
  try{
   if(saving&&!await saving)return
   if(key){if(!confirm('Retirar a senha adicional? A obra seguirá privada.'))return;key=null}
   else{salt=base(random(16));key=await password(salt,true);if(!key)return}
   change();if(await save())edit()
  }finally{main.inert=false;if(dirty)timer=setTimeout(save,1500)}
 }
 $('#del').onclick=async()=>{
  if(!confirm('Excluir definitivamente esta obra e seus capítulos?'))return
  main.inert=true
  try{if(await save()){if(rev)await api('?id='+id,{remove:true,rev});await init()}}catch(e){alert(e.message)}finally{main.inert=false}
 }
 $('#targetsBtn').onclick=destinations
 $('#pdf').onclick=()=>{$('#print').innerHTML='<h1>'+esc(book.title)+'</h1>'+book.chapters.map((ch,i)=>article(i)).join('');print();$('#print').replaceChildren()}
 $('#epub').onclick=epub
 async function copy(html){
  const temp=document.createElement('div');temp.innerHTML=html;document.body.append(temp)
  const text=temp.innerText;temp.remove()
  try{await navigator.clipboard.writeText(text);alert('Texto copiado. Limpe a área de transferência após usar.')}catch{alert('Não foi possível copiar. Selecione o texto manualmente.')}
 }
 $('#copy').onclick=()=>copy(article(index))
 $('#all').onclick=()=>copy('<h1>'+esc(book.title)+'</h1><p>'+esc(book.syn||'')+'</p>'+book.chapters.map((_,i)=>article(i)).join(''))
}
async function destinations(){
 const box=$('#targets')
 try{
  const {stories}=await api('?targets=1')
  box.replaceChildren()
  if(!stories.length){box.textContent='Crie uma história vazia e volte aqui para atualizar a lista.';return}
  for(const story of stories){
   const button=document.createElement('button')
   button.textContent='Enviar rascunhos para “'+story.title+'”'
   button.onclick=async()=>{
    const chapters=book.chapters.map((c,i)=>{
     const tmp=document.createElement('div')
     tmp.innerHTML=clean(c.html)
     tmp.querySelectorAll('img').forEach(n=>n.remove())
     return {title:c.name||'Capítulo '+(i+1),body:tmp.innerHTML,empty:!tmp.textContent.trim()}
    }).filter(c=>!c.empty)
    if(!chapters.length)return alert('Escreva pelo menos um capítulo com texto.')
    if(!confirm('Copiar '+chapters.length+' capítulo(s) para “'+story.title+'”? A cópia sairá do NookMe e poderá ser vista por colaboradores da história. As imagens e as notas ficam aqui.'))return
    main.inert=true
    let sent=0
    try{
     if(!await save())return
     const available=await api('?targets=1')
     if(!available.stories.some(x=>x.id===story.id&&x.title===story.title))throw Error('Atualize a lista de destinos.')
     for(const {title,body} of chapters){
      const response=await fetch('/api/chapters/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({story_id:story.id,title,body,publication_status:'draft'})})
      const result=await response.json()
      if(!response.ok||result.publication_status!=='draft'||result.published)throw Error(result.error||'Confira a cópia no editor.')
      sent++
     }
     box.replaceChildren()
    }catch(e){alert(sent+' rascunho(s) confirmado(s). '+e.message+' Confira o destino antes de tentar novamente.')}
    finally{main.inert=false}
    if(sent){
     const a=document.createElement('a')
     a.href='/editar-historia/'+encodeURIComponent(story.id)
     a.textContent='Revisar '+sent+' rascunho(s) no Nooklie →'
     box.replaceChildren(a)
    }
   }
   box.append(button)
  }
 }catch(e){box.textContent=e.message}
}

function article(i){
 const c=book.chapters[i]
 return '<article><h2>'+esc(c.name||'Capítulo '+(i+1))+'</h2>'+clean(c.html)+'</article>'
}
function read(){
 
 scrollTo(0,0)
 main.innerHTML='<div class="row spread"><button id="edit">← Editor</button><small id="note"></small><button id="size">A+</button></div><section>'+(book.cover?'<img width="100" alt="Capa" src="'+esc(book.cover)+'">':'')+'<h2>'+esc(book.title)+'</h2>'+esc(book.syn||'')+'</section>'+article(index)+'<div class="row spread"><button id="prev">Anterior</button>'+(index+1)+' / '+book.chapters.length+'<button id="next">Próximo</button></div>'
 $('#edit').onclick=edit
 $('#prev').disabled=!index
 $('#next').disabled=index===book.chapters.length-1
 $('#prev').onclick=()=>{index--;read()}
 $('#next').onclick=()=>{index++;read()}
 $('#size').onclick=()=>{$('article').style.fontSize=$('article').style.fontSize?'':'24px'}
}
function epub(){
 const title=esc(book.title||'Sem título')
 const page=html=>strToU8('<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="pt-BR"><head><title>'+title+'</title></head><body>'+html+'</body></html>')
 const files={mimetype:[strToU8('application/epub+zip'),{level:0}],'META-INF/container.xml':strToU8('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')}
 let manifest='',spine='',toc='',count=0
 book.chapters.forEach((c,i)=>{
  const div=document.createElement('div')
  div.innerHTML=(i===0&&book.cover?'<img alt="Capa" src="'+esc(book.cover)+'">':'')+article(i)
  div.querySelectorAll('img').forEach(img=>{
   const name='pic'+count++
   files[name+'.jpg']=bytes(img.src.split(',')[1])
   img.src=name+'.jpg';img.alt='Ilustração'
   manifest+='<item id="'+name+'" href="'+name+'.jpg" media-type="image/jpeg"/>'
  })
  files[i+'.xhtml']=page(new XMLSerializer().serializeToString(div))
  manifest+='<item id="c'+i+'" href="'+i+'.xhtml" media-type="application/xhtml+xml"/>'
  spine+='<itemref idref="c'+i+'"/>'
  toc+='<li><a href="'+i+'.xhtml">'+esc(c.name||'Capítulo '+(i+1))+'</a></li>'
 })
 files['nav.xhtml']=page('<nav epub:type="toc"><h1>'+title+'</h1><ol>'+toc+'</ol></nav>')
 files['book.opf']=strToU8(`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${id}</dc:identifier><dc:title>${title}</dc:title><dc:language>pt-BR</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0,19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifest}</manifest><spine>${spine}</spine></package>`)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([zipSync(files)],{type:'application/epub+zip'}))
 a.download=(book.title||'NookMe')+'.epub';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
window.onbeforeunload=e=>{if(dirty||saving){e.preventDefault();e.returnValue=true}}
document.onvisibilitychange=async()=>{
 if(document.hidden){if(dirty)save();return}
 if(!owner)return
 document.body.style.visibility='hidden'
 try{await api('?check=1');document.body.style.visibility=''}catch{
  if(!navigator.onLine){document.body.style.visibility='';return}
  if(dirty||saving){document.body.style.visibility='';alert('Sessão indisponível. Exporte seu texto antes de sair.')}
  else location.reload()
 }
}
window.onpageshow=e=>{if(e.persisted)location.reload()}
init()
