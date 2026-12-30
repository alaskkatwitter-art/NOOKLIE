const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; img-src data: blob:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}
const json=(data,status=200)=>Response.json(data,{status,headers})
async function serve(req,{DB}){
 const {pathname,searchParams}=new URL(req.url)
 if(req.method==='GET'){
  if(/^\/nookme\/?$/.test(pathname))return new Response(PAGE.replace("</style>",()=>exeStyle(req)+"</style>"),{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
  if(pathname==='/nookme/app.js')return new Response(APP,{headers:{...headers,'Content-Type':'application/javascript;charset=utf-8'}})
 }
 if(pathname!=='/nookme/books')return json({},404)
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1]
 if(!token)return json({},401)
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('')
 const owner=(await DB.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?').bind(hash).first())?.profile_id
 if(!owner)return json({},401)
 const id=searchParams.get('id')
 if(req.method==='GET'){
  if(searchParams.has('targets'))return json({owner,stories:(await DB.prepare("SELECT id,title FROM stories s WHERE author_id=? AND release_at='infinity' AND moderation_hidden_at IS NULL AND NOT EXISTS(SELECT 1 FROM chapters c WHERE c.story_id=s.id) ORDER BY created_at DESC LIMIT 20").bind(owner).all()).results})
  if(searchParams.has('check'))return json({owner});if(!id)return json({owner,books:(await DB.prepare('SELECT id,summary,rev,changed FROM nookme_books WHERE owner=? ORDER BY changed DESC LIMIT 51 OFFSET ?').bind(owner,Math.max(0,Number(searchParams.get('offset'))|0)).all()).results})
  const row=await DB.prepare('SELECT rev,payload FROM nookme_books WHERE owner=? AND id=?').bind(owner,id).first()
  return row?json({owner,...row}):json({},404)
 }
 if(req.method!=='POST'||req.headers.get('origin')!=='https://nooklie.app'||req.headers.get('content-type')!=='application/json')return json({},403)
 if(+req.headers.get('content-length')>1900000)return json({},413)
 const b=await req.json().catch(()=>null)
 if(!b||b.owner!==owner||!Number.isSafeInteger(b.rev)||b.rev<0||!/^[a-f0-9-]{36}$/.test(id))return json({},400)
 let result
 if(b.remove)result=await DB.prepare('DELETE FROM nookme_books WHERE owner=? AND id=? AND rev=?').bind(owner,id,b.rev).run()
 else{
  if(typeof b.summary!=='string'||typeof b.payload!=='string'||!b.payload)return json({},400)
  if(b.summary.length>32000||b.payload.length>1800000)return json({},413)
  const fields=[b.summary,b.payload,Date.now(),owner,id]
  result=await (b.rev===0?DB.prepare('INSERT INTO nookme_books(summary,payload,changed,owner,id,rev) VALUES(?,?,?,?,?,1) ON CONFLICT DO NOTHING').bind(...fields):
  DB.prepare('UPDATE nookme_books SET summary=?,payload=?,changed=?,rev=rev+1 WHERE owner=? AND id=? AND rev=?').bind(...fields,b.rev)).run()
 }
 return result.meta.changes?json({rev:b.rev+1}):json({},409)
}
export default {async fetch(req,env){try{return await serve(req,env)}catch{return json({},503)}}}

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
