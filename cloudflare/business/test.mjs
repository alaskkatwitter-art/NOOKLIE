import worker from '/tmp/business.mjs'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec(`create table team_roles(id,department_id,status); create table departments(id,status);create table auth_accounts(id text primary key,account_status);create table team_memberships(user_id,role_id,department_id,status);create table platform_admins(user_id);create table user_notifications(id primary key,user_id,notification_type,title,body,href,source_key); create table profiles(id,user_id,username,moderation_hidden_at);create table auth_sessions(user_id,token_hash,expires_at);
insert into auth_accounts values ('a','active'),('b','active');insert into profiles values('aa','a','alice',null),('bb','b','bea',null);insert into platform_admins values('a');insert into departments values(1,'active');insert into team_roles values(1,1,'active');`)
const DB={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)}}}}}
for(const id of ['a','b'])db.prepare("insert into auth_sessions values (?,?,'2099-01-01')").run(id,Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(id))).toString('hex'))
for(const file of ['schema','integration','welcome','welcome'])db.exec(fs.readFileSync(file+'.sql','utf8'))
const get=(id,path='',body)=>worker.fetch(new Request('https://nooklie.app/nookbusiness'+path,{headers:{Cookie:'toriland_session='+id,Origin:'https://nooklie.app','X-Business':id,'Content-Length':'100'},method:body?'POST':'GET',body:JSON.stringify(body)}),{DB})
assert.equal((await get('b')).status,404)
db.exec("insert into team_memberships values('b',1,1,'active'),('a',1,1,'active')")
assert.equal((await get('b')).status,200)
const f=await (await get('a','/files',{chapters:[{title:'Test',text:'ok'}]})).json()
assert.equal((await get('b','/files/'+f.id)).status,404)
assert.equal((await (await get('a','/files')).json())[0].title,'Test')
db.exec("update team_memberships set status='removed'")
assert.equal((await get('b')).status,404)
db.exec("update team_memberships set status='active'")
assert.equal(db.prepare("select count(*) n from user_notifications").get().n,2)
for(const path of ['','/site.js','/app.js','/app.css'])fs.writeFileSync('/tmp/'+(path.slice(1)||'index.html'),await (await get('a',path)).text())
console.log('OK')
const set=(key,value)=>get('b','/settings',{key,value})
assert.equal((await set('profile_theme','invalid')).status,404)
assert.equal((await set('profile_theme','chuva')).status,200)
assert.equal((await set('app_theme','inverno')).status,200)
assert.equal((await (await get('b','/access')).json()).app_theme,'inverno')
assert.equal((await (await get('x','/profile?name=bea')).json()).profile_theme,'chuva')
db.exec("update team_memberships set status='removed'")
assert.equal((await set('profile_theme','inverno')).status,404)
assert.equal(await (await get('x','/profile?name=bea')).text(),'null')
