import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
const respond = (data:object,status=200)=>Response.json(data,{status,headers:privateHeaders});
export async function GET(request:Request){return handle(request,false);}
export async function PUT(request:Request){return handle(request,true);}
async function handle(request:Request,write:boolean){
 try{
  if(write&&!sameOrigin(request))return respond({error:'Acesso restrito.'},403);
  const auth=await getAuthenticatedUserContext();
  if(!auth)return respond({error:'Entre para acessar seu planejamento.'},401);
  const db=getD1PreviewDatabase('auth');
  if(!db)return respond({error:'Planejamento temporariamente indisponível.'},503);
  const id=new URL(request.url).searchParams.get('story');
  if(!id||!uuid.test(id))return respond({error:'História inválida.'},400);
  const owner=await db.prepare(`SELECT s.id FROM stories s JOIN d1_social_actors a ON a.profile_id=s.author_id WHERE a.token_hash=? AND s.id=?`).bind(auth.sessionTokenHash,id).first();
  if(!owner)return respond({error:'Planejamento indisponível.'},404);
  if(!write){const row=await db.prepare('SELECT content,updated_at FROM story_planning WHERE story_id=?').bind(id).first<{content:string;updated_at:string}>();return respond({plan:row?JSON.parse(row.content):null,updated_at:row?.updated_at});}
  const raw=await request.text();
  if(raw.length>150000)return respond({error:'Planejamento muito extenso.'},413);
  const plan=JSON.parse(raw);
  if(!plan||typeof plan!=='object'||Array.isArray(plan))return respond({error:'Planejamento inválido.'},400);
  for(const key of ['plot','characters','chapters','notes','external'])if(typeof plan[key]!=='string'||plan[key].length>30000)return respond({error:'Campo inválido.'},400);
  if(plan.external){let u;try{u=new URL(plan.external);}catch{return respond({error:'Link inválido.'},400);}if(!['https:','http:'].includes(u.protocol))return respond({error:'Use um link HTTP ou HTTPS.'},400);}
  if(!Number.isInteger(plan.goal)||plan.goal<0||plan.goal>10000000||!Number.isInteger(plan.words)||plan.words<0||plan.words>10000000)return respond({error:'Meta inválida.'},400);
  if(!Array.isArray(plan.tasks)||plan.tasks.length>200||plan.tasks.some((t: {title:unknown;done:unknown;date:unknown})=>!t||typeof t.title!=='string'||t.title.length>300||typeof t.done!=='boolean'||typeof t.date!=='string'||(t.date!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(t.date))))return respond({error:'Tarefa inválida.'},400);
  await db.prepare(`INSERT INTO story_planning(story_id,content,updated_at) VALUES(?,?,datetime('now')) ON CONFLICT(story_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at`).bind(id,JSON.stringify(plan)).run();
  return respond({saved:true});
 }catch{return respond({error:'Não foi possível acessar o planejamento. Tente novamente.'},500);}
}
