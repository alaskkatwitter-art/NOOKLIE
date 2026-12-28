import worker from './dist.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
const db=new DatabaseSync(':memory:')
db.exec('create table profiles(id text primary key);create table d1_social_actors(token_hash text,profile_id text);'+readFileSync('schema.sql','utf8'))
for(const x of ['one','two']){
 db.prepare('insert into profiles values(?)').run(x)
 db.prepare('insert into d1_social_actors values(?,?)').run(createHash('sha256').update(x).digest('hex'),x)
}
const DB={prepare:q=>({bind:(...v)=>({first:()=>db.prepare(q).get(...v),all:()=>({results:db.prepare(q).all(...v)}),run:()=>({meta:db.prepare(q).run(...v)})})})}
db.exec("CREATE TABLE stories(id,title,author_id,release_at,moderation_hidden_at,created_at);CREATE TABLE chapters(story_id);INSERT INTO stories VALUES('a','Destino','one','infinity',NULL,1)")
let drafts=0
const origin='https://nooklie.app',url=origin+'/nookme'
const call=(who,path='',body)=>worker.fetch(new Request(url+'/books'+path,{headers:{origin,cookie:'toriland_session='+who,'content-type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body)}),{DB})
const path='?id='+crypto.randomUUID(),b={owner:'one',summary:'{}',payload:'hidden',rev:0}
assert.equal((await call('none')).status,401)
assert.equal((await call('one',path,b)).status,200)
assert.equal((await call('two',path)).status,404)
assert.equal((await call('two',path,{...b,rev:1})).status,400)
assert.equal((await call('two',path,{...b,owner:'two',rev:1})).status,409)
assert.equal((await call('two',path,{owner:'two',remove:true,rev:1})).status,409)
assert.equal((await call('one',path,b)).status,409)
assert.equal((await (await call('two')).json()).books.length,0)
assert.equal((await call('one',path,{owner:'one',rev:1,remove:true})).status,200)
console.log('isolamento OK')
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']})
try{
const page=await browser.newPage({viewport:{width:360,height:760}})
page.setDefaultTimeout(4000)
page.on('pageerror',e=>console.log(e.message))
page.on('dialog',async d=>{console.log(d.message());await d.accept()})
await page.route('**/*',async route=>{
 const q=route.request()
 if(q.url().endsWith('/api/chapters/create')){
  const data=q.postDataJSON()
  assert.equal(data.publication_status,'draft')
  assert.equal(data.story_id,'a')
  drafts++
  return route.fulfill({json:{publication_status:'draft',published:false},status:201})
 }
 const r=await worker.fetch(new Request(q.url(),{method:q.method(),headers:{...q.headers(),cookie:'toriland_session=one'},body:q.postData()}),{DB})
 await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()})
})
await page.goto(url)
const click=s=>page.click(s),fill=(s,v)=>page.fill(s,v)
await click('#new')
await fill('#title','Jardim')
await fill('.paper','Meu segredo')
await click('#add')
await fill('.paper','Outra página')
await page.waitForSelector('text=Salvo só para mim')
await click('#read');await click('#prev');await page.waitForSelector('text=Meu segredo')
await click('#edit')
await page.locator('summary').last().evaluate(e=>e.parentElement.parentElement.open=true)
await click('#lock')
const unlock=async()=>{await fill('dialog input','senha-teste-unica');await click('dialog .primary')}
await unlock()
await page.waitForSelector('text=Salvo só para mim')
await click('#back')
await page.reload()
await click('.book')
await unlock()
await page.waitForSelector('.paper')
assert.equal(await page.innerText('.paper'),'Meu segredo')
assert.equal(await page.evaluate(()=>document.body.scrollWidth),360)
await page.locator('summary').nth(1).click()
const event=page.waitForEvent('download')
await click('#epub')
await (await event).saveAs('/tmp/nooktest.epub')
await page.locator('summary').last().click()
await click('#targetsBtn')
await click('#targets button')
await page.waitForSelector('#targets a')
assert.equal(drafts,2)
console.log('mobile, leitura, senha, EPUB OK')
}finally{await browser.close()}
