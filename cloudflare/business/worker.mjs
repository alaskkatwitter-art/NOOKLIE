import boot from './boot.txt'
import {js,css} from './assets.mjs'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'"}
const send=(data,type='text/plain',status=200)=>new Response(data,{headers:{...headers,'Content-Type':type+'; charset=utf-8'},status})
const json=x=>send(JSON.stringify(x??null),'application/json')
const missing=()=>send('Área exclusiva da equipe ativa. Entre na sua conta no Nooklie.','text/plain',404)
export default {async fetch(request,{DB}){
 const url=new URL(request.url), path=url.pathname.slice('/nookbusiness'.length)
 const token=request.headers.get('cookie')?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1]
 if(url.hostname!=='nooklie.app')return missing()
 if(request.method==='GET'){
 if(path==='/site.js')return send(boot,'application/javascript')
 if(path==='/profile'){
   const name=url.searchParams.get('name')||''
   if(!/^[a-z0-9_]{1,40}$/i.test(name))return json(null)
   return json(await DB.prepare(`SELECT b.profile_theme FROM profiles p JOIN nookbusiness_members m ON m.user_id=p.user_id
    JOIN nookbusiness_settings b ON b.user_id=m.user_id WHERE p.username=? COLLATE NOCASE AND p.moderation_hidden_at IS NULL AND b.profile_theme<>''`).bind(name).first())
 }
 if(path.startsWith('/temas/')){
  const theme=await DB.prepare('SELECT svg FROM plans_pilot_theme_assets WHERE slug=?').bind(path.slice(7)).first()
  if(!theme)return missing()
  const res=send(url.searchParams.get('movimento')==='0'?theme.svg.replace(/<style>[\s\S]*?<\/style>/g,''):theme.svg,'image/svg+xml')
  res.headers.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox")
  return res
 }

 }
 const outside=()=>path==='/access'&&request.method==='GET'?json(null):missing()
 if(!token)return outside()
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('')
 const user=await DB.prepare(`SELECT s.user_id id,p.id profile FROM auth_sessions s JOIN nookbusiness_members m ON m.user_id=s.user_id
 JOIN profiles p ON p.user_id=s.user_id WHERE s.token_hash=? AND julianday(s.expires_at)>julianday('now')`).bind(hash).first()
 if(!user)return outside()
 if(request.method==='POST'){
   if(request.headers.get('Origin')!==url.origin||request.headers.get('X-Business')!==user.id||!['/files','/settings'].includes(path))return missing()
   if(Number(request.headers.get('Content-Length')||Infinity)>500200)return send('Limite de tamanho','text/plain',413)
   const data=await request.json()
   if(path==='/settings'){
    const {key,value}=data
    if(!['app_theme','profile_theme','radar','notes','alerts'].includes(key)||typeof value!=='string'||value.length>60000)return missing()
    if(key.endsWith('_theme')){
      if(value&&!['inverno','primavera','chuva','rosa-perola','lua-e-cosmos'].includes(value))return missing()
    }else{
      let parsed
      try{parsed=JSON.parse(value)}catch{return missing()}
      if(!parsed||typeof parsed!=='object'||(key==='radar'?(!Array.isArray(parsed)||parsed.some(v=>typeof v!=='string'||!v.startsWith('?'))):Array.isArray(parsed)))return missing()
    }
    await DB.prepare(`INSERT INTO nookbusiness_settings(user_id,${key}) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET ${key}=excluded.${key}`).bind(user.id,value).run()
    return json(true)
   }
   if(typeof data.remove==='string'){
    await DB.prepare('DELETE FROM nookbusiness_files WHERE user_id=? AND id=?').bind(user.id,data.remove).run()
    return json(true)
   }
   if(!Array.isArray(data.chapters)||!data.chapters.length||data.chapters.some(c=>!c||typeof c.text!=='string'||typeof c.title!=='string'))return missing()
   const row=await DB.prepare('INSERT INTO nookbusiness_files(id,user_id,manuscript) SELECT ?,?,? WHERE (SELECT count(*) FROM nookbusiness_files WHERE user_id=?)<50 RETURNING id').bind(crypto.randomUUID(),user.id,JSON.stringify(data.chapters),user.id).first()
   return row?json(row):send('Arquivo cheio','text/plain',409)
 }
 if(request.method!=='GET')return missing()
 if(path==='/access')return json({id:user.id,...await DB.prepare('SELECT app_theme,profile_theme FROM nookbusiness_settings WHERE user_id=?').bind(user.id).first()})
 if(path==='/prefs')return json(await DB.prepare('SELECT radar,notes,alerts FROM nookbusiness_settings WHERE user_id=?').bind(user.id).first()||{})
 if(path==='/highlights')return json((await DB.prepare('SELECT id,quote,chapter_id FROM chapter_highlights WHERE profile_id=? ORDER BY rowid DESC LIMIT 500').bind(user.profile).all()).results)
 if(path==='/app.js'||path==='/app.css'){
  const bytes=Uint8Array.from(atob(path.endsWith('js')?js:css),c=>c.charCodeAt(0))
  return send(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),path.endsWith('js')?'application/javascript':'text/css')
 }
 if(path==='/report')return json((await DB.prepare(`SELECT s.title,count(distinct case when e.viewed=1 then e.reader_id end) views,
 count(distinct case when e.read=1 then e.reader_id end) readers,count(distinct case when e.read=1 then e.activity_day end) days
 FROM stories s LEFT JOIN story_daily_engagement e ON e.story_id=s.id AND e.activity_day>=date('now','-29 days') AND e.reader_id<>s.author_id
 WHERE s.author_id=? GROUP BY s.id ORDER BY readers DESC`).bind(user.profile).all()).results)
 if(path==='/files')return json((await DB.prepare(`SELECT id,created,json_extract(manuscript,'$[0].title') title FROM nookbusiness_files WHERE user_id=? ORDER BY created DESC`).bind(user.id).all()).results)
 if(path.startsWith('/files/')){
   const file=await DB.prepare('SELECT manuscript FROM nookbusiness_files WHERE user_id=? AND id=?').bind(user.id,path.slice(7)).first()
   return file?send(file.manuscript,'application/json'):missing()
 }
 if(path!==''&&path!=='/')return missing()
 return send(`<!doctype html><html lang="pt-BR"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>NookBusiness · Nooklie</title><style>body{background:#15111c;color:#fff4fa;font:16px/1.55 system-ui;margin:auto;padding:32px 18px;max-width:620px}a{display:block;background:#28212f;border-radius:14px;padding:16px;margin:10px 0;color:#ffcfdf;text-decoration:none}small{color:#efd09b}</style><small>EQUIPE OFICIAL · PLANO ATIVO</small><h1>NookBusiness</h1><p>Seus benefícios estão disponíveis nas respectivas páginas do Nooklie.</p>
 <a href="/configuracoes/perfil?aba=temas#meus-temas">Editar perfil · Meus temas</a>
 <a href="/configuracoes#temas-decorativos">Aparência · Temas decorativos</a>
 <a href="/minhas-historias">Minhas histórias · Relatório de leitura</a>
 <a href="/nookdocs">NookDocs · Versões, revisão e edição</a>
 <a href="/explorar">Explorar · Buscas salvas</a>
 <a href="/biblioteca">Biblioteca · Estantes, grifos e notas</a>
 <a href="/notificacoes">Notificações · Avisos por obra</a>
 <a href="/designers-e-servicos?tab=beta">Leitura beta · Rodadas de revisão</a>
 <a href="/ouvidoria">Ouvidoria · Suporte técnico</a>
 <a href="/">Voltar ao Nooklie</a></html>`,'text/html')
}}
