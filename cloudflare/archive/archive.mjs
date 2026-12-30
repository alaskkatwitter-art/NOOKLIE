const root='/acervo-literario';
const badges={
 'cf992c4c-8872-4e6f-870e-c9c2f35cf9cd':'/selo-natal-participante.svg',
 'c0393210-ef65-4872-939f-b6cc06bafae2':'/selo-amigo-oculto-sem-sombra.svg'
};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const tabs={agora:'Em andamento',encerrados:'Encerrados',proximos:'Próximos eventos'};
const sorts={recentes:'Mais recentes',populares:'Mais populares',curtidas:'Mais curtidas'};
const date=v=>new Date(v).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
const visible=`WITH viewer AS (SELECT profile_id,user_id FROM d1_social_actors WHERE token_hash=?1),
works AS (SELECT x.event_id,s.id,s.title,s.cover_url,s.created_at,s.rating,p.username
FROM story_event_entries x JOIN released_stories s ON s.id=x.story_id
JOIN profiles p ON p.id=s.author_id JOIN auth_accounts a ON a.id=p.user_id
WHERE a.account_status='active' AND p.moderation_hidden_at IS NULL AND p.is_private=0
AND NOT EXISTS(SELECT 1 FROM event_entry_removals r WHERE r.story_id=x.story_id AND r.event_id=x.event_id)
AND NOT EXISTS(SELECT 1 FROM chat_blocks b JOIN viewer v ON
(b.blocker_id=p.id AND b.blocked_id=v.profile_id) OR (b.blocked_id=p.id AND b.blocker_id=v.profile_id))
AND ((coalesce(s.work_has_ai,0)=0 AND coalesce(s.cover_has_ai,0)=0)
 OR NOT EXISTS(SELECT 1 FROM reader_ai_filters f JOIN viewer v ON f.user_id=v.user_id)))`;
const list=visible+` SELECT e.id,e.title,e.description,e.starts_at,e.ends_at,
CASE WHEN julianday(e.ends_at)<=julianday('now') THEN 'encerrados' WHEN julianday(e.starts_at)>julianday('now') THEN 'proximos' ELSE 'agora' END phase,
json_extract(e.details,'$.images[0].id') art,count(w.id) n
FROM story_events e LEFT JOIN works w ON w.event_id=e.id AND julianday(e.starts_at)<=julianday('now')
WHERE e.active=1 GROUP BY e.id ORDER BY phase, julianday(e.starts_at) DESC`;
const books=visible+` SELECT w.*,(SELECT count(*) FROM story_likes WHERE story_id=w.id) likes,
(SELECT count(*) FROM story_daily_engagement WHERE story_id=w.id AND read=1) reads
FROM works w JOIN story_events e ON e.id=w.event_id WHERE e.active=1 AND e.id=?2 AND julianday(e.starts_at)<=julianday('now')`;
const style=`
.na{font:inherit;line-height:1.45;color:inherit;margin:2rem auto;max-width:1080px}
.na *{box-sizing:border-box}.na a{color:inherit;text-decoration:none}.na a:hover{text-decoration:underline}
.na h1,.na h2,.na p{margin:0}.na h2{font-size:1.5rem}.na h1{font-size:clamp(1.8rem,6vw,3rem);line-height:1.12}
.na small{opacity:.83}.na .row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:16px}
.na .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:14px}
.na .edition{position:relative;overflow:hidden;isolation:isolate;display:flex;flex-direction:column;justify-content:space-between;min-height:196px;padding:18px;border-radius:20px;color:white;background:linear-gradient(125deg,#672e57,#262044)}
.na .edition:after,.na .art{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.na .edition:after{content:"";background:linear-gradient(100deg,#170f23ed,#170f2340),linear-gradient(transparent,#170f23e0);z-index:-1}
.na .seal{width:64px;height:64px;object-fit:contain}.na .edition b{font-size:1.3rem;display:block}
.na .chip{font-size:.82rem;padding:7px 12px;background:#22132de6;color:#fff;border-radius:99px}
.na nav{display:flex;gap:7px;flex-wrap:wrap;margin:24px 0}.na nav a{padding:10px 14px;border-radius:24px;background:#ffffff12;font-size:.9rem}
.na nav a[aria-current]{background:#ffc3dd;color:#36172b;font-weight:bold}
.na .books{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(42%,158px),1fr));gap:24px 15px}
.na .books a{overflow-wrap:anywhere;display:grid;align-content:start;gap:5px}
.na .cover{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:12px;background:linear-gradient(145deg,#713653,#34274a)}
.na .link{color:var(--ui-accent,#ffc3dd);font-weight:600;font-size:.92rem}
`;
function cards(events){
 return '<div class="grid">'+events.map(e=>`<a class="edition" href="${root}?evento=${esc(e.id)}">
 ${e.art?'<img class="art" loading="lazy" alt="" src="'+root+'/arte?id='+esc(e.id)+'">':''}
 <div class="row"><span class="chip">${tabs[e.phase]} · ${date(e.starts_at).slice(-4)}</span>
 ${badges[e.id]?'<img class="seal" alt="" src="'+badges[e.id]+'">':''}</div>
 <div><b>${esc(e.title)}</b>${e.phase==='proximos'?'Começa em '+date(e.starts_at):e.n+(e.n===1?' obra':' obras')+' · Ver coleção'} →</div></a>`).join('')+'</div>';
}
function nav(map,current,prefix){
 return '<nav>'+Object.entries(map).map(([key,label])=>`<a ${current===key?'aria-current="page"':''} href="${root}?${prefix}${key}">${label}</a>`).join('')+'</nav>';
}
function book(w){
 const cover=w.cover_url?.startsWith('/api/content-media?')?w.cover_url+'&variant=cover':'';
 return `<a href="/historia/${esc(w.id)}">${cover?'<img loading="lazy" class="cover" alt="" src="'+esc(cover)+'">':'<span class="cover"></span>'}
 <b>${esc(w.title)}</b><small>@${esc(w.username)} · ${esc(w.rating)}</small><small>${w.likes} curtidas · ${w.reads} leituras</small></a>`;
}
function mount(){
 let pending=false;
 function check(){
  if(location.pathname!='/inicio' || pending || document.getElementById('na-home'))return;
  const container=document.querySelector('main.discovery-home #continuar-lendo')?.parentElement;
  if(!container)return;
  pending=true;
  const section=document.createElement('section');
  section.id='na-home';section.className='na';
  container.insertBefore(section,container.querySelector(':scope > p.mt-10'));
  section.innerHTML='<div class="row"><h2>Eventos Literários</h2><a class="link" href="/acervo-literario">Ver todos os eventos →</a></div>';
  fetch('/acervo-literario/destaques').then(r=>r.ok?r.text():'').then(html=>{
   if(html.startsWith('<style>'))section.insertAdjacentHTML('beforeend',html);
  }).catch(()=>{}).finally(()=>{pending=false;if(!section.isConnected)check()});
 }
 let queued=false;
 new MutationObserver(()=>{if(!queued&&location.pathname==='/inicio'&&!document.getElementById('na-home')){
  queued=true;requestAnimationFrame(()=>{queued=false;check()});
 }}).observe(document.documentElement,{childList:true,subtree:true});
 check();
}
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Type':'text/html;charset=utf-8',"Content-Security-Policy":"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"};
async function render(req,env){
 const {pathname,searchParams:q}=new URL(req.url);
 if(req.method!=='GET')return new Response(null,{status:405});
 if(pathname===root+'/home.js')return new Response('('+mount.toString()+')();('+nookMeLink.toString()+')();('+nookCastLink.toString()+')()',{headers:{'Content-Type':'application/javascript;charset=utf-8','Cache-Control':'public,max-age=300'}});
 const db=env.DB;
 if(pathname===root+'/arte'){
  const id=q.get('id');
  const r=await db.prepare("SELECT json_extract(details,'$.images[0]') art FROM story_events WHERE active=1 AND id=?").bind(id).first();
  const art=JSON.parse(r?.art||'null'),ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[art?.type];
  if(!ext||!/^[-a-f0-9]{36}$/i.test(art.id))return new Response(null,{status:404});
  const obj=await env.ART.get('chapter-media/events/'+id+'/'+art.id+'.'+ext);
  return obj?new Response(obj.body,{headers:{'Content-Type':art.type,'Cache-Control':'public,max-age=300','X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404});
 }
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1];
 const hash=token?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join(''):null;
 const events=(await db.prepare(list).bind(hash).all()).results;
 if(pathname===root+'/destaques')return new Response('<style>'+style+'</style>'+cards(events.slice(0,4)),{headers});
 const event=events.find(e=>e.id===q.get('evento'));
 let body='';
 if(!event){
  const phase=Object.hasOwn(tabs,q.get('aba'))?q.get('aba'):events[0]?.phase||'agora';
  const selected=events.filter(e=>e.phase===phase);
  body='<h1>Eventos Literários</h1><p style="margin-top:12px">Conheça as histórias de cada edição do Nooklie.</p>'+nav(tabs,phase,'aba=')+(selected.length?cards(selected):'<p>Nenhum evento nesta aba por enquanto.</p>');
 }else{
  const sort=Object.hasOwn(sorts,q.get('ordem'))?q.get('ordem'):'recentes';
  const rows=(await db.prepare(books).bind(hash,event.id).all()).results;
  rows.sort((a,b)=>(sort==='populares'?b.reads-a.reads:sort==='curtidas'?b.likes-a.likes:0)||Date.parse(b.created_at)-Date.parse(a.created_at)||a.id.localeCompare(b.id));
  body=`<a class="link" href="${root}?aba=${event.phase}">← ${tabs[event.phase]}</a>
  <h1 style="margin:18px 0 8px">${esc(event.title)}</h1>
  <p>${date(event.starts_at)} a ${date(event.ends_at)} · ${rows.length} ${rows.length===1?'obra':'obras'}</p>
  ${event.description?'<details style="margin:16px 0"><summary style="cursor:pointer">Sobre a edição</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:10px">'+esc(event.description)+'</p></details>':''}
  ${event.phase!=='encerrados'?'<p><a class="link" href="/eventos?evento='+esc(event.id)+'">Consultar evento →</a></p>':''}
  ${nav(sorts,sort,'evento='+esc(event.id)+'&amp;ordem=')}
  ${rows.length?'<div class="books">'+rows.map(book).join('')+'</div>':'<p>Ainda não há obras disponíveis nesta coleção.</p>'}`;
 }
 return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Eventos Literários · Nooklie</title><style>body{background:#151019;color:#fff4fa;font:16px system-ui;margin:0;padding:0 18px 44px}${style}${exeStyle(req)}</style><main class="na"><div class="row" style="margin-bottom:36px"><a class="link" href="/inicio">← Início</a><a href="/eventos">Calendário e inscrições →</a></div>${body}</main></html>`,{headers});
}
export default {async fetch(req,env){
 try{return await render(req,env)}catch(err){console.error('Acervo',err.message);return new Response('Acervo temporariamente indisponível. Tente novamente.',{headers,status:503})}
}};

function nookMeLink(){
 function add(){
  const nav=document.querySelector('nav[aria-label="Criar uma obra"]')
  if(!nav||nav.querySelector('a[href="/nookme"]'))return
  const a=document.createElement('a')
  a.href='/nookme'
  a.className=nav.querySelector('a')?.className||''
  a.style.gridColumn='1/-1'
  a.innerHTML='<strong class="text-base font-extrabold sm:text-xl">NookMe</strong><span class="text-sm leading-5 opacity-75">Guarde um universo só para você.</span>'
  nav.append(a)
 }
 add()
 new MutationObserver(()=>{if(location.pathname==='/escrever')add()}).observe(document.body,{subtree:true,childList:true})
}

function nookCastLink(){
 function add(){
  for(const nav of document.querySelectorAll('nav[aria-label="Criar uma obra"]')){
   if(nav.querySelector('a[href^="/nookcast"]'))continue
   const a=document.createElement('a')
   a.href='/nookcast?tab=create'
   a.className=nav.querySelector('a')?.className||''
   a.style.gridColumn='1/-1'
   a.innerHTML='<strong class="text-base font-extrabold sm:text-xl">Criar Apply Fic</strong><span class="text-sm leading-5 opacity-75">NookCast · Abra vagas e escolha o elenco da sua história.</span>'
   nav.insertBefore(a,nav.querySelector('a[href="/nookme"]')||null)
  }
  for(const au of document.querySelectorAll('a[href="/criar-au"]')){
   if(au.closest('nav[aria-label="Criar uma obra"]')||(au.closest('ul')||au.parentElement).querySelector('a[href="/nookcast"]'))continue
   const a=document.createElement('a')
   a.href='/nookcast'
   a.className=au.className
   a.textContent='Apply Fics'
   if(au.parentElement.tagName==='LI'){
    const li=document.createElement('li')
    li.append(a)
    au.parentElement.after(li)
   }else au.after(a)
  }
 }
 let pending=false
 add()
 new MutationObserver(()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;add()})}}).observe(document.body,{subtree:true,childList:true})
}


function exeStyle(req){
 if(!/(?:^|;\s*)nooklie_exe=1(?:;|$)/.test(req.headers.get('cookie')||''))return ''
 return `
:root,body{color-scheme:light;--card:#eee;--line:#888;--accent:#161960;--pink:#161960;--muted:#444456;--up:inset 2px 2px white,inset -2px -2px #222,inset -3px -3px #858585;--in:inset 2px 2px #444,inset -2px -2px white,inset 3px 3px #888}
html{min-height:100%;background:radial-gradient(1px 1px at 23px 15px,white 99%,transparent) 0 0/81px 99px,linear-gradient(#464895,#a497d9 60%,#f9c5e2)}
body{max-width:1060px;margin:auto;font-family:Tahoma,Arial,sans-serif;background:#c4c4c4;color:#17172c;box-shadow:var(--up);min-height:100vh}
body header,.na>.row:first-child{padding:10px;background:#161960;color:white;font:bold 16px 'Courier New',monospace;box-shadow:var(--up)}
body header a:not(.btn),body .na>.row:first-child a{color:white}
body :is(.hero,.book,.edition,.empty,.slot,.answer,.member,article,dialog,.tools){background:#eee;color:#17172c;box-shadow:var(--in);border-radius:0}
body :is(.btn,button,.chip,.na .chip){background:#c4c4c4;color:#161960;box-shadow:var(--up);border:0;border-radius:0}
body :is(.primary,.active,button[aria-pressed=true]){background:#161960;color:white}
body :is(input,textarea,select){background:white;color:#17172c;box-shadow:var(--in);border-radius:0}
body :is(label,small,.intro,.meta,.eyebrow,.na p,.na small){color:#444456}
body .na :is(.link,h1,h2,h3,.edition a),body main a:not(.btn,.chip){color:#161960}
body .na>.row:first-child a.link{color:white}
`
}
