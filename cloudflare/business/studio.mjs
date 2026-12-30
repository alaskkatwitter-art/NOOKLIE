const between=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
// Only accept small, static WebP files. No external URLs or user markup.
function asset(x){
 if(typeof x!=='string'||x.length>48000||!/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(x))return false
 const s=atob(x.slice(23))
 const num=(i,n)=>Array.from(s.slice(i,i+n)).reduceRight((v,c)=>256*v+c.charCodeAt(0),0)
 if(!s.startsWith('RIFF')||num(4,4)+8!==s.length||s.slice(8,12)!=='WEBP')return false
 let images=0
 for(let i=12;i<s.length;){
  const type=s.slice(i,i+4),len=num(i+4,4),p=i+8
  if(len<1||p+len>s.length)return false
  if(type==='VP8X'){
   if(len!==10||(num(p,1)&2)||num(p+4,3)>=384||num(p+7,3)>=384)return false
  }else if(type==='VP8 '){
   if(len<10||(num(p+6,2)&16383)>384||(num(p+8,2)&16383)>384)return false
   images++
  }else if(type==='VP8L'){
   if(len<5||(num(p+1,2)&16383)>=384||((num(p+2,3)>>6)&16383)>=384)return false
   images++
  }else if(type!=='ALPH'&&type!=='ICCP')return false
  i=p+len+(len%2)
 }
 return images===1
}
function valid(d){
 return d&&Object.keys(d).every(k=>['paper','frame','items','assets','papers','retro','readBio','fontColor'].includes(k))&&
 (!Object.hasOwn(d,'fontColor')||(typeof d.fontColor==='string'&&/^#[0-9a-f]{6}$/i.test(d.fontColor)))&&
 (!Object.hasOwn(d,'readBio')||typeof d.readBio==='boolean')&&
 (!Object.hasOwn(d,'retro')||typeof d.retro==='boolean')&&
 (!Object.hasOwn(d,'papers')||(Array.isArray(d.papers)&&between(d.papers.length,8,9)&&d.papers.every(x=>between(x,0,5))))&&
 between(d.paper,0,5)&&between(d.frame,0,5)&&
 Array.isArray(d.assets)&&d.assets.length<=8&&d.assets.every(asset)&&
 Array.isArray(d.items)&&d.items.length<=20&&d.items.every(i=>Array.isArray(i)&&between(i.length,8,11)&&
 i.every((v,k)=>between(v,...[[0,11+d.assets.length],[0,100],[0,100],[5,i[8]===8&&i[10]===1?100:45],[-180,180],[10,100],[0,1],[0,1],[0,8],[0,3],[1,1]][k])))
}
export async function handleStudio(req,db,token,url,json,send,script){
 if(url.pathname==='/nookbusiness/studio.js')return send(script,'application/javascript')
 const hash=token?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join(''):''
 const session=`SELECT p.id FROM auth_sessions s JOIN auth_accounts a ON a.id=s.user_id JOIN profiles p ON p.user_id=a.id
 WHERE s.token_hash=? AND julianday(s.expires_at)>julianday('now') AND a.account_status='active' AND p.moderation_hidden_at IS NULL`
 if(req.method==='GET'&&url.searchParams.has('name')){
  const name=url.searchParams.get('name')
  if(!/^[a-z0-9_]{1,40}$/i.test(name))return json(null)
  const row=await db.prepare(`WITH viewer AS (${session})
   SELECT n.active FROM profiles p JOIN auth_accounts a ON a.id=p.user_id JOIN nookstudio_profiles n ON n.profile_id=p.id
   LEFT JOIN viewer v ON 1=1 WHERE p.username=? COLLATE NOCASE AND p.moderation_hidden_at IS NULL AND a.account_status='active'
   AND (n.published=1 OR p.id=v.id)
   AND (coalesce(p.is_private,0)=0 OR p.id=v.id OR EXISTS(SELECT 1 FROM follows WHERE follower_id=v.id AND following_id=p.id))
   AND NOT EXISTS(SELECT 1 FROM chat_blocks WHERE (blocker_id=v.id AND blocked_id=p.id) OR (blocker_id=p.id AND blocked_id=v.id))`).bind(hash,name).first()
  return json(row?JSON.parse(row.active):null)
 }
 const user=hash&&await db.prepare(session).bind(hash).first()
 if(!user)return send('Entre novamente.','text/plain',401)
 if(req.method==='GET'){
  const row=await db.prepare('SELECT * FROM nookstudio_profiles WHERE profile_id=?').bind(user.id).first()
  return json({owner:user.id,published:!!row?.published,revision:row?.revision||0,active:JSON.parse(row?.active||'null'),slots:JSON.parse(row?.slots||'[null,null,null]')})
 }
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('X-Studio')!==user.id)return send('Acesso negado','text/plain',403)
 const bad=()=>send('Verifique as imagens e o tamanho da colagem.','text/plain',400)
 if(Number(req.headers.get('Content-Length')||Infinity)>461000)return bad()
 let d
 try{
  d=await req.json()
  if(!between(d.revision,0,2147483646)||!Array.isArray(d.slots)||d.slots.length!==3||
    ![d.active,...d.slots].every(v=>v===null||(valid(v)&&JSON.stringify(v).length<=115000)))return bad()
 }catch{return bad()}
 const slots=JSON.stringify(d.slots)
 const apply=d.mode==='publish'||d.mode==='clear'
 if(d.mode!==undefined&&!apply&&d.mode!=='save')return bad()
 const active=d.mode==='publish'?JSON.stringify(d.active):'null'
 const published=Number(active!=='null')
 const result=d.revision===0?await db.prepare('INSERT OR IGNORE INTO nookstudio_profiles(profile_id,revision,active,slots,published) VALUES(?,1,?,?,?)').bind(user.id,active,slots,published).run():
 apply?await db.prepare('UPDATE nookstudio_profiles SET active=?,slots=?,published=?,revision=revision+1 WHERE profile_id=? AND revision=?').bind(active,slots,published,user.id,d.revision).run():
 await db.prepare('UPDATE nookstudio_profiles SET slots=?,revision=revision+1 WHERE profile_id=? AND revision=?').bind(slots,user.id,d.revision).run()
 return (result.meta?.changes??result.changes)===1?json(d.revision+1):send('Perfil atualizado em outra aba. Recarregue.','text/plain',409)
}
