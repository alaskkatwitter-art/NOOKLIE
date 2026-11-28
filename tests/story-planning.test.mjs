import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/api/story-planning/route.ts',import.meta.url),'utf8');
function setup({signedIn=true,owner=true}={}){
 let stored=null,writes=0;
 const db={prepare(sql){return {bind(){return this;},async first(){if(sql.includes('JOIN d1_social_actors'))return owner?{id:'owned'}:null;return stored?{content:stored}:null;},async run(){writes++;return {success:true};}};}};
 const modules={
  '@/lib/auth/session':{getAuthenticatedUserContext:async()=>signedIn?{sessionTokenHash:'session'}:null},
  '@/lib/database/preview':{getD1PreviewDatabase:()=>db},
  '@/lib/chat/server':{privateHeaders:{'Cache-Control':'private, no-store'},sameOrigin:r=>r.headers.get('origin')==='https://nooklie.test',uuid:/^[a-f0-9-]{36}$/i},
 };
 const exports={};new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>modules[id],exports);
 return {api:exports,writes:()=>writes};
}
const url='https://nooklie.test/api/story-planning?story=11111111-1111-4111-8111-111111111111';
const plan={plot:'Segredo',characters:'',chapters:'',notes:'',external:'',goal:50000,words:300,tasks:[{title:'Revisão',done:false,date:'2026-12-01'}]};
function request(body,origin='https://nooklie.test'){return new Request(url,{method:'PUT',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});}
test('private planning rejects signed-out users and non-owners for reads and writes',async()=>{
 for(const [options,status] of [[{signedIn:false},401],[{owner:false},404]]){const s=setup(options);assert.equal((await s.api.GET(new Request(url))).status,status);assert.equal((await s.api.PUT(request(plan))).status,status);assert.equal(s.writes(),0);}
});
test('owner can save; CSRF, unsafe links, malformed tasks and limits are rejected',async()=>{
 const s=setup();assert.equal((await s.api.GET(new Request(url))).headers.get('cache-control'),'private, no-store');
 assert.equal((await s.api.PUT(request(plan))).status,200);
 assert.equal((await s.api.PUT(request(plan,'https://other.test'))).status,403);
 for(const body of [{...plan,external:'javascript:alert(1)'},{...plan,goal:-1},{...plan,tasks:[{title:'x',done:'yes',date:''}]},{...plan,notes:'x'.repeat(30001)}])assert.equal((await s.api.PUT(request(body))).status,400);
 assert.equal(s.writes(),1);
});
