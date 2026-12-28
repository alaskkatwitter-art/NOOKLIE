import origin from './origin.js';
const client=CLIENT_SOURCE;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(status=400)=>json({error:'Não foi possível aplicar este assunto.'},status);
const valid=n=>Number.isInteger(n)&&n>=1&&n<=10;
const uuid=/^[0-9a-f-]{36}$/i;
async function viewer(req,db){
  const token=req.headers.get('cookie')?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1];
  if(!token)return null;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  return db.prepare(`SELECT profile_id id,token_hash hash,
    EXISTS(SELECT 1 FROM d1_mod_actor WHERE token_hash=?1 AND is_root=1)
    OR EXISTS(SELECT 1 FROM d1_mod_grants g JOIN departments d ON d.id=g.department_id
    WHERE g.token_hash=?1 AND g.code='moderation.manage' AND d.slug='moderacao' AND d.status='active') AS manage
    FROM d1_social_actors WHERE token_hash=?1`).bind(hash).first();
}
async function save(db,user,id,subject,moderating){
  const sql=moderating
    ? 'SELECT id,?2 FROM nook_posts WHERE id=?1 ON CONFLICT(post) DO UPDATE SET subject=excluded.subject'
    : 'SELECT id,?2 FROM nook_posts WHERE id=?1 AND user_id=?3 ON CONFLICT(post) DO NOTHING';
  return db.prepare('INSERT INTO feed_subjects(post,subject) '+sql).bind(id,subject,...(moderating?[]:[user.id])).run();
}
async function route(req,db){
  const {pathname:p,searchParams:q}=new URL(req.url);
  if(p==='/feed-assuntos-v2.js'||p==='/feed-assuntos-v1.js')return new Response(client,{headers:{'Content-Type':'application/javascript;charset=utf-8','Cache-Control':'public,max-age=300'}});
  if(req.method==='POST'&&p==='/api/feed/assunto'){
    if(req.headers.get('origin')!=='https://nooklie.app')return fail(403);
    const user=await viewer(req,db);
    if(!user?.manage)return fail(403);
    const {id,subject}=await req.json().catch(()=>({}))||{};
    if(!uuid.test(id)||!valid(subject))return fail();
    const out=await save(db,user,id,subject,true);
    return out.meta.changes?json({ok:true}):fail(404);
  }
  if(req.method==='POST'&&/^\/api\/nook-posts(\/(attachments|nookreads|reposts))?$/.test(p)&&req.headers.has('x-feed-subject')){
    const subject=Number(req.headers.get('x-feed-subject'));
    if(!valid(subject)||req.headers.get('origin')!=='https://nooklie.app')return fail();
    const user=await viewer(req,db);
    if(!user)return fail(401);
    const response=await origin.fetch(req);
    if(response.ok&&response.status!==202){
      try{
        const data=await response.clone().json();
        const id=data.post?.id||data.quote_id||data.id;
        if(uuid.test(id))await save(db,user,id,subject,false);
      }catch{console.error('Falha ao registrar assunto após publicação');return json({...await response.json(),subjectFailed:true},response.status)}
    }
    return response;
  }
  if(req.method==='GET'&&p==='/api/feed'){
    const subject=Number(q.get('assunto'));
    const user=await viewer(req,db);
    if(!user)return json({error:'Entre para ver o feed.'},401);
    let data;
    if(q.has('assunto')){
      const club=q.get('club'),scope=q.get('scope'),tag=normalizeHashtag(q.get('tag')||'');
      const cursor=q.get('before')?.match(/^(\d{1,15}):((?:post|repost):[0-9a-f-]{36})$/);
      if(!valid(subject)||(scope&&scope!=='following')||(q.get('tag')&&!tag)||(q.get('before')&&!cursor))return fail();
      if(club&&(!uuid.test(club)||!await db.prepare("SELECT 1 FROM writing_club_members WHERE club_id=? AND profile_id=? AND status='active'").bind(club,user.id).first()))return fail(403);
      data=await readD1Feed(db,user.hash,scope==='following',tag,cursor?{time:+cursor[1],key:cursor[2]}:null,20,undefined,undefined,undefined,club||undefined,subject);
      for(const post of data.posts)post.subject=subject;
    }else{
      const response=await origin.fetch(req);
      if(!response.ok)return response;
      try{
        data=await response.clone().json();
        const rows=await db.prepare('SELECT post,subject FROM feed_subjects WHERE post IN (SELECT value FROM json_each(?))').bind(JSON.stringify(data.posts.map(x=>x.id))).all();
        const map=new Map(rows.results.map(x=>[x.post,x.subject]));
        for(const post of data.posts)post.subject=map.get(post.id)||10;
      }catch{return response}
    }
    return json({...data,canManageSubjects:!!user.manage});
  }
  const response=await origin.fetch(req);
  if(req.method!=='GET'||response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return response;
  return new HTMLRewriter().on('head',{element(e){e.prepend('<script src="/feed-assuntos-v2.js"></script><script defer src="/acervo-literario/home.js"></script>',{html:true})}}).transform(response);
}
export default {async fetch(req,env){
  try{return await route(req,env.DB)}catch(e){console.error('Assuntos',e.message?.slice(0,130));return fail(503)}
}};
