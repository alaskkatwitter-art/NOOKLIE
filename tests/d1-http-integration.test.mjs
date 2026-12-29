import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import {createRequire} from 'node:module';import path from 'node:path';import ts from 'typescript';
const nativeRequire=createRequire(import.meta.url),root=path.resolve(import.meta.dirname,'..');
function fixture(beforeMigration){const sqlite=new DatabaseSync(':memory:');for(const name of readdirSync(root+'/d1/migrations').filter(n=>n.endsWith('.sql')).sort()){beforeMigration?.(sqlite,name);sqlite.exec(readFileSync(root+'/d1/migrations/'+name,'utf8'));}sqlite.exec('PRAGMA foreign_keys=ON');const hash='a'.repeat(64),user='11000000-0000-4000-8000-000000000001',profile='11000000-0000-4000-8000-000000000002';sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)').run(user,'http_reader','synthetic','synthetic');sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(profile,user,'http_reader');sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').run('session',user,hash,'2099-01-01T00:00:00Z');let token=hash, sessionCookie=null;
const db={async batch(statements){
  sqlite.exec('BEGIN');
  try {
    const results=[];
    for (const statement of statements) results.push(await statement.run());
    sqlite.exec('COMMIT');
    return results;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
},prepare(sql){let params=[];return{bind(...p){params=p;return this;},async first(){return sqlite.prepare(sql).get(...params)??null;},async all(){return{success:true,results:sqlite.prepare(sql).all(...params)};},async run(){const s=sqlite.prepare(sql);if(s.columns().length){const results=s.all(...params);return{success:true,results,meta:{changes:/\bRETURNING\b/i.test(sql)?results.length:0}};}return{success:true,meta:{changes:Number(s.run(...params).changes)}};}};}};
const objects = new Map();
const mediaBucket = {
  async put(key, data, options) {
    if (objects.has(key)) return null;
    const bytes = Buffer.from(data);
    bytes.httpMetadata = options?.httpMetadata;
    objects.set(key, bytes);
    return {};
  },
  async get(key, options) {
    const bytes = objects.get(key);
    if (!bytes) return null;
    const range = options?.range;
    const blob = new Blob([range ? bytes.subarray(range.offset, range.offset + range.length) : bytes]);
    return { size: bytes.length, body: blob.stream(), blob: async () => blob,
      httpEtag: bytes.httpEtag, httpMetadata: bytes.httpMetadata };
  },
  async delete(keys) { for (const key of keys) objects.delete(key); },
};
const cache=new Map();function load(file){if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','exports',code)(name=>{if(name==='@/lib/auth/session')return{getSessionTokenHash:async()=>token,getAuthenticatedUserContext:async()=>token&&sqlite.prepare('SELECT user_id AS userId,token_hash AS sessionTokenHash FROM d1_social_actors WHERE token_hash=?').get(token)||null};if(name==='@/lib/chat/server')return{sameOrigin:request=>request.headers.get('origin')===new URL(request.url).origin,uuid:/^[a-f0-9-]{36}$/i,privateHeaders:{'Cache-Control':'no-store'},chatActor:()=>{throw Error('Supabase used in D1 path');}};if(name==='@/lib/media/r2-binding')return{getMediaBucket:()=>mediaBucket,getHistoricalMediaBucket:()=>mediaBucket};if(name==='@/lib/media/optimize-upload')return{optimizeUploadedImage:async bytes=>bytes};if(name==='@/lib/media/storage')return{mediaStorage:()=>{throw Error('Live media used in D1 path');},r2MediaResponse:async(bucket,path)=>{const data=objects.get(bucket+'/'+path);return data?new Response(data):null;}};if(name==='@/lib/database/preview'||name==='./preview')return{getD1PreviewDatabase:()=>db};if(name==='@/lib/database/d1')return{getD1Database:()=>db};if(name==='next/headers')return{cookies:async()=>({get:name=>name==='toriland_session'&&sessionCookie?{value:sessionCookie}:undefined})};if(name==='next/server')return{NextResponse:class extends Response{static json(body,options){const response=Response.json(body,options);response.cookies={set(cookie,value){const entry=typeof cookie==='string'?{name:cookie,value}:cookie;response.headers.set('Set-Cookie',entry.name+'='+entry.value);}};return response;}}};if(name==='@supabase/supabase-js')return{createClient:()=>({from(){throw Error('Supabase used in D1 path');}})};if(name.endsWith('.mjs')&&name.startsWith('@/'))return nativeRequire(root+'/'+name.slice(2));if(name.startsWith('@/'))return load(root+'/'+name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name.endsWith('.ts') ? name : name+'.ts'));return nativeRequire(name);},exports);return exports;}
const request=(url,method='GET',body,origin='https://preview.invalid')=>new Request('https://preview.invalid'+url,{method,headers:origin?{origin}:{},...(body===undefined?{}:{body:JSON.stringify(body)})});return{sqlite,db,load,request,hash,user,profile,objects,setToken:t=>token=t,setSessionCookie:value=>sessionCookie=value};}
test('D1 news HTTP preserves the UI contract, privacy and CSRF protection',async()=>{const f=fixture();try{const{d1NewsHttp}=f.load(root+'/lib/database/d1-news-http.ts');const post=await d1NewsHttp(f.request('/api/news/comments','POST',{article:'boas-vindas',body:'HTTP integration comment'}),'POST',f.db);assert.equal(post.status,201);const saved=(await post.json()).comment;assert.equal(saved.author.id,f.profile);assert.equal(saved.can_delete,true);assert.equal(typeof saved.author.verified,'boolean');const list=await d1NewsHttp(f.request('/api/news/comments?article=boas-vindas'),'GET',f.db);assert.equal((await list.json()).comments.length,1);assert.equal((await d1NewsHttp(f.request('/api/news/comments','DELETE',{article:'boas-vindas',id:saved.id},'https://foreign.invalid'),'DELETE',f.db)).status,403);assert.equal((await d1NewsHttp(f.request('/api/news/comments','DELETE',{article:'boas-vindas',id:saved.id}),'DELETE',f.db)).status,200);const after=await(await d1NewsHttp(f.request('/api/news/comments?article=boas-vindas'),'GET',f.db)).json();assert.equal(after.comments[0].body,null);assert.equal(after.comments[0].author,null);f.setToken(null);assert.equal((await d1NewsHttp(f.request('/api/news/comments','POST',{article:'boas-vindas',body:'anonymous'}),'POST',f.db)).status,401);}finally{f.sqlite.close();}});
test('D1 wiki HTTP keeps unapproved biography private and blocks cross-origin writes',async()=>{const f=fixture();try{const{d1WikiHttp}=f.load(root+'/lib/database/d1-wiki-http.ts');const body={action:'submit',name:'HTTP Character',universe:'HTTP Universe',biography:'A complete unapproved biography.',source:'https://example.com/source'};assert.equal((await d1WikiHttp(f.request('/api/characters','POST',body,'https://foreign.invalid'),'POST',f.db)).status,403);const posted=await d1WikiHttp(f.request('/api/characters','POST',body),'POST',f.db);assert.equal(posted.status,201);const data=await(await d1WikiHttp(f.request('/api/characters'),'GET',f.db)).json();assert.equal(data.characters.length,0);assert.equal(data.favorites.length,1);assert.equal(data.favorites[0].biography,undefined);assert.equal((await d1WikiHttp(f.request('/api/characters?pending=1'),'GET',f.db)).status,403);}finally{f.sqlite.close();}});
test('D1 theme route uses existing validator and compare-and-swap revisions',async()=>{const f=fixture();try{const route=f.load(root+'/app/api/profile/themes/route.ts');const empty=await(await route.GET()).json();assert.equal(empty.revision,0);const body={drafts:[],active:null,revision:0};assert.equal((await route.PUT(f.request('/api/profile/themes','PUT',body))).status,200);assert.equal((await route.PUT(f.request('/api/profile/themes','PUT',body))).status,409);assert.equal((await(await route.GET()).json()).revision,1);f.setToken(null);assert.equal((await route.GET()).status,401);}finally{f.sqlite.close();}});
test('D1 preview gate stays off by default and refuses production or missing isolation',()=>{const f=fixture(),keys=['NOOKLIE_D1_PREVIEW_FEATURES','NOOKLIE_D1_PREVIEW','NOOKLIE_CLOUDFLARE_PRODUCTION','NOOKLIE_D1_PRODUCTION'],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));try{const{getD1PreviewDatabase}=f.load(root+'/lib/database/preview.ts');for(const k of keys)delete process.env[k];assert.equal(getD1PreviewDatabase('news'),undefined);process.env.NOOKLIE_D1_PREVIEW_FEATURES='news';assert.throws(()=>getD1PreviewDatabase('news'),/isolated/);process.env.NOOKLIE_D1_PREVIEW='1';assert.equal(getD1PreviewDatabase('news'),f.db);assert.equal(getD1PreviewDatabase('wiki'),undefined);process.env.NOOKLIE_CLOUDFLARE_PRODUCTION='1';assert.throws(()=>getD1PreviewDatabase('news'),/isolated/);process.env.NOOKLIE_D1_PRODUCTION='1';assert.throws(()=>getD1PreviewDatabase('news'),/isolated/);delete process.env.NOOKLIE_D1_PREVIEW;assert.equal(getD1PreviewDatabase('news'),f.db);}finally{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}f.sqlite.close();}});

test('D1 preview login creates a session that logout revokes', async () => {
  const f = fixture();
  const bcrypt = nativeRequire('bcryptjs');
  const crypto = nativeRequire('node:crypto');
  try {
    const password = 'synthetic-password';
    f.sqlite.prepare('UPDATE auth_accounts SET password_hash = ? WHERE id = ?')
      .run(await bcrypt.hash(password, 4), f.user);
    const login = f.load(root + '/app/api/auth/login/route.ts');
    const logout = f.load(root + '/app/api/auth/logout/route.ts');
    const rejected = await login.POST(f.request('/api/auth/login', 'POST', {
      username: 'http_reader', password: 'wrong',
    }));
    assert.equal(rejected.status, 401);
    const accepted = await login.POST(f.request('/api/auth/login', 'POST', {
      username: 'http_reader', password,
    }));
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).user.id, f.user);
    const cookie = accepted.headers.get('set-cookie');
    assert.match(cookie, /^toriland_session=[0-9a-f]{64}$/);
    const token = cookie.split('=')[1];
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const session = f.sqlite.prepare('SELECT user_id FROM auth_sessions WHERE token_hash = ?');
    assert.equal(session.get(hash).user_id, f.user);
    const exited = await logout.POST(new Request('https://preview.invalid/api/auth/logout', {
      method: 'POST', headers: { cookie },
    }));
    assert.equal(exited.status, 200);
    assert.equal(session.get(hash), undefined);
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview signup preserves account and profile creation and claims the official code atomically', async () => {
  const f = fixture();
  try {
    const signup = f.load(root + '/app/api/auth/signup/route.ts');
    const create = (username, officialSignupCode) => signup.POST(f.request('/api/auth/signup', 'POST', {
      username, password: 'synthetic-password', officialSignupCode,
    }));
    const ordinary = await create('new_reader');
    assert.equal(ordinary.status, 201);
    assert.match((await ordinary.json()).recoveryKey, /^[a-f0-9]{32}$/);
    const profile = f.sqlite.prepare('SELECT user_id, is_official FROM profiles WHERE username = ?');
    assert.equal(profile.get('new_reader').is_official, 0);
    assert.equal((await create('new_reader')).status, 409);
    assert.equal((await create('nooklie', 'invalid-code')).status, 403);

    const crypto = nativeRequire('node:crypto');
    const code = 'synthetic-official-code';
    f.sqlite.prepare('INSERT INTO official_signup_tokens(token_hash) VALUES (?)')
      .run(crypto.createHash('sha256').update(code).digest('hex'));
    const auth = f.load(root + '/lib/database/d1-auth.ts').d1Auth(f.db);
    f.sqlite.exec("CREATE TRIGGER reject_official_profile BEFORE INSERT ON profiles WHEN NEW.username = 'nooklie' BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END");
    await assert.rejects(auth.register('official-test', 'nooklie', 'pw', 'recovery', crypto.createHash('sha256').update(code).digest('hex')));
    assert.equal(await auth.accountForLogin('nooklie'), null);
    const token = f.sqlite.prepare('SELECT used_at FROM official_signup_tokens');
    assert.equal(token.get().used_at, null);
    f.sqlite.exec('DROP TRIGGER reject_official_profile');
    assert.equal((await create('nooklie', code)).status, 201);
    assert.equal(profile.get('nooklie').is_official, 1);
    assert.ok(token.get().used_at);
  } finally {
    f.sqlite.close();
  }
});

test('D1 chapter management reorders and deletes chapters through the editor route', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/stories/[id]/chapters/manage/route.ts');
    const id = '11000000-0000-4000-8000-000000000011';
    const first = '11000000-0000-4000-8000-000000000012';
    const second = '11000000-0000-4000-8000-000000000013';
    f.sqlite.prepare('INSERT INTO stories (id, author_id, title) VALUES (?, ?, ?)').run(id, f.profile, 'Test story');
    const insert = f.sqlite.prepare('INSERT INTO chapters (id, story_id, chapter_number, title, body) VALUES (?, ?, ?, ?, ?)');
    insert.run(first, id, 1, 'First', '<p>First</p>');
    insert.run(second, id, 2, 'Second', '<p>Second</p>');
    const post = body => route.POST(f.request('/api/stories/' + id + '/chapters/manage', 'POST', body), {
      params: Promise.resolve({ id }),
    });
    assert.equal((await post({ action: 'reorder', ids: [second, first] })).status, 200);
    const order = f.sqlite.prepare('SELECT id FROM chapters WHERE story_id = ? ORDER BY chapter_number');
    assert.deepEqual(order.all(id).map(row => row.id), [second, first]);
    assert.equal((await post({ action: 'reorder', ids: [first] })).status, 409);
    assert.equal((await post({ action: 'delete', chapterId: second })).status, 200);
    assert.deepEqual(order.all(id).map(row => row.id), [first]);
    assert.equal((await post({ action: 'delete', chapterId: second })).status, 404);
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview chapter GET exposes drafts only to the author and preserves reader navigation', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/chapters/[id]/route.ts');
    const story = '11000000-0000-4000-8000-000000000021';
    const first = '11000000-0000-4000-8000-000000000022';
    const draft = '11000000-0000-4000-8000-000000000023';
    const last = '11000000-0000-4000-8000-000000000024';
    f.sqlite.prepare("INSERT INTO stories (id, author_id, title, release_at) VALUES (?, ?, ?, '2020-01-01T00:00:00Z')")
      .run(story, f.profile, 'Test story');
    const insert = f.sqlite.prepare('INSERT INTO chapters (id, story_id, chapter_number, title, body, published, publication_status) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insert.run(first, story, 1, 'First', '<p>Hello</p><script>bad()</script>', 1, 'published');
    f.sqlite.prepare('UPDATE chapters SET author_notes = ? WHERE id = ?').run('Obrigada pela leitura!', first);
    insert.run(draft, story, 2, 'Draft', '<p>Draft</p>', 0, 'draft');
    insert.run(last, story, 3, 'Last', '<p>Last</p>', 1, 'published');
    const get = id => route.GET(f.request('/api/chapters/' + id), { params: Promise.resolve({ id }) });
    assert.equal((await get(draft)).status, 200);
    f.setToken(null);
    assert.equal((await get(draft)).status, 404);
    const published = await get(first);
    assert.equal(published.status, 200);
    const data = await published.json();
    assert.equal(data.chapter.body, '<p>Hello</p>');
    assert.equal(data.chapter.author_notes, 'Obrigada pela leitura!');
    assert.equal(data.chapter.published, true);
    assert.equal(data.nextChapter.id, last);
    assert.equal(data.previousChapter, null);
    f.sqlite.prepare('UPDATE profiles SET is_private = 1 WHERE id = ?').run(f.profile);
    assert.equal((await get(first)).status, 404);
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview edits and revokes encrypted chat messages within two hours', async () => {
  const f = fixture();
  const previousKey = process.env.CHAT_ENCRYPTION_KEY_V2;
  process.env.CHAT_ENCRYPTION_KEY_V2 = 'ab'.repeat(32);
  try {
    const peer = '11000000-0000-4000-8000-000000000031';
    const thread = '11000000-0000-4000-8000-000000000032';
    const message = '11000000-0000-4000-8000-000000000033';
    const expired = '11000000-0000-4000-8000-000000000034';
    const crypto = f.load(root + '/lib/chat/crypto.ts');
    const route = f.load(root + '/app/api/chat/messages/[id]/route.ts');
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'peer','pw','unique-key')").run(peer);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES(?,?,'peer')").run(peer, peer);
    f.sqlite.prepare("INSERT INTO chat_threads(id,initiator_id,recipient_id,kind,status) VALUES(?,?,?,'direct','accepted')")
      .run(thread, f.profile, peer);
    const encrypted = crypto.encodeChatBody(crypto.encryptChat(Buffer.from('original'), thread + ':' + message + ':body'));
    const insert = f.sqlite.prepare("INSERT INTO chat_messages(id,thread_id,sender_id,body_cipher,cipher_version,created_at) VALUES(?,?,?,?,2,?)");
    insert.run(message, thread, f.profile, encrypted, new Date().toISOString());
    insert.run(expired, thread, f.profile, encrypted, '2020-01-01T00:00:00Z');
    f.sqlite.prepare(`INSERT INTO user_notifications(id,user_id,notification_type,title,href)
      VALUES('chat-test-notice',?,'chat_message','Mensagem',?)`).run(f.user,'/chat?thread='+thread);
    const preferences = f.load(root + '/app/api/chat/preferences/route.ts');
    const mute = muted => preferences.PATCH(f.request('/api/chat/preferences','PATCH',{thread,muted}));
    const notices = f.load(root + '/app/api/notifications/route.ts');
    const count = async () => (await (await notices.GET(f.request('/api/notifications?summary=1'))).json()).unread_count;
    assert.equal(await count(),1);
    assert.equal((await mute(true)).status,200);
    assert.equal(await count(),0);
    assert.equal((await mute(false)).status,200);
    assert.equal(await count(),1);
    const chat = f.load(root + '/app/api/chat/route.ts');
    const inbox = await chat.GET(f.request('/api/chat'));
    assert.equal(inbox.status, 200);
    const [threadCard] = (await inbox.json()).threads;
    assert.equal(threadCard.peer.id, peer);
    assert.equal(threadCard.unread_count,1);
    const conversation = await chat.GET(f.request('/api/chat?thread=' + thread + '&before=2021-01-01T00:00:00Z'));
    assert.equal(conversation.status, 503, 'ciphertext bound to a different message cannot be opened');
    const latest = await chat.GET(f.request('/api/chat?thread=' + thread + '&before=2019-01-01T00:00:00Z'));
    assert.equal(latest.status, 200);
    assert.deepEqual((await latest.json()).messages, []);
    const call = (method, id) => route[method](f.request('/api/chat/messages/' + id, method,
      { thread_id: thread, body: 'updated' }), { params: Promise.resolve({ id }) });
    assert.equal((await call('PATCH', expired)).status, 409);
    assert.equal((await call('PATCH', message)).status, 200);
    const query = f.sqlite.prepare('SELECT body_cipher, revoked_at FROM chat_messages WHERE id = ?');
    const saved = query.get(message);
    assert.equal(crypto.decryptChat(crypto.decodeChatBody(saved.body_cipher), thread + ':' + message + ':body').toString(), 'updated');
    assert.equal((await call('DELETE', message)).status, 200);
    assert.ok(query.get(message).revoked_at);
    f.sqlite.prepare('DELETE FROM chat_messages WHERE id = ?').run(expired);
    const opened = await chat.GET(f.request('/api/chat?thread=' + thread));
    assert.equal(opened.status, 200);
    const messages = (await opened.json()).messages;
    assert.equal(messages[0].body, '');
    assert.ok(messages[0].revoked_at);
    f.setToken(null);
    assert.equal((await chat.GET(f.request('/api/chat?thread=' + thread))).status, 401);
    f.setToken(f.hash);
    assert.equal((await call('PATCH', message)).status, 409);
    const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');
    const form = new FormData();
    form.set('thread_id', thread);
    form.set('body', 'message with attachment');
    form.set('file', new File([png], 'photo.png', { type: 'image/png' }));
    const sent = await chat.POST(new Request('https://preview.invalid/api/chat', {
      method: 'POST', headers: { origin: 'https://preview.invalid' }, body: form,
    }));
    assert.equal(sent.status, 201);
    const sentId = (await sent.json()).id;
    const key = 'private-chat/' + crypto.chatMediaPath(thread, sentId);
    assert.ok(f.objects.has(key));
    assert.notDeepEqual(f.objects.get(key), png);
    const media = f.load(root + '/app/api/chat/media/[id]/route.ts');
    const downloaded = await media.GET(f.request('/api/chat/media/' + sentId), { params: Promise.resolve({ id: sentId }) });
    assert.equal(downloaded.status, 200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), png);
    const action = action => chat.PATCH(f.request('/api/chat', 'PATCH', { thread_id: thread, action }));
    assert.equal((await action('block')).status, 200);
    assert.equal((await action('block')).status, 200);
    const blocked = await chat.GET(f.request('/api/chat?thread=' + thread));
    assert.equal((await blocked.json()).thread.blocked_by_me, true);
    assert.equal((await media.GET(f.request('/api/chat/media/' + sentId), { params: Promise.resolve({ id: sentId }) })).status, 404);
    assert.equal((await action('unblock')).status, 200);
    assert.equal((await action('unblock')).status, 200);

    f.setToken('b'.repeat(64));
    const denied = await media.GET(f.request('/api/chat/media/' + sentId), { params: Promise.resolve({ id: sentId }) });
    assert.equal(denied.status, 404);

  } finally {
    if (previousKey === undefined) delete process.env.CHAT_ENCRYPTION_KEY_V2;
    else process.env.CHAT_ENCRYPTION_KEY_V2 = previousKey;
    f.sqlite.close();
  }
});

test('D1 preview saves and resumes reading progress with atomic daily engagement', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/reading-progress/route.ts');
    const author = '11000000-0000-4000-8000-000000000041';
    const story = '11000000-0000-4000-8000-000000000042';
    const chapter = '11000000-0000-4000-8000-000000000043';
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,'reader_author','pw','author-key')").run(author);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES (?,?,'reader_author')").run(author, author);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Test story')").run(story, author);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES (?,?,1,'First','Text',1)").run(chapter, story);
    const save = (position, read_seconds) => route.PUT(new Request('https://preview.invalid/api/reading-progress', {
      method: 'PUT',
      headers: { 'X-Discovery-Account': f.user, origin: 'https://preview.invalid' },
      body: JSON.stringify({ story_id: story, chapter_id: chapter, percent: 42, position, read_seconds }),
    }));
    assert.equal((await save(120, 31)).status, 200);
    assert.equal((await save(130, 3)).status, 200);
    const result = await route.GET(f.request('/api/reading-progress?chapter=' + chapter));
    assert.deepEqual(await result.json(), {
      account_id: f.user, progress: { chapter_id: chapter, progress_percent: 42, position: 130 },
    });
    const resume = await route.GET(f.request('/api/reading-progress?resume=1&chapter=' + chapter));
    assert.deepEqual(await resume.json(), { chapter_id: chapter });
    const daily = f.sqlite.prepare('SELECT read FROM story_daily_engagement WHERE reader_id = ?').all(f.profile);
    assert.deepEqual(daily.map(row => row.read), [1]);

    f.sqlite.exec("CREATE TRIGGER reject_daily_update BEFORE UPDATE ON story_daily_engagement BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END");
    assert.equal((await save(900, 31)).status, 503);
    assert.equal(f.sqlite.prepare('SELECT position FROM reading_progress WHERE user_id = ?').get(f.profile).position, 130);
  } finally {
    f.sqlite.close();
  }
});

test('D1 feed route preserves card shape, hashtag pagination and muted author filtering', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/feed/route.ts');
    const author = '11000000-0000-4000-8000-000000000051';
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,'feed_author','pw','feed-key')").run(author);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES (?,?,'feed_author')").run(author, author);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES (?,?)').run(f.profile, author);
    const insert = f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body,hashtags,created_at) VALUES (?,?,'Sample',?,'2026-11-01T12:00:00.000Z')");
    for (let index = 0; index < 21; index++) {
      insert.run('11000000-0000-4000-8000-' + String(index + 100).padStart(12, '0'), author, '["literatura"]');
    }
    insert.run('11000000-0000-4000-8000-000000000221', author, '["other"]');
    const url = '/api/feed?scope=following&tag=literatura';
    const response = await route.GET(f.request(url));
    assert.equal(response.status, 200);
    const page = await response.json();
    assert.equal(page.posts.length, 20);
    assert.equal(page.posts[0].author.id, author);
    assert.deepEqual(page.posts[0].reaction_counts, {});
    assert.equal(page.posts[0].saved, false);
    const save = f.load(root + '/app/api/nook-posts/save/route.ts');
    const postId = page.posts[0].id;
    const toggle = () => save.POST(f.request('/api/nook-posts/save', 'POST', { post_id: postId }));
    const added = await toggle();
    assert.equal(added.status, 201);
    assert.equal((await added.json()).saved_post.post_id, postId);
    const saved = await save.GET(f.request('/api/nook-posts/save?post_id=' + postId));
    assert.deepEqual(await saved.json(), { saved: true });
    const removed = await toggle();
    assert.equal(removed.status, 200);
    assert.deepEqual(await removed.json(), { saved: false });
    const reactions = f.load(root + '/app/api/nook-posts/reactions/route.ts');
    const react = () => reactions.POST(f.request('/api/nook-posts/reactions', 'POST', { post_id: postId, emoji: '🔥' }));
    assert.equal((await react()).status, 201);
    const summary = await reactions.GET(f.request('/api/nook-posts/reactions?post_id=' + postId));
    assert.deepEqual((await summary.json()).summary, { counts: { '🔥': 1 }, user_reactions: ['🔥'], comments_count: 0 });
    assert.deepEqual(await (await react()).json(), { reacted: false, emoji: '🔥' });


    const next = await route.GET(f.request(url + '&before=' + encodeURIComponent(page.next_cursor)));
    assert.equal((await next.json()).posts.length, 1);
    f.sqlite.prepare('INSERT INTO profile_mutes(user_id,target_id) VALUES (?,?)').run(f.profile, author);
    assert.deepEqual((await (await route.GET(f.request(url))).json()).posts, []);
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview creates scheduled and published chapters and toggles reader favorites', async () => {
  const f = fixture();
  try {
    const editor = f.load(root + '/app/api/chapters/create/route.ts');
    const reader = f.load(root + '/app/api/chapters/[id]/favorite/route.ts');
    const story = '11000000-0000-4000-8000-000000000071';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story, f.profile);
    const create = (title, publication_status, scheduled_for, body = '<p>Text</p><script>bad()</script>') => editor.POST(f.request('/api/chapters/create', 'POST', {
      story_id: story, title, body, publication_status, scheduled_for,
    }));
    const scheduled = await create('Scheduled', 'scheduled', '2098-01-01T07:00:00Z');
    assert.equal(scheduled.status, 201);
    const scheduledChapter = (await scheduled.json()).chapter;
    assert.equal(scheduledChapter.body, '<p>Text</p>');
    assert.equal(scheduledChapter.published, false);
    assert.equal(f.sqlite.prepare('SELECT scheduled_for FROM scheduled_chapters WHERE chapter_id = ?')
      .get(scheduledChapter.id).scheduled_for, '2098-01-01T07:00:00.000Z');
    const longBody = '<p>' + 'Um capítulo sem limite de palavras. '.repeat(15_000) + '</p>';
    const published = await create('Published', 'published', undefined, longBody);
    assert.equal(published.status, 201);
    const chapter = (await published.json()).chapter;
    assert.equal(chapter.published, true);
    assert.equal(chapter.chapter_number, 2);
    assert.equal(chapter.body, longBody);
    const request = method => f.request('/api/chapters/' + chapter.id + '/favorite', method);
    const params = { params: Promise.resolve({ id: chapter.id }) };
    assert.deepEqual(await (await reader.GET(request('GET'), params)).json(), { favorited: false });
    assert.deepEqual(await (await reader.POST(request('POST'), params)).json(), { favorited: true });
    assert.deepEqual(await (await reader.POST(request('POST'), params)).json(), { favorited: false });
    const likes = f.load(root + '/app/api/chapters/[id]/like/route.ts');
    assert.deepEqual(await (await likes.POST(request('POST'), params)).json(), { likes: 1, liked: true });
    f.setToken(null);
    assert.deepEqual(await (await likes.GET(request('GET'), params)).json(), { likes: 1, liked: false });
    f.setToken(f.hash);
    assert.deepEqual(await (await likes.POST(request('POST'), params)).json(), { likes: 0, liked: false });
    const edit = f.load(root + '/app/api/chapters/[id]/route.ts');
    const form = new FormData();
    form.set('title', 'Revised title');
    const revised = await edit.PUT(new Request('https://preview.invalid/api/chapters/' + chapter.id, {
      method: 'PUT', body: form,
    }), params);
    assert.equal(revised.status, 200);
    const saved = await revised.json();
    assert.equal(saved.chapter.title, 'Revised title');
    assert.equal(saved.chapter.published, true);
    const image = Buffer.from('89504e470d0a1a0a00000000','hex');
    const mediaForm = new FormData();
    mediaForm.set('replace_media','1');
    mediaForm.append('media',new File([image],'chapter.png',{type:'image/png'}));
    const withMedia = await edit.PUT(new Request('https://preview.invalid/api/chapters/' + chapter.id, {
      method: 'PUT', body: mediaForm,
    }), params);
    assert.equal(withMedia.status, 200);
    const media = (await withMedia.json()).media;
    assert.equal(media.length, 1);
    const contentMedia = f.load(root + '/app/api/content-media/route.ts');
    assert.equal((await contentMedia.GET(f.request(media[0].media_url))).status, 200);
    const removeMedia = new FormData();
    removeMedia.set('replace_media','1');
    assert.equal((await edit.PUT(new Request('https://preview.invalid/api/chapters/' + chapter.id, {
      method: 'PUT', body: removeMedia,
    }), params)).status, 200);
    assert.equal((await contentMedia.GET(f.request(media[0].media_url))).status, 404);

    f.sqlite.prepare("UPDATE stories SET release_at='2098-01-01T07:00:00.000Z' WHERE id=?").run(story);
    const { publishScheduledChapters } = await import('../cloudflare/d1-scheduled.mjs');
    assert.equal(await publishScheduledChapters(f.db, Date.parse('2098-01-01T06:59:00Z')), 0);
    assert.equal(await publishScheduledChapters(f.db, Date.parse('2098-01-01T07:00:00Z')), 1);
    assert.equal(await publishScheduledChapters(f.db, Date.parse('2098-01-01T07:01:00Z')), 0);
    const release = f.sqlite.prepare('SELECT published,original_published_at FROM chapters WHERE id=?').get(scheduledChapter.id);
    assert.equal(release.published, 1);
    assert.equal(release.original_published_at, '2098-01-01T07:00:00.000Z');
    assert.equal(f.sqlite.prepare('SELECT release_at FROM stories WHERE id=?').get(story).release_at, null);
    const delivery = f.sqlite.prepare('SELECT count(*) AS n FROM user_notifications WHERE source_key=?');
    assert.equal(delivery.get('chapter-published:' + scheduledChapter.id).n, 1);


  } finally {
    f.sqlite.close();
  }
});

test('D1 preview creates feed publications and reads nested replies', async () => {
  const f = fixture();
  try {
    const attachments = f.load(root + '/app/api/nook-posts/attachments/route.ts');
    const contentMedia = f.load(root + '/app/api/content-media/route.ts');
    const image = Buffer.from('89504e470d0a1a0a00000000','hex');
    const send = (bytes, mime) => {
      const form = new FormData();
      form.append('files',new File([bytes],'upload',{type:mime}));
      return attachments.POST(new Request('https://preview.invalid/api/nook-posts/attachments',{
        method:'POST',headers:{origin:'https://preview.invalid'},body:form,
      }));
    };
    assert.equal((await send(Buffer.from('wrong format'),'image/png')).status,400);
    const mediaPost = await send(image,'image/png');
    assert.equal(mediaPost.status,201);
    const mediaPostId = (await mediaPost.json()).post.id;
    const media = f.sqlite.prepare('SELECT media_url FROM nook_post_media WHERE post_id=?').get(mediaPostId);
    const key = 'nook-media/' + new URL(media.media_url, 'https://preview.invalid').searchParams.get('path');
    const etag = '"0123456789abcdef0123456789abcdef"';
    f.objects.get(key).httpEtag = etag;
    const served = await contentMedia.GET(f.request(media.media_url));
    assert.equal(served.status,200);
    assert.equal(served.headers.get('etag'), etag);
    assert.equal(served.headers.get('cache-control'), 'private, no-cache');
    const conditional = () => contentMedia.GET(new Request(new URL(media.media_url, 'https://preview.invalid'), {
      headers: { 'If-None-Match': etag },
    }));
    assert.equal((await conditional()).status, 304);
    assert.deepEqual(Buffer.from(await served.arrayBuffer()),image);
    const videoBytes = Buffer.concat([Buffer.from('0000001866747970','hex'),Buffer.alloc(8)]);
    const videoPost = await send(videoBytes,'video/mp4');
    assert.equal(videoPost.status,201);
    const videoPostId = (await videoPost.json()).post.id;
    const video = f.sqlite.prepare('SELECT id,media_url FROM nook_post_media WHERE post_id=?').get(videoPostId);
    const playback = f.load(root + '/app/api/nook-posts/video/[id]/route.ts');
    const redirect = await playback.GET(f.request('/api/nook-posts/video/' + video.id),{params:Promise.resolve({id:video.id})});
    assert.equal(redirect.status,307);
    const partial = await contentMedia.GET(new Request(redirect.headers.get('location'),{headers:{range:'bytes=2-5'}}));
    assert.equal(partial.status,206);
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()),videoBytes.subarray(2,6));

    f.sqlite.prepare('UPDATE nook_posts SET moderation_hidden_at=? WHERE id=?').run(new Date().toISOString(),mediaPostId);
    assert.equal((await contentMedia.GET(f.request(media.media_url))).status,404);
    assert.equal((await conditional()).status, 404);
    const publications = f.load(root + '/app/api/nook-posts/route.ts');
    const replies = f.load(root + '/app/api/nook-comments/route.ts');
    const result = await publications.POST(f.request('/api/nook-posts', 'POST', { body: 'Olá #literatura' }));
    assert.equal(result.status, 201);
    const post = (await result.json()).post;
    assert.equal(post.author.id, f.profile);
    const comment = (content, parent_id) => replies.POST(f.request('/api/nook-comments', 'POST', {
      post_id: post.id, content, parent_id,
    }));
    const parent = await comment('Primeira resposta');
    assert.equal(parent.status, 201);
    const parentId = (await parent.json()).comment.id;
    const child = await comment('Segunda resposta', parentId);
    assert.equal(child.status, 201);
    const list = await replies.GET(f.request('/api/nook-comments?post_id=' + post.id));
    const { comments } = await list.json();
    assert.equal(comments.length, 2);
    assert.equal(comments.find(row => row.id !== parentId).parent_id, parentId);
    const actions = f.load(root + '/app/api/nook-comments/actions/route.ts');
    const liked = await actions.POST(f.request('/api/nook-comments/actions', 'POST', { id: parentId, action: 'like', enabled: true }));
    assert.equal(liked.status, 200);
    const reply = f.load(root + '/app/api/nook-posts/comments/[id]/route.ts');
    const updated = await reply.PATCH(f.request('/api/nook-posts/comments/' + parentId, 'PATCH', { content: 'Atualizada' }),
      { params: Promise.resolve({ id: parentId }) });
    assert.equal((await updated.json()).comment.content, 'Atualizada');
    const postRoute = f.load(root + '/app/api/nook-posts/[id]/route.ts');
    const postParams = { params: Promise.resolve({ id: post.id }) };
    const edited = await postRoute.PATCH(f.request('/api/nook-posts/' + post.id, 'PATCH', { body: 'Texto editado' }), postParams);
    assert.equal((await edited.json()).post.body, 'Texto editado');
    assert.equal(f.sqlite.prepare('SELECT body FROM nook_posts WHERE id=?').get(post.id).body, 'Texto editado');
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM nook_comments WHERE post_id=?').get(post.id).n, 2);
    const remove = () => reply.DELETE(f.request('/api/nook-posts/comments/' + parentId, 'DELETE'),
      { params: Promise.resolve({ id: parentId }) });
    f.setToken(null);
    assert.equal((await remove()).status,401);
    f.setToken(f.hash);
    assert.equal((await remove()).status,200);
    const remaining = f.sqlite.prepare('SELECT parent_id,content FROM nook_comments WHERE post_id=?').all(post.id);
    assert.equal(remaining.length,1);
    assert.equal(remaining[0].parent_id,null);
    assert.equal(remaining[0].content,'Segunda resposta');
    assert.equal((await postRoute.DELETE()).status,405);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM nook_posts WHERE id=?').get(post.id).n,1);

  } finally {
    f.sqlite.close();
  }
});

test('D1 preview saves library items, reads owned lists and marks notifications read', async () => {
  const f = fixture();
  try {
    const story = '11000000-0000-4000-8000-000000000081';
    const chapter = '11000000-0000-4000-8000-000000000082';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body) VALUES (?,?,1,'Chapter','Body')").run(chapter,story);
    const library = f.load(root + '/app/api/library/route.ts');
    assert.equal((await library.POST(f.request('/api/library','POST',{story_id:story}))).status,200);
    assert.equal((await library.POST(f.request('/api/library','POST',{story_id:story}))).status,200);
    assert.equal((await (await library.GET()).json()).items[0].story_id,story);
    assert.equal((await library.PATCH(f.request('/api/library','PATCH',{story_id:story,reading_status:'reading'}))).status,200);
    assert.equal((await library.PATCH(f.request('/api/library','PATCH',{story_id:story,reading_status:null}))).status,200);
    const lists = f.load(root + '/app/api/reading-lists/route.ts');
    const created = await lists.POST(f.request('/api/reading-lists','POST',{name:'Lista teste',storyId:story}));
    assert.equal(created.status,201);
    const listId = (await created.json()).id;
    assert.deepEqual((await (await lists.GET(f.request('/api/reading-lists?id='+listId))).json()).order,[story]);
    assert.equal((await lists.PATCH(f.request('/api/reading-lists','PATCH',{
      listId, action:'details', name:'Novo nome', description:'Nova descrição',
    }))).status,200);
    const edited = (await (await lists.GET(f.request('/api/reading-lists?id='+listId))).json()).list;
    assert.equal(edited.description,'Nova descrição');
    assert.equal(edited.name,'Novo nome');
    assert.equal((await lists.DELETE(f.request('/api/reading-lists','DELETE',{listId,storyId:story}))).status,200);
    assert.equal((await lists.DELETE(f.request('/api/reading-lists','DELETE',{listId}))).status,200);
    assert.equal((await lists.GET(f.request('/api/reading-lists?id='+listId))).status,404);
    const libraryId = f.sqlite.prepare("SELECT id FROM reading_lists WHERE name='Biblioteca'").get().id;
    assert.equal((await lists.DELETE(f.request('/api/reading-lists','DELETE',{listId:libraryId}))).status,404);
    assert.equal((await library.DELETE(f.request('/api/library','DELETE',{story_id:story}))).status,200);
    assert.deepEqual((await (await library.GET()).json()).items,[]);

    const notifications = f.load(root + '/app/api/notifications/route.ts');
    const summary = async () => (await notifications.GET(f.request('/api/notifications?summary=1'))).json();
    const addNotice = id => f.sqlite.prepare("INSERT INTO user_notifications(id,user_id,notification_type,title,body,href) VALUES (?,?,'reply','Title','Text','/')").run(id,f.user);
    const markRead = id => notifications.PATCH(f.request('/api/notifications','PATCH',{id}));
    addNotice('note');
    const initial = await summary();
    assert.equal(initial.unread_count, 1);
    assert.match(initial.latest_unread, /:note$/);
    assert.equal((await markRead('note')).status, 200);
    addNotice('replacement');
    const replacement = await summary();
    assert.equal(replacement.unread_count, initial.unread_count);
    assert.match(replacement.latest_unread, /:replacement$/);
    assert.equal((await markRead('replacement')).status, 200);
    assert.deepEqual(await summary(), {unread_count:0,latest_unread:null});
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview creates groups and manages invitations and invite links', async () => {
  const f = fixture();
  try {
    for (const [id,username] of [['peer1','peer_one'],['peer2','peer_two']]) {
      f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,?,'pw',?)").run(id,username,id);
      f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES (?,?,?)').run(id,id,username);
    }
    const groups = f.load(root + '/app/api/chat/groups/route.ts');
    const created = await groups.POST(f.request('/api/chat/groups','POST',{name:'Grupo teste',usernames:['peer_one']}));
    assert.equal(created.status,201);
    const thread_id = (await created.json()).thread_id;
    const invites = f.load(root + '/app/api/chat/groups/invitations/route.ts');
    const endpoint = '/api/chat/groups/invitations';
    assert.equal((await invites.PATCH(f.request(endpoint,'PATCH',{thread_id,usernames:['peer_two']}))).status,200);
    const link = await invites.POST(f.request(endpoint,'POST',{thread_id}));
    assert.equal(link.status,200);
    const token = (await link.json()).url.split('/').at(-1);
    const join = f.load(root + '/app/api/chat/groups/join/route.ts');
    const info = await join.GET(f.request('/api/chat/groups/join?token=' + token));
    assert.equal((await info.json()).group.name,'Grupo teste');
    assert.equal((await invites.DELETE(f.request(endpoint,'DELETE',{thread_id}))).status,200);
    assert.equal((await join.GET(f.request('/api/chat/groups/join?token=' + token))).status,404);
  } finally {
    f.sqlite.close();
  }
});

test('D1 preview stores list images and group avatars with distinct visibility rules', async () => {
  const f = fixture();
  try {
    const id = '11000000-0000-4000-8000-000000000091';
    const group = '11000000-0000-4000-8000-000000000092';
    const png = Buffer.from('89504e470d0a1a0a00000000','hex');
    f.sqlite.prepare("INSERT INTO reading_lists(id,user_id,name) VALUES (?,?,'List')").run(id,f.profile);
    f.sqlite.prepare("INSERT INTO chat_threads(id,initiator_id,name,kind,status) VALUES (?,?,'Group','group','accepted')").run(group,f.profile);
    f.sqlite.prepare("INSERT INTO chat_group_members(thread_id,profile_id,status) VALUES (?,?,'accepted')").run(group,f.profile);
    const check = async (route, url, resourceId, field, deniedStatus) => {
      const params = {params:Promise.resolve({id:resourceId})};
      const form = new FormData();
      form.set(field,new File([png],'test.png',{type:'image/png'}));
      const saved = await route.POST(new Request('https://preview.invalid'+url,{
        method:'POST',headers:{origin:'https://preview.invalid'},body:form,
      }), params);
      assert.equal(saved.status,200);
      const result = await route.GET(f.request(url),params);
      assert.equal(result.status,200);
      assert.deepEqual(Buffer.from(await result.arrayBuffer()),png);
      f.setToken(null);
      assert.equal((await route.GET(f.request(url),params)).status,deniedStatus);
      f.setToken(f.hash);
      assert.equal((await route.DELETE(f.request(url,'DELETE'),params)).status,200);
      assert.equal((await route.GET(f.request(url),params)).status,404);
    };
    await check(f.load(root+'/app/api/reading-lists/[id]/image/route.ts'),'/api/reading-lists/'+id+'/image',id,'image',404);
    await check(f.load(root+'/app/api/chat/groups/[id]/avatar/route.ts'),'/api/chat/groups/'+group+'/avatar',group,'file',401);
    assert.equal(f.objects.size,0);
  } finally {
    f.sqlite.close();
  }
});

test('D1 profile routes update privacy and pin an owned published story', async () => {
  const f = fixture();
  try {
    const privacy = f.load(root+'/app/api/profile/privacy/route.ts');
    const set = body => privacy.PUT(f.request('/api/profile/privacy','PUT',body));
    assert.equal((await set({is_private:true,reposts_private:true})).status,200);
    const settings = (await (await privacy.GET()).json());
    assert.equal(settings.is_private,true);
    assert.equal(settings.reposts_private,true);
    assert.equal((await set({is_official:true})).status,400);
    const pin = f.load(root+'/app/api/profile/pinned-story/route.ts');
    const story = '11000000-0000-4000-8000-000000000095';
    const chapter = '11000000-0000-4000-8000-000000000096';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body) VALUES (?,?,1,'Chapter','Body')").run(chapter,story);
    const change = value => pin.PUT(f.request('/api/profile/pinned-story','PUT',{story_id:value}));
    assert.equal((await (await change(story)).json()).pinned_story_id,story);
    assert.equal((await (await change(null)).json()).pinned_story_id,null);
  } finally {
    f.sqlite.close();
  }
});

test('D1 people and schedule routes respect blocks and show followed publications', async () => {
  const f = fixture();
  try {
    const peer = '11000000-0000-4000-8000-000000000101';
    const story = '11000000-0000-4000-8000-000000000102';
    const first = '11000000-0000-4000-8000-000000000103';
    const next = '11000000-0000-4000-8000-000000000104';
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,'peer_author','pw','peer-key')").run(peer);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES (?,?,'peer_author')").run(peer,peer);
    f.sqlite.prepare("INSERT INTO follows(follower_id,following_id) VALUES (?,?)").run(f.profile,peer);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story,peer);
    const insert=f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES (?,?,?,'Chapter','Body',?,?)");
    insert.run(first,story,1,1,'published');
    insert.run(next,story,2,0,'scheduled');
    f.sqlite.prepare("INSERT INTO scheduled_chapters(id,chapter_id,scheduled_for) VALUES (?,?,'2098-01-01T00:00:00.000Z')").run(next,next);
    const people=f.load(root+'/app/api/chat/people/route.ts');
    const lookup=()=>people.GET(f.request('/api/chat/people?q=peer_'));
    assert.equal((await (await lookup()).json()).people[0].id,peer);
    const updates=f.load(root+'/app/api/upcoming-updates/route.ts');
    assert.equal((await (await updates.GET()).json()).updates[0].chapter_id,next);
    f.sqlite.prepare("INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES (?,?)").run(f.profile,peer);
    assert.deepEqual((await (await lookup()).json()).people,[]);
    assert.deepEqual((await (await updates.GET()).json()).updates,[]);
  } finally {
    f.sqlite.close();
  }
});

test('D1 account routes list owned stories and cancel applications with an audit entry', async () => {
  const f = fixture();
  try {
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES ('owned',?,'Owned story')").run(f.profile);
    const mine = f.load(root + '/app/api/my-stories/route.ts');
    assert.equal((await (await mine.GET()).json()).stories[0].id,'owned');
    f.sqlite.exec(`INSERT INTO departments(id,name,slug) VALUES ('dep','Equipe','equipe');
      INSERT INTO opportunities(id,department_id,title,opens_at,closes_at)
      VALUES ('opening','dep','Vaga','2020-01-01','2098-01-01');`);
    f.sqlite.prepare("INSERT INTO applications(id,opportunity_id,user_id) VALUES ('entry','opening',?)").run(f.user);
    const apps = f.load(root + '/app/api/applications/mine/route.ts');
    const cancellation = f.load(root + '/app/api/applications/cancel/route.ts');
    const listing = async () => (await (await apps.GET()).json()).applications[0];
    assert.equal((await listing()).opportunity.department.name,'Equipe');
    const cancel = () => cancellation.POST(f.request('/api/applications/cancel','POST',{application_id:'entry'}));
    assert.equal((await cancel()).status,200);
    assert.equal((await cancel()).status,409);
    assert.equal((await listing()).status,'cancelled');
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE subject_id='entry'").get().n,1);
  } finally {
    f.sqlite.close();
  }
});

test('D1 discovery activity records a single daily view and respects blocks', async () => {
  const f = fixture();
  try {
    const author = '11000000-0000-4000-8000-000000000111';
    const story = '11000000-0000-4000-8000-000000000112';
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,'view_author','pw','view-key')").run(author);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES (?,?,'view_author')").run(author,author);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story,author);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body) VALUES ('view-chapter',?,1,'Chapter','Body')").run(story);
    f.sqlite.prepare("INSERT INTO tags(id,name,slug) VALUES ('tag','Literatura','literatura')").run();
    f.sqlite.prepare("INSERT INTO story_tags(story_id,tag_id) VALUES (?,'tag')").run(story);
    const tagged = f.load(root + '/app/api/tags/[slug]/route.ts');
    const readTag = async () => (await tagged.GET(f.request('/api/tags/literatura'),{params:Promise.resolve({slug:'literatura'})})).json();
    assert.equal((await readTag()).stories[0].id,story);
    const activity = f.load(root + '/app/api/discovery/activity/route.ts');
    const view = async () => (await activity.POST(f.request('/api/discovery/activity','POST',{story_id:story}))).json();
    assert.equal((await view()).recorded,true);
    assert.equal((await view()).recorded,true);
    assert.deepEqual(f.sqlite.prepare('SELECT viewed FROM story_daily_engagement').all().map(x=>x.viewed),[1]);
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES (?,?)').run(f.profile,author);
    assert.equal((await view()).recorded,false);
    assert.deepEqual((await readTag()).stories,[]);
  } finally {
    f.sqlite.close();
  }
});

test('D1 follow HTTP flow enforces private profile requests and removes follows on block', async () => {
  const f = fixture();
  try {
    const peer = '11000000-0000-4000-8000-000000000121';
    const peerHash = 'b'.repeat(64);
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES (?,'follow_peer','pw','follow-key')").run(peer);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username,is_private) VALUES (?,?,'follow_peer',1)").run(peer,peer);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES ('peer-session',?,?,'2098-01-01')").run(peer,peerHash);
    const follow = f.load(root+'/app/api/follows/route.ts');
    const requests = f.load(root+'/app/api/follows/requests/route.ts');
    const list = f.load(root+'/app/api/follows/list/route.ts');
    const control = f.load(root+'/app/api/profile/control/route.ts');
    const inbox = f.load(root+'/app/api/notifications/route.ts');
    const followRequest = () => follow.POST(f.request('/api/follows','POST',{following_id:peer}));
    const readState = async target => (await (await follow.GET(f.request('/api/follows?user_id='+target))).json());
    const readInbox = async () => (await (await inbox.GET(f.request('/api/notifications'))).json()).notifications;
    assert.deepEqual(await (await followRequest()).json(),{following:false,requested:true});
    assert.equal((await followRequest()).status,200);
    assert.equal((await readInbox()).length,0);
    f.setToken(peerHash);
    assert.equal((await readState(f.profile)).follows_you,false);
    const pending = await readInbox();
    assert.equal(pending.length,1);
    assert.equal(pending[0].href,'/solicitacoes');
    assert.equal(pending[0].notification_type,'follow_requests');
    assert.equal((await (await requests.GET()).json()).requests[0].requester_id,f.profile);
    assert.equal((await requests.PATCH(f.request('/api/follows/requests','PATCH',{requester_id:f.profile,action:'accept'}))).status,200);
    assert.equal((await readInbox()).filter(item => item.notification_type === 'follows').length,1);
    const followBack = await readState(f.profile);
    assert.equal(followBack.follows_you,true);
    assert.equal(followBack.is_following,false);
    assert.deepEqual(
      await (await follow.POST(f.request('/api/follows','POST',{following_id:f.profile}))).json(),
      {following:true,requested:false},
    );
    f.setToken(f.hash);
    const users=await list.GET(f.request('/api/follows/list?user_id='+peer+'&kind=followers'));
    assert.equal((await users.json()).people[0].id,f.profile);
    assert.equal((await control.POST(f.request('/api/profile/control','POST',{target:peer,action:'mute'}))).status,200);
    assert.equal((await (await control.GET(f.request('/api/profile/control?target='+peer))).json()).muted,true);
    assert.equal((await control.POST(f.request('/api/profile/control','POST',{target:peer,action:'block'}))).status,200);
    const state=await (await follow.GET(f.request('/api/follows?user_id='+peer))).json();
    assert.equal(state.is_following,false);
    assert.equal(state.restricted,true);
    assert.equal(state.follows_you,false);
    const setBlock = (target, action) => control.POST(f.request('/api/profile/control','POST',{target,action}));
    const ownBlock = async target => (await (await control.GET(f.request('/api/profile/control?target='+target))).json()).blocked;
    assert.equal(await ownBlock(peer),true);
    f.setToken(peerHash);
    assert.equal(await ownBlock(f.profile),false);
    assert.equal((await setBlock(f.profile,'block')).status,200);
    assert.equal(await ownBlock(f.profile),true);
    f.setToken(f.hash);
    assert.equal((await setBlock(peer,'unblock')).status,200);
    assert.equal(await ownBlock(peer),false);
    assert.equal((await readState(peer)).restricted,true);
    f.setToken(peerHash);
    assert.equal(await ownBlock(f.profile),true);
    assert.equal((await setBlock(f.profile,'unblock')).status,200);
    assert.equal((await readState(f.profile)).restricted,false);
  } finally {
    f.sqlite.close();
  }
});

test('D1 chapter comments keep response shape and reject replies outside the chapter', async () => {
  const f = fixture();
  try {
    const story='11000000-0000-4000-8000-000000000131';
    const first='11000000-0000-4000-8000-000000000132';
    const second='11000000-0000-4000-8000-000000000133';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES (?,?,'Story')").run(story,f.profile);
    const insert=f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body) VALUES (?,?,?,'Chapter','Body')");
    insert.run(first,story,1);
    insert.run(second,story,2);
    const route=f.load(root+'/app/api/comments/route.ts');
    const post=(chapter_id,parent_comment_id)=>route.POST(f.request('/api/comments','POST',{
      chapter_id,parent_comment_id,body:'Comentário',selected_text:'Trecho',start_offset:0,
    }));
    const created=await post(first,null);
    assert.equal(created.status,201);
    const {comment}=await created.json();
    assert.equal(comment.user_id,f.profile);
    assert.equal(typeof comment.profiles.username,'string');
    assert.equal((await post(second,comment.id)).status,404);
    assert.equal((await post(first,comment.id)).status,201);
    const owned = f.load(root+'/app/api/profile/stories/route.ts');
    assert.equal((await (await owned.GET()).json()).stories[0].id,story);
    const author = f.load(root+'/app/api/stories/author/[id]/route.ts');
    const byAuthor = await author.GET(f.request('/api/stories/author/'+f.profile),{params:Promise.resolve({id:f.profile})});
    assert.equal((await byAuthor.json()).stories[0].id,story);
    const likes = f.load(root+'/app/api/stories/[id]/like/route.ts');
    const likeParams={params:Promise.resolve({id:story})};
    const toggle=()=>likes.POST(f.request('/api/stories/'+story+'/like','POST'),likeParams);
    assert.deepEqual(await (await toggle()).json(),{likes:1,liked:true});
    assert.deepEqual(await (await toggle()).json(),{likes:0,liked:false});
    const listing=await route.GET(f.request('/api/comments?chapter_id='+first));
    const {comments}=await listing.json();
    assert.equal(comments.length,2);
    assert.equal(comments.find(row=>row.id!==comment.id).parent_comment_id,comment.id);
  } finally {
    f.sqlite.close();
  }
});

function addMigrationPeer(f) {
  const user = '22000000-0000-4000-8000-000000000001';
  const profile = '22000000-0000-4000-8000-000000000002';
  const hash = 'b'.repeat(64);
  f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'http_peer','synthetic','synthetic-peer')").run(user);
  f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES(?,?,'http_peer')").run(profile,user);
  f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('peer-session',?,?,'2099-01-01T00:00:00Z')").run(user,hash);
  return {user,profile,hash};
}

test('D1 reports, support and moderation preserve ticket ownership and staff permissions', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('moderation','Moderação','moderacao')");
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    const route = name => f.load(root+'/app/api/'+name+'/route.ts');
    const report = {content_type:'profile',content_id:peer.profile,reason:'spam'};
    assert.equal((await route('reports').POST(f.request('/api/reports','POST',report))).status,201);
    assert.equal((await route('reports').POST(f.request('/api/reports','POST',report))).status,409);
    const body = {category:'help',subject:'Ajuda no site',details:'Mensagem para o suporte',target_username:'http_reader'};
    const created = await route('support').POST(f.request('/api/support','POST',body));
    assert.equal(created.status,201);
    const {id} = await created.json();
    assert.equal((await (await route('support').GET()).json()).tickets[0].id,id);
    assert.equal((await route('moderation/inbox').GET()).status,403);
    const warning = {source_type:'support',source_id:id,reason:'Motivo de teste autorizado'};
    assert.equal((await route('moderation/warnings').POST(f.request('/api/moderation/warnings','POST',warning))).status,409);
    f.setToken(peer.hash);
    assert.equal((await (await route('support').GET()).json()).tickets.length,0);
    assert.equal((await (await route('moderation/inbox').GET()).json()).tickets[0].reporter,'http_reader');
    const patch = f.request('/api/moderation/inbox','PATCH',{id,status:'resolved',notes:'',response:'Concluído'});
    assert.equal((await route('moderation/inbox').PATCH(patch)).status,200);
    assert.equal((await route('moderation/warnings').POST(f.request('/api/moderation/warnings','POST',warning))).status,201);
    assert.equal((await route('moderation/warnings').POST(f.request('/api/moderation/warnings','POST',warning))).status,409);
  } finally { f.sqlite.close(); }
});

test('D1 story publication, download and beta reading enforce release and invitation access', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const story = '33000000-0000-4000-8000-000000000001';
    const chapter = '33000000-0000-4000-8000-000000000002';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,story_kind,allows_download,release_at) VALUES(?,?,'Livro','original',1,'infinity')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES(?,?,1,'Capítulo',?,0,'draft')").run(chapter,story,'<p>Rascunho</p><img src="/private">');
    const route = name => f.load(root+'/app/api/'+name+'/route.ts');
    const params = {params:Promise.resolve({id:story})};
    const release = (action, scheduledFor) => route('stories/[id]/publication').PATCH(
      f.request('/publication','PATCH',{action,scheduledFor}),params);
    const book = () => route('stories/[id]/book').GET(f.request('/book'),params);
    assert.equal((await book()).status,404);
    assert.equal((await release('publish')).status,409);
    const beta = route('beta-reading');
    const betaPost = body => beta.POST(f.request('/api/beta-reading','POST',body));
    assert.equal((await betaPost({action:'invite',chapter_id:chapter,reader:'http_peer'})).status,200);
    assert.equal((await betaPost({action:'invite',chapter_id:chapter,reader:'http_peer'})).status,200);
    f.setToken(peer.hash);
    assert.equal((await release('publish')).status,404);
    const {invites} = await (await beta.GET(f.request('/api/beta-reading'))).json();
    assert.equal(invites[0].author_name,'http_reader');
    const draft = () => beta.GET(f.request('/api/beta-reading?invite='+invites[0].id));
    assert.equal((await draft()).status,404);
    assert.equal((await betaPost({action:'accept',invite_id:invites[0].id})).status,200);
    assert.equal((await betaPost({action:'note',invite_id:invites[0].id,body:'Nota'})).status,200);
    assert.equal((await (await draft()).json()).draft.body,'<p>Rascunho</p>');
    assert.equal((await betaPost({action:'revoke',invite_id:invites[0].id})).status,200);
    assert.equal((await draft()).status,404);
    f.setToken(f.hash);
    f.sqlite.prepare("UPDATE chapters SET publication_status='scheduled' WHERE id=?").run(chapter);
    f.sqlite.prepare("INSERT INTO scheduled_chapters(id,chapter_id,scheduled_for) VALUES('job',?,?)").run(chapter,new Date(Date.now()+3600000).toISOString());
    assert.equal((await (await release('schedule',new Date(Date.now()+7200000).toISOString())).json()).publication,'scheduled');
    f.sqlite.prepare("UPDATE chapters SET published=1,publication_status='published' WHERE id=?").run(chapter);
    assert.equal((await (await release('publish')).json()).publication,'published');
    assert.equal((await (await book()).json()).chapters[0].title,'Capítulo');
    assert.equal((await release('publish')).status,200);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM user_notifications WHERE notification_type='chapter_release'").get().n,1);
    assert.equal((await release('unpublish')).status,200);
    assert.equal((await book()).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 tags, discovery preferences and reposts preserve account and privacy controls', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = name => f.load(root+'/app/api/'+name+'/route.ts');
    f.sqlite.exec("INSERT INTO tag_categories(id,name,slug) VALUES('fandom','Fandom','fandom')");
    const tag = () => route('tags').POST(f.request('/api/tags','POST',{name:'D1 Fandom',category:'fandom'}));
    assert.equal((await tag()).status,201);
    assert.equal((await tag()).status,200);
    const listed = await route('tags').GET(f.request('/api/tags?category=fandom&q=fandom'));
    assert.equal((await listed.json()).tags[0].category.slug,'fandom');
    const prefs = route('discovery/preferences');
    assert.ok((await (await prefs.GET()).json()).catalog.includes('D1 Fandom'));
    const save = account => new Request('https://preview.invalid/api/discovery/preferences',{
      method:'PUT',headers:{'X-Discovery-Account':account},body:JSON.stringify({favorite_fandoms:['D1 Fandom']}),
    });
    assert.equal((await prefs.PUT(save(peer.user))).status,409);
    assert.equal((await prefs.PUT(save(f.user))).status,200);
    assert.deepEqual((await (await prefs.GET()).json()).favorite_fandoms,['D1 Fandom']);
    const post = '33000000-0000-4000-8000-000000000003';
    const photo = '33000000-0000-4000-8000-000000000005';
    const clip = '33000000-0000-4000-8000-000000000006';
    const linkedClip = '33000000-0000-4000-8000-000000000007';
    const outsideClip = '33000000-0000-4000-8000-000000000008';
    const originalText = 'Original ' + 'palavra '.repeat(60);
    const body = originalText + 'https://nooklie.app/video/' + linkedClip + ' https://nooklie.app/video/' + clip
      + ' https://video.example/video/' + outsideClip;
    f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run(post,peer.profile,body);
    const attach = f.sqlite.prepare('INSERT INTO nook_post_media(id,post_id,media_url,media_type,position) VALUES(?,?,?,?,?)');
    attach.run(photo,post,'photo.gif','gif',1);
    attach.run(clip,post,'clip.mp4','video',0);
    const reposts = route('nook-posts/reposts');
    const change = (method, comment) => f.request('/api/nook-posts/reposts', method, { post_id: post, comment });
    assert.equal((await reposts.POST(change('POST', '  '))).status, 400);
    assert.equal((await reposts.POST(change('POST'))).status, 201);
    assert.equal((await reposts.POST(change('POST'))).status, 201);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS total FROM nook_reposts WHERE post_id=? AND user_id=?')
      .get(post, f.profile).total, 1);
    const response = await reposts.POST(change('POST', 'Comentário #Leitura'));
    assert.equal(response.status, 201);
    const { quote_id: quote } = await response.json();
    const list = search => reposts.GET(f.request('/api/nook-posts/reposts?' + search));
    assert.equal((await (await list('post_id=' + post)).json()).nookled, true);
    assert.deepEqual((await (await list('post_id=' + post + '&status=1')).json()), { nookled: true });
    const profilePosts = (await (await list('profile_id=' + f.profile)).json()).posts;
    assert.equal(profilePosts.find(item => item.id === quote).body, 'Comentário #Leitura');
    assert.equal(profilePosts.find(item => item.id === post).repost.comment, null);

    const load = async (name, search) => (await route(name).GET(f.request('/api/' + name + '?' + search))).json();
    const tagged = await load('feed', 'tag=leitura');
    assert.equal(tagged.posts[0].id, quote);
    assert.equal(tagged.posts[0].quote.id, post);
    assert.equal(tagged.posts[0].quote.body, originalText.slice(0, 400));
    assert.deepEqual(tagged.posts[0].quote.media.map(item => [item.id, item.media_type]),
      [[clip, 'video'], [photo, 'gif']]);
    assert.deepEqual(tagged.posts[0].quote.linked_video_ids, [linkedClip]);
    assert.deepEqual((await load('nook-posts/detail', 'id=' + quote)).post.quote.media, tagged.posts[0].quote.media);

    const reaction = await route('nook-posts/reactions').POST(f.request('/api/nook-posts/reactions', 'POST', { post_id: quote, emoji: '❤️' }));
    assert.equal(reaction.status, 201);
    assert.ok((await load('nook-posts/detail', 'id=' + quote)).post.user_reactions.includes('❤️'));
    assert.deepEqual((await load('nook-posts/detail', 'id=' + post)).post.user_reactions, []);

    const savePost = id => route('nook-posts/save').POST(f.request('/api/nook-posts/save', 'POST', { post_id: id }));
    assert.equal((await savePost(quote)).status, 201);
    f.sqlite.prepare('INSERT INTO nook_saved_posts(id,user_id,post_id) VALUES(?,?,?)').run('previous-save', f.profile, post);
    const saved = await load('nook-posts/save', 'list=1');
    assert.deepEqual(new Set(saved.posts.map(item => item.id)), new Set([quote, post]));

    const reply = '33000000-0000-4000-8000-000000000004';
    f.sqlite.prepare("INSERT INTO nook_comments(id,post_id,author_id,content) VALUES(?,?,?,'Resposta salva')").run(reply, quote, peer.profile);
    f.sqlite.prepare('INSERT INTO nook_saved_replies(user_id,comment_id) VALUES(?,?)').run(f.profile, reply);
    const replies = await load('nook-comments', 'saved=1');
    assert.equal(replies.comments[0].id, reply);
    assert.equal(replies.comments[0].post_id, quote);

    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer.profile);
    assert.equal((await load('nook-posts/detail', 'id=' + quote)).post.quote, null);
    f.sqlite.prepare('UPDATE profiles SET is_private=0 WHERE id=?').run(peer.profile);
    f.sqlite.prepare('UPDATE profiles SET reposts_private=1 WHERE id=?').run(f.profile);
    f.setToken(peer.hash);
    assert.equal((await route('nook-posts/detail').GET(f.request('/api/nook-posts/detail?id=' + quote))).status, 404);
    assert.deepEqual((await (await list('post_id=' + post)).json()).reposts, []);
    f.setToken(f.hash);
    assert.equal((await reposts.DELETE(change('DELETE'))).status, 200);
    assert.equal((await (await list('post_id=' + post)).json()).nookled, false);
    assert.equal((await load('nook-posts/detail', 'id=' + quote)).post.id, quote);
  } finally { f.sqlite.close(); }
});

test('D1 chapter banners use preview storage and respect draft visibility', async () => {
  const f = fixture();
  try {
    const story = '33000000-0000-4000-8000-000000000011';
    const chapter = '33000000-0000-4000-8000-000000000012';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,release_at) VALUES(?,?,'Livro','infinity')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES(?,?,1,'Capítulo','Texto',0,'draft')").run(chapter,story);
    const banner = f.load(root+'/app/api/chapters/[id]/banner/route.ts');
    const media = f.load(root+'/app/api/content-media/route.ts');
    const update = form => banner.PUT(new Request('https://preview.invalid/api/banner',{
      method:'PUT', headers:{origin:'https://preview.invalid'}, body:form,
    }),{params:Promise.resolve({id:chapter})});
    const file = new FormData();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=', 'base64');
    file.set('file',new File([png],'banner.png',{type:'image/png'}));
    const uploaded = await update(file);
    assert.equal(uploaded.status,200);
    const {banner_url} = await uploaded.json();
    assert.match(banner_url,/^\/api\/content-media\?/);
    assert.equal(f.objects.size,1);
    assert.equal((await media.GET(f.request(banner_url))).status,200);
    f.setToken(null);
    assert.equal((await media.GET(f.request(banner_url))).status,404);
    f.setToken(f.hash);
    const remove = new FormData();
    remove.set('remove','true');
    assert.equal((await update(remove)).status,200);
    assert.equal(f.objects.size,0);
    assert.equal((await media.GET(f.request(banner_url))).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 admin reports scope the queue and audit a confirmed moderation decision', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('moderation','Moderação','moderacao')");
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    const reportRoute = f.load(root+'/app/api/reports/route.ts');
    const review = f.load(root+'/app/api/admin/reports/route.ts');
    f.setToken(peer.hash);
    const submitted = await reportRoute.POST(f.request('/api/reports','POST',{
      content_type:'profile',content_id:f.profile,reason:'spam',
    }));
    assert.equal(submitted.status,201);
    const {report_id:id} = await submitted.json();
    assert.equal((await review.GET()).status,403);
    f.setToken(f.hash);
    const initial = await (await review.GET()).json();
    assert.equal(initial.reports[0].reporter.username,'http_peer');
    assert.equal(initial.reports[0].content_hidden,false);
    const patch = confirm => review.PATCH(f.request('/api/admin/reports','PATCH',{id,status:'resolved',confirm}));
    assert.equal((await patch(false)).status,400);
    assert.equal((await patch(true)).status,200);
    assert.equal((await patch(true)).status,409);
    assert.equal((await (await review.GET()).json()).reports[0].status,'resolved');
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE subject_id=?").get(id).n,1);
  } finally { f.sqlite.close(); }
});

test('D1 admin overview protects global counts and scopes department staff', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const overview = f.load(root+'/app/api/admin/overview/route.ts');
    assert.equal((await overview.GET()).status,403);
    f.sqlite.exec(`INSERT OR IGNORE INTO permissions(code,name,scope) VALUES ('admin.view','Painel','department');
      INSERT INTO departments(id,name,slug) VALUES ('dept-a','Equipe A','equipe-a'),('dept-b','Equipe B','equipe-b');
      INSERT INTO team_roles(id,department_id,name) VALUES ('role-a','dept-a','Staff'),('role-b','dept-b','Staff');
      INSERT INTO team_role_permissions(role_id,permission_code) VALUES ('role-a','admin.view');`);
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id,status) VALUES('member',?,'dept-a','role-a','active')").run(f.user);
    assert.deepEqual(await (await overview.GET()).json(),{
      is_platform_admin:false, stats:{users:null,departments:1,roles:1,members:1},
    });
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    f.setToken(peer.hash);
    assert.deepEqual(await (await overview.GET()).json(),{
      is_platform_admin:true, stats:{users:2,departments:2,roles:2,members:1},
    });
  } finally { f.sqlite.close(); }
});

test('D1 opportunities validate required answers and audit a single application', async () => {
  const f = fixture();
  try {
    const id = '33000000-0000-4000-8000-000000000021';
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES ('staff','Equipe','equipe')");
    f.sqlite.prepare(`INSERT INTO opportunities(id,department_id,title,questions,opens_at,closes_at,status)
      VALUES (?,'staff','Vaga',?,'2000-01-01','2099-01-01','open')`)
      .run(id,JSON.stringify([{id:'motivo',required:true}]));
    const route = f.load(root+'/app/api/opportunities/route.ts');
    assert.equal((await (await route.GET()).json()).opportunities[0].department.name,'Equipe');
    const apply = answers => route.POST(f.request('/api/opportunities','POST',{opportunity_id:id,answers}));
    assert.equal((await apply({motivo:'   '})).status,400);
    assert.equal((await apply({motivo:'Teste',extra:'Inválida'})).status,400);
    assert.equal((await apply({motivo:'Teste'})).status,201);
    assert.equal((await apply({motivo:'Teste'})).status,409);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE action='application.submitted'").get().n,1);
    f.sqlite.prepare("UPDATE opportunities SET status='closed' WHERE id=?").run(id);
    assert.equal((await apply({motivo:'Teste'})).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 profile update changes only the authenticated profile', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root+'/app/api/profile/update/route.ts');
    const patch = body => route.PATCH(f.request('/api/profile/update','PATCH',body));
    assert.equal((await patch({theme_color:'invalid'})).status,400);
    assert.equal((await patch({pronouns:'x'.repeat(41)})).status,400);
    const response = await patch({id:peer.profile,display_name:' Leitora ',bio:'',pronouns:' ela/dela ',theme_color:'#ABCDEF',spotify_url:null});
    assert.equal(response.status,200);
    const {user} = await response.json();
    assert.equal(user.id,f.profile);
    assert.equal(user.display_name,'Leitora');
    assert.equal(user.bio,null);
    assert.equal(user.pronouns,'ela/dela');
    const feed = f.load(root+'/lib/database/d1-feed-read.ts');
    const publicProfile = f.load(root+'/lib/database/d1-public-profile.ts');
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES('pronouns-post',?,'Post')").run(f.profile);
    assert.equal((await feed.readD1Feed(f.db,null,false,'',null,20)).posts[0].author.pronouns,'ela/dela');
    assert.equal((await publicProfile.d1PublicProfile(f.db,null,'http_reader')).user.pronouns,'ela/dela');
    assert.equal((await (await patch({pronouns:''})).json()).user.pronouns,null);
    assert.equal(user.theme_color,'#abcdef');
    assert.equal(user.spotify_link,null);
    assert.equal(typeof user.verified,'boolean');
    assert.equal(f.sqlite.prepare('SELECT display_name FROM profiles WHERE id=?').get(peer.profile).display_name,null);
    f.setToken(null);
    assert.equal((await patch({display_name:'Sem sessão'})).status,401);
  } finally { f.sqlite.close(); }
});

test('D1 profile editor reads saved music and preserves it when other fields change', async () => {
  const f = fixture();
  try {
    const sessionCookie = 'profile-music-session';
    const { createHash } = nativeRequire('node:crypto');
    const tokenHash = createHash('sha256').update(sessionCookie).digest('hex');
    f.sqlite.prepare('UPDATE auth_sessions SET token_hash=? WHERE user_id=?').run(tokenHash, f.user);
    f.setToken(tokenHash);
    f.setSessionCookie(sessionCookie);
    const music = { url: 'https://www.youtube.com/watch?v=abcdefghijk', title: 'Uma canção', image: null };
    f.sqlite.prepare('UPDATE profiles SET spotify_link=? WHERE id=?').run(JSON.stringify(music), f.profile);
    const auth = f.load(root+'/app/api/auth/me/route.ts');
    const profile = f.load(root+'/app/api/profile/update/route.ts');
    const read = async query => (await (await auth.GET(f.request('/api/auth/me'+query))).json()).user;
    const patch = async body => (await (await profile.PATCH(f.request('/api/profile/update','PATCH',body))).json()).user;

    assert.deepEqual((await read('')).spotify_link, music);
    assert.equal((await read('?summary=1')).spotify_link, undefined);
    assert.deepEqual((await patch({bio:'Bio atualizada'})).spotify_link, music);
    assert.deepEqual((await patch({avatar_position:'right'})).spotify_link, music);
    assert.equal((await patch({spotify_url:''})).spotify_link, null);
    assert.equal((await read('')).spotify_link, null);
  } finally { f.sqlite.close(); }
});

test('D1 literary events support editing, image access, enrollment and deactivation', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const id = '33000000-0000-4000-8000-000000000031';
    const story = '33000000-0000-4000-8000-000000000032';
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'Obra')").run(story,peer.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES('event-chapter',?,1,'Capítulo','Texto',1)").run(story);
    const route = f.load(root+'/app/api/events/route.ts');
    const event = {id,title:'Evento',description:'Descrição',starts_at:'2000-01-01',ends_at:'2099-01-01',
      details:{format:'Mostra literária',eligibility:'',entry_limit:'Ilimitadas',instructions:'Leia',rules:'Regras',designCredit:'@designer',topics:[],images:[{alt:'Capa'}]}};
    const multipart = (method, body, upload) => {
      const form = new FormData();
      form.set('event',JSON.stringify(body));
      if (upload) {
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=', 'base64');
        form.set('image-0',new File([png],'event.png',{type:'image/png'}));
      }
      return new Request('https://preview.invalid/api/events',{method,headers:{origin:'https://preview.invalid'},body:form});
    };
    f.setToken(peer.hash);
    assert.equal((await route.POST(multipart('POST',event,true))).status,403);
    f.setToken(f.hash);
    assert.equal((await route.POST(multipart('POST',event,true))).status,201);
    const list = () => route.GET(f.request('/api/events?evento='+id));
    const saved = (await (await list()).json()).events[0];
    assert.equal(saved.details.designCredit,'@designer');
    const imageUrl = '/api/events?event='+id+'&image='+saved.details.images[0].id;
    assert.equal((await route.GET(f.request(imageUrl))).status,200);
    assert.equal((await route.PATCH(multipart('PATCH',{...saved,title:'Editado'},false))).status,200);
    assert.equal((await route.PATCH(multipart('PATCH',saved,false))).status,409);
    f.setToken(peer.hash);
    const enroll = () => route.POST(f.request('/api/events','POST',{action:'enter',event_id:id,story_id:story}));
    assert.equal((await enroll()).status,200);
    assert.equal((await enroll()).status,200);
    const remove = () => route.POST(f.request('/api/events','POST',{
      action:'remove_entry',event_id:id,story_id:story,reason:'Fora dos requisitos do evento',
    }));
    assert.equal((await remove()).status,403);
    f.setToken(f.hash);
    assert.equal((await remove()).status,200);
    assert.equal(f.sqlite.prepare('SELECT removed_by FROM event_entry_removals WHERE event_id=?').get(id).removed_by,f.user);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM story_event_entries WHERE event_id=?').get(id).n,0);
    f.setToken(peer.hash);
    assert.equal((await enroll()).status,403);
    f.setToken(f.hash);
    assert.equal((await route.PATCH(f.request('/api/events','PATCH',{id,active:false}))).status,200);
    f.setToken(null);
    assert.equal((await (await list()).json()).events.length,0);
    assert.equal((await route.GET(f.request(imageUrl))).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 Nookulture can manage events without platform administration', async () => {
  const f = fixture();
  try {
    const account = 'fef49e1b-a494-4bb7-af84-68ffa23bcc36';
    const hash = 'f'.repeat(64);
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'nookulture-test','pw','culture-key')").run(account);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES(?,?,'nookulture-test')").run(account,account);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('culture-session',?,?,'2099-01-01')").run(account,hash);
    const route = f.load(root+'/app/api/events/route.ts');
    const create = () => route.POST(f.request('/api/events','POST',{action:'create',title:'Evento',description:'Descrição',
      starts_at:'2098-01-01',ends_at:'2099-01-01'}));
    assert.equal((await create()).status,403);
    f.setToken(hash);
    assert.equal((await create()).status,201);
    assert.equal((await (await route.GET(f.request('/api/events'))).json()).can_manage,true);
    const admin = f.load(root+'/app/api/admin/access/route.ts');
    assert.equal((await (await admin.GET(f.request('/api/admin/access'))).json()).allowed,false);
  } finally { f.sqlite.close(); }
});

test('D1 stickers save and list media separately for each profile', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root+'/app/api/stickers/route.ts');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=', 'base64');
    const form = new FormData();
    form.set('file',new File([png],'sticker.png',{type:'image/png'}));
    const saved = await route.POST(new Request('https://preview.invalid/api/stickers',{method:'POST',body:form}));
    assert.equal(saved.status,201);
    const {sticker} = await saved.json();
    assert.equal(f.objects.size,1);
    const list = () => route.GET(f.request('/api/stickers'));
    assert.equal((await (await list()).json()).stickers[0].id,sticker.id);
    f.setToken(peer.hash);
    assert.deepEqual((await (await list()).json()).stickers,[]);
  } finally { f.sqlite.close(); }
});

test('D1 feed media uploads require post ownership and enforce four attachments', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const id = '33000000-0000-4000-8000-000000000041';
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,'Post')").run(id,f.profile);
    const route = f.load(root+'/app/api/nook-posts/media/route.ts');
    const content = f.load(root+'/app/api/content-media/route.ts');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=', 'base64');
    const upload = () => {
      const form = new FormData();
      form.set('post_id',id);
      form.set('file',new File([png],'post.png',{type:'image/png'}));
      return route.POST(new Request('https://preview.invalid/api/nook-posts/media',{method:'POST',body:form}));
    };
    f.setToken(peer.hash);
    assert.equal((await upload()).status,403);
    f.setToken(f.hash);
    const first = await upload();
    assert.equal(first.status,201);
    const {media} = await first.json();
    assert.equal((await content.GET(f.request(media.media_url))).status,200);
    for (let index=0;index<3;index++) assert.equal((await upload()).status,201);
    assert.equal((await upload()).status,400);
    assert.equal(f.objects.size,4);
  } finally { f.sqlite.close(); }
});

test('D1 discovery excludes blocked stories and ranks the selected fandom', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,fandom) VALUES('book',?,'Obra','Fã Clube')").run(peer.profile);
    f.sqlite.exec(`INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES ('chapter','book',1,'Capítulo','Texto',1);
      INSERT INTO tag_categories(id,name,slug) VALUES ('genres','Gênero','genre');
      INSERT INTO tags(id,name,slug,category_id) VALUES ('fantasy','Fantasia','fantasia','genres');
      INSERT INTO story_tags(story_id,tag_id) VALUES ('book','fantasy');`);
    f.sqlite.prepare("INSERT INTO discovery_preferences(user_id,favorite_fandoms) VALUES(?,'[\"Fa Clube\"]')").run(f.user);
    f.sqlite.prepare("INSERT INTO reading_progress(user_id,story_id,chapter_id,progress_percent,position) VALUES(?,'book','chapter',50,4)").run(f.profile);
    f.sqlite.prepare("INSERT INTO story_daily_engagement(story_id,reader_id,viewed,read) VALUES('book',?,1,1)").run(f.profile);
    const route = f.load(root+'/app/api/discovery/route.ts');
    const response = await route.GET();
    assert.equal(response.status,200);
    const home = await response.json();
    assert.equal(home.user.username,'http_reader');
    assert.equal(home.weekly[0].id,'book');
    assert.equal(home.for_you[0].id,'book');
    assert.equal(home.continue_reading[0].chapter_id,'chapter');
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer.profile,f.profile);
    const blocked = await (await route.GET()).json();
    assert.deepEqual(blocked.new_fandom,[]);
    assert.deepEqual(blocked.continue_reading,[]);
    f.setToken(null);
    assert.equal((await route.GET()).status,401);
  } finally { f.sqlite.close(); }
});

test('D1 story creation saves the draft, tags and gated cover together', async () => {
  const f = fixture();
  try {
    f.sqlite.exec("INSERT INTO tag_categories(id,name,slug) VALUES('genres','Gênero','genre')");
    const route = f.load(root+'/app/api/stories/create/route.ts');
    const media = f.load(root+'/app/api/content-media/route.ts');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=', 'base64');
    const create = (orientation = 'landscape') => {
      const form = new FormData();
      form.set('cover_orientation',orientation);
      for (const [key,value] of Object.entries({title:'Título',genre:'Fantasia',tags:'Aventura,Fantasia',
        story_kind:'original',allows_download:'true',series_name:'Saga',series_volume:'1'})) form.set(key,value);
      form.set('cover',new File([png],'cover.png',{type:'image/png'}));
      return route.POST(new Request('https://preview.invalid/api/stories/create',{method:'POST',body:form}));
    };
    assert.equal((await create('square')).status,400);
    const created = await create();
    assert.equal(created.status,201);
    const {story} = await created.json();
    assert.equal(story.author_id,f.profile);
    assert.equal(story.cover_orientation,'landscape');
    assert.equal(f.sqlite.prepare('SELECT allows_download,release_at FROM stories WHERE id=?').get(story.id).release_at,'infinity');
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM story_tags WHERE story_id=?').get(story.id).n,2);
    assert.equal((await media.GET(f.request(story.cover_url))).status,200);
    assert.equal((await create()).status,500);
    assert.equal(f.objects.size,1);
    f.setToken(null);
    assert.equal((await media.GET(f.request(story.cover_url))).status,404);
    assert.equal((await create()).status,401);
  } finally { f.sqlite.close(); }
});

test('D1 story creation accepts a soundtrack when Workers refuses to follow a preview redirect', async (t) => {
  const f = fixture();
  try {
    const route = f.load(root+'/app/api/stories/create/route.ts');
    const playlist = 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M';
    const fetchPreview = t.mock.method(globalThis, 'fetch', async (_input, options) => {
      if (options?.redirect === 'error') throw new TypeError('Unsupported redirect mode in Workers');
      return new Response(null, {status:302, headers:{location:'https://example.com/preview'}});
    });
    const form = new FormData();
    form.set('title','História com trilha');
    form.set('story_kind','original');
    form.set('rating','18');
    form.set('content_warnings','Aviso de conteúdo da obra.');
    form.set('spotify_url',playlist);
    const response = await route.POST(new Request('https://preview.invalid/api/stories/create',{method:'POST',body:form}));
    assert.equal(response.status,201);
    assert.equal(fetchPreview.mock.callCount(),1);
    const [endpoint,options] = fetchPreview.mock.calls[0].arguments;
    assert.equal(endpoint.origin,'https://open.spotify.com');
    assert.equal(options.redirect,'manual');
    const {story} = await response.json();
    const saved = f.sqlite.prepare('SELECT rating, content_warnings, spotify_link FROM stories WHERE id=?').get(story.id);
    assert.equal(saved.rating,'18');
    assert.equal(saved.content_warnings,'Aviso de conteúdo da obra.');
    assert.equal(JSON.parse(saved.spotify_link).url,playlist);
  } finally { f.sqlite.close(); }
});

test('D1 application review requires a private agreement before activating a role', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const opportunity = '33000000-0000-4000-8000-000000000051';
    const application = '33000000-0000-4000-8000-000000000052';
    const role = '33000000-0000-4000-8000-000000000053';
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('team','Equipe','equipe')");
    f.sqlite.prepare("INSERT INTO opportunities(id,department_id,title,opens_at,closes_at) VALUES(?,'team','Vaga','2000-01-01','2099-01-01')").run(opportunity);
    f.sqlite.prepare("INSERT INTO team_roles(id,department_id,name) VALUES(?,'team','Cargo')").run(role);
    f.sqlite.prepare('INSERT INTO applications(id,opportunity_id,user_id) VALUES(?,?,?)').run(application,opportunity,peer.user);
    const route = f.load(root+'/app/api/admin/applications/route.ts');
    const request = method=>f.request('/api/admin/applications',method,method==='PATCH'?{id:application,status:'approved',confirm:true,role_id:role}:undefined);
    assert.equal((await route.GET(request('GET'))).status,403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    f.setToken(peer.hash);
    assert.equal((await route.PATCH(request('PATCH'))).status,403);
    f.setToken(f.hash);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    f.sqlite.prepare("INSERT INTO recruitment_access(department_id,user_id) VALUES('team',?)").run(f.user);
    const listed = await (await route.GET(request('GET'))).json();
    assert.equal(listed.applications[0].applicant.username,'http_peer');
    assert.deepEqual(listed.applications[0].opportunity.questions,[]);
    assert.equal((await route.PATCH(request('PATCH'))).status,200);
    assert.equal((await route.PATCH(request('PATCH'))).status,400);
    assert.equal(f.sqlite.prepare('SELECT user_id FROM team_memberships WHERE role_id=?').get(role),undefined);
    const agreementRoute = f.load(root+'/app/api/applications/agreement/route.ts');
    const mine = f.load(root+'/app/api/applications/mine/route.ts');
    const agreementPath = '/api/applications/agreement';
    const acceptance = { id: application, action: 'accept', version: '1.0', confirm: true, allowAnnouncement: true };
    assert.equal((await agreementRoute.POST(f.request(agreementPath,'POST',acceptance))).status,409);
    assert.equal((await agreementRoute.GET(f.request(agreementPath+'?id='+application))).status,404);
    assert.equal((await (await route.GET(request('GET'))).json()).applications[0].can_announce,0);
    f.sqlite.prepare("UPDATE team_roles SET name='Alterado' WHERE id=?").run(role);
    f.setToken(peer.hash);
    const personal = await (await mine.GET()).json();
    assert.equal(personal.applications[0].agreement.document.role,'Cargo');
    assert.equal(personal.applications[0].agreement.accepted_at,null);
    assert.equal((await agreementRoute.POST(f.request(agreementPath,'POST',acceptance,'https://foreign.invalid'))).status,403);
    assert.equal((await agreementRoute.POST(f.request(agreementPath,'POST',{ ...acceptance, version: '0.9' }))).status,409);
    assert.equal((await agreementRoute.POST(f.request(agreementPath,'POST',acceptance))).status,200);
    assert.equal((await agreementRoute.POST(f.request(agreementPath,'POST',acceptance))).status,409);
    const copy = await agreementRoute.GET(f.request(agreementPath+'?id='+application));
    assert.match(await copy.text(),/Aceite registrado.*@http_peer/);
    assert.equal(f.sqlite.prepare('SELECT user_id FROM team_memberships WHERE role_id=?').get(role).user_id,peer.user);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM user_notifications WHERE notification_type='application_agreement'").get().n,1);
    const welcome = f.sqlite.prepare("SELECT user_id,body,href FROM user_notifications WHERE notification_type='application_agreement'").get();
    assert.equal(welcome.user_id,peer.user);
    assert.match(welcome.body,/chefia do departamento/);
    assert.match(welcome.body,/sigilo/);
    assert.equal(welcome.href,'/oportunidades#candidatura-'+application);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE action='application.agreement_signed'").get().n,1);
    f.setToken(f.hash);
    assert.equal((await (await route.GET(request('GET'))).json()).applications[0].can_announce,1);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE user_id=?').run(peer.user);
    assert.equal((await (await route.GET(request('GET'))).json()).applications[0].can_announce,0);
    f.sqlite.prepare('UPDATE profiles SET is_private=0 WHERE user_id=?').run(peer.user);
    const owner = 'be272a49-1f7b-49ca-998f-d265029f4b34';
    const ownerToken = 'f'.repeat(64);
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'nooklie_owner','x','owner')").run(owner);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username) VALUES(?,?,'nooklie_owner')").run(owner,owner);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('owner',?,?,'2099-01-01')").run(owner,ownerToken);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(owner);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('jornal','Jornal Nooklie','jornal-nooklie')");
    f.setToken(ownerToken);
    const work = f.load(root+'/app/api/team/work/route.ts');
    const article = { department: 'jornal-nooklie', title: 'Boas-vindas', summary: 'Resumo', body: 'Anúncio' };
    const edit = data => work.POST(f.request('/api/team/work','POST',{ ...article, ...data }));
    const draft = await edit({ action: 'create', appointmentId: application });
    assert.equal(draft.status,201,await draft.clone().text());
    const { id } = await draft.json();
    const workPath = '/api/team/work?area=jornal-nooklie';
    const feed = await work.GET(f.request(workPath));
    assert.match(feed.headers.get('cache-control'), /no-store/);
    assert.equal((await feed.json()).items[0].id,id);
    const detail = await work.GET(f.request(workPath+'&item='+id));
    assert.equal((await detail.json()).canEditDraft,true);
    f.setToken(null);
    assert.equal((await work.GET(f.request(workPath+'&item='+id))).status,403);
    f.setToken(ownerToken);
    assert.deepEqual(await (await edit({ action: 'create', appointmentId: application })).json(),{ id });
    assert.equal((await edit({ action: 'submit', id, revision: 1 })).status,200);
    assert.equal((await edit({ action: 'approve', id, revision: 2 })).status,200);
    f.setToken(peer.hash);
    assert.equal((await agreementRoute.PATCH(f.request(agreementPath,'PATCH',{ id: application, action: 'withdraw_announcement' }))).status,200);
    f.setToken(ownerToken);
    assert.equal((await edit({ action: 'publish', id, revision: 3 })).status,409);
    assert.equal(f.sqlite.prepare('SELECT status FROM team_work_items WHERE id=?').get(id).status,'approved');
  } finally { f.sqlite.close(); }
});

test('D1 team work filters and stage counts share the same department, author and title scope', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('design-test','Design','design-test'),('events-test','Eventos','events-test')");
    const insert = f.sqlite.prepare('INSERT INTO team_work_items(id,department_id,author_id,title,status) VALUES(?,?,?,?,?)');
    for (let index = 0; index < 28; index += 1) {
      insert.run(`task-${index}`, 'design-test', f.user, `Capa ${index}`, index < 27 ? 'todo' : 'done');
    }
    insert.run('other-author', 'design-test', peer.user, 'Capa Editorial', 'doing');
    insert.run('other-title', 'design-test', f.user, 'Reunião', 'doing');
    insert.run('other-department', 'events-test', f.user, 'Capa do Evento', 'todo');

    const { countWorkByStatus, listWork, workPageSize } = f.load(root + '/lib/database/d1-team-work.ts');
    const first = await listWork(f.db, 'design-test', 1, 'todo', f.user, 'CAPA');
    const second = await listWork(f.db, 'design-test', 2, 'todo', f.user, 'CAPA');
    assert.equal(first.results.length, workPageSize + 1);
    assert.equal(second.results.length, 2);
    assert.equal(new Set([...first.results.slice(0, workPageSize), ...second.results].map(row => row.id)).size, 27);
    const counts = await countWorkByStatus(f.db, 'design-test', f.user, 'CAPA');
    assert.deepEqual(Object.fromEntries(counts.results.map(row => [row.status, row.total])), { done: 1, todo: 27 });
    assert.equal((await listWork(f.db, 'design-test', 1, null, null, '%')).results.length, 0);
  } finally { f.sqlite.close(); }
});

test('D1 chat evidence can be read only by authorized staff and is audited', async () => {
  const f = fixture();
  const previous = process.env.CHAT_ENCRYPTION_KEY_V2;
  try {
    process.env.CHAT_ENCRYPTION_KEY_V2 = 'd'.repeat(64);
    const peer = addMigrationPeer(f);
    const thread = '33000000-0000-4000-8000-000000000061';
    const message = '33000000-0000-4000-8000-000000000062';
    const {encryptChat,encodeChatBody}=f.load(root+'/lib/chat/crypto.ts');
    f.sqlite.prepare("INSERT INTO chat_threads(id,initiator_id,recipient_id,status) VALUES(?,?,?,'accepted')").run(thread,f.profile,peer.profile);
    f.sqlite.prepare('INSERT INTO chat_messages(id,thread_id,sender_id,body_cipher,cipher_version) VALUES(?,?,?,?,2)')
      .run(message,thread,peer.profile,encodeChatBody(encryptChat(Buffer.from('Evidência'),thread+':'+message+':body')));
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('moderation','Moderação','moderacao')");
    const route=f.load(root+'/app/api/chat/reports/route.ts');
    const send=()=>route.POST(f.request('/api/chat/reports','POST',{thread_id:thread,message_id:message,reason:'Teste de denúncia'}));
    assert.equal((await send()).status,201);
    assert.equal((await route.GET()).status,403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    f.setToken(peer.hash);
    const response=await route.GET();
    assert.equal(response.status,200);
    const {reports}=await response.json();
    assert.equal(reports[0].evidence.body,'Evidência');
    assert.equal(reports[0].reporter.username,'http_reader');
    assert.equal(reports[0].target.username,'http_peer');
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM chat_audit_access').get().n,1);
    assert.equal((await route.PATCH(f.request('/api/chat/reports','PATCH',{id:reports[0].id}))).status,200);
    assert.equal(f.sqlite.prepare('SELECT status FROM chat_reports WHERE id=?').get(reports[0].id).status,'reviewed');
  } finally {
    if (previous===undefined) delete process.env.CHAT_ENCRYPTION_KEY_V2;
    else process.env.CHAT_ENCRYPTION_KEY_V2=previous;
    f.sqlite.close();
  }
});

test('D1 explore matches normalized queries, tags and private author access', async () => {
  const f = fixture();
  try {
    const peer=addMigrationPeer(f);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,fandom,cover_orientation) VALUES('catalog',?,'Coração','Aventura','landscape')").run(peer.profile);
    f.sqlite.exec("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES('catalog-chapter','catalog',1,'Capítulo','Texto',1)");
    const route=f.load(root+'/app/api/explore/route.ts');
    const search=async query=>(await route.GET(f.request('/api/explore?'+query))).json();
    const [catalogStory] = (await search('q=coracao&includeTag=aventura')).stories;
    assert.equal(catalogStory.id,'catalog');
    assert.equal(catalogStory.cover_orientation,'landscape');
    assert.deepEqual((await search('excludeTag=aventura')).stories,[]);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer.profile);
    assert.deepEqual((await search('q=coracao')).stories,[]);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(f.profile,peer.profile);
    assert.equal((await search('q=coracao')).stories[0].author.username,'http_peer');
  } finally { f.sqlite.close(); }
});

test('D1 social stories are visible to their author and followers and can be removed', async () => {
  const f=fixture();
  try {
    const peer=addMigrationPeer(f);
    const route=f.load(root+'/app/api/stories/route.ts');
    const media=f.load(root+'/app/api/content-media/route.ts');
    const form=new FormData();
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=','base64');
    form.set('file',new File([png],'story.png',{type:'image/png'}));
    form.set('thought','Oi');
    form.set('link','https://example.com/edit');
    form.set('poll_question','Qual capa?');
    form.append('poll_option','Rosa');
    form.append('poll_option','Preta');
    const upload = origin => route.POST(new Request('https://preview.invalid/api/stories',{
      method:'POST', headers:{origin}, body:form,
    }));
    assert.equal((await upload('https://foreign.invalid')).status,403);
    const saved=await upload('https://preview.invalid');
    assert.equal(saved.status,201);
    const {story}=await saved.json();
    assert.equal(story.thought,'Oi');
    f.setToken(peer.hash);
    assert.equal((await media.GET(f.request(story.media_url))).status,404);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(peer.profile,f.profile);
    const posted = (await (await route.GET()).json()).stories[0];
    assert.equal(posted.user.username,'http_reader');
    assert.equal(posted.link_url,'https://example.com/edit');
    assert.deepEqual(posted.poll,{question:'Qual capa?',options:['Rosa','Preta'],choice:null,totals:null});
    const interaction=f.load(root+'/app/api/social-stories/[id]/interaction/route.ts');
    const vote = choice => interaction.POST(f.request('/api/social-stories/'+story.id+'/interaction','POST',{action:'vote',choice}),{
      params:Promise.resolve({id:story.id}),
    });
    assert.equal((await vote(2)).status,404);
    assert.deepEqual(await (await vote(1)).json(),{choice:1,totals:[0,1],saved:true});
    assert.deepEqual(await (await vote(0)).json(),{choice:1,totals:[0,1],saved:false});
    assert.equal((await media.GET(f.request(story.media_url))).status,200);
    const ranged = await media.GET(new Request('https://preview.invalid'+story.media_url,{headers:{range:'bytes=1-3'}}));
    assert.equal(ranged.status,206);
    assert.deepEqual(Buffer.from(await ranged.arrayBuffer()),png.subarray(1,4));
    const remove=()=>route.DELETE(f.request('/api/stories','DELETE',{id:story.id}));
    assert.equal((await remove()).status,404);
    f.setToken(f.hash);
    assert.equal((await remove()).status,200);
    assert.equal(f.objects.size,0);
  } finally { f.sqlite.close(); }
});

test('D1 mood stories need no upload, expire after 24 hours and respect story visibility', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root + '/app/api/stories/route.ts');
    const publish = (text, attach = false) => {
      const form = new FormData();
      form.set('kind', 'mood');
      form.set('thought', text);
      if (attach) form.set('file', new File(['unused'], 'story.png', { type: 'image/png' }));
      return route.POST(new Request('https://preview.invalid/api/stories', {
        method: 'POST', headers: { origin: 'https://preview.invalid' }, body: form,
      }));
    };
    const list = async () => (await (await route.GET()).json()).stories;
    f.sqlite.prepare('UPDATE profiles SET mood=? WHERE id=?').run('Lendo', f.profile);

    assert.equal((await publish('   ')).status, 400);
    assert.equal((await publish('x'.repeat(81))).status, 400);
    assert.equal((await publish('Com anexo', true)).status, 400);
    const saved = await publish('  Com saudade de escrever  ');
    assert.equal(saved.status, 201);
    const { story } = await saved.json();
    assert.equal(story.media_type, 'mood');
    assert.equal(story.thought, 'Com saudade de escrever');
    assert.equal(story.media_url, null);
    assert.equal(Date.parse(story.expires_at) - Date.parse(story.created_at), 86_400_000);
    assert.equal(f.objects.size, 0);
    assert.equal(f.sqlite.prepare('SELECT mood FROM profiles WHERE id=?').get(f.profile).mood, 'Lendo');
    assert.equal((await list())[0].media_type, 'mood');

    f.setToken(peer.hash);
    assert.deepEqual(await list(), []);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(peer.profile, f.profile);
    assert.equal((await list())[0].id, story.id);
    f.sqlite.prepare("UPDATE social_stories SET expires_at='2000-01-01T00:00:00Z' WHERE id=?").run(story.id);
    assert.deepEqual(await list(), []);

    f.setToken(f.hash);
    assert.equal((await route.DELETE(f.request('/api/stories', 'DELETE', { id: story.id }))).status, 200);
    assert.equal(f.objects.size, 0);
  } finally { f.sqlite.close(); }
});

test('D1 public profile hides private content and returns public lists and posts to followers', async () => {
  const f=fixture();
  try {
    const peer=addMigrationPeer(f);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer.profile);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES('profile-story',?,'Livro')").run(peer.profile);
    f.sqlite.exec("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES('public-chapter','profile-story',1,'Capítulo','Texto',1)");
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES('profile-post',?,'Mural')").run(peer.profile);
    f.sqlite.prepare("INSERT INTO reading_lists(id,user_id,name,is_public) VALUES('profile-list',?,'Lista',1)").run(peer.profile);
    f.sqlite.exec("INSERT INTO reading_list_items(id,list_id,story_id,position) VALUES('entry','profile-list','profile-story',0)");
    const route=f.load(root+'/app/api/public-profile/[username]/route.ts');
    const profile=async()=>await (await route.GET(f.request('/api/public-profile/http_peer'),{
      params:Promise.resolve({username:'http_peer'}),
    })).json();
    assert.equal((await profile()).restricted,true);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(f.profile,peer.profile);
    const visible=await profile();
    assert.equal(visible.restricted,false);
    assert.equal(visible.user.user_id,undefined);
    assert.equal(visible.stories[0].title,'Livro');
    assert.equal(visible.posts[0].body,'Mural');
    assert.equal(visible.reading_lists[0].items[0].story.id,'profile-story');
  } finally { f.sqlite.close(); }
});

test('D1 story details edit metadata, restrict drafts and require password for deletion', async () => {
  const f=fixture();
  try {
    const peer=addMigrationPeer(f);
    const id='33000000-0000-4000-8000-000000000071';
    const password='synthetic-story-password';
    const bcrypt=nativeRequire('bcryptjs');
    f.sqlite.prepare('UPDATE auth_accounts SET password_hash=? WHERE id=?').run(await bcrypt.hash(password,4),f.user);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('new-author-session',?,?,'2099-01-01')").run(f.user,f.hash);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,release_at,cover_url) VALUES(?,?,'Antes','infinity','/api/content-media?bucket=story-covers&path=fixtures/cover.png')").run(id,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES('draft-chapter',?,1,'Rascunho','Texto',0)").run(id);
    const route=f.load(root+'/app/api/stories/[id]/route.ts');
    const params={params:Promise.resolve({id})};
    const form=()=> {
      const data=new FormData();
      data.set('title','Depois');
      data.set('tags','Aventura');
      data.set('genre','Romance');
      data.set('allows_download','true');
      return new Request('https://preview.invalid/api/story',{method:'PUT',body:data});
    };
    f.setToken(peer.hash);
    assert.equal((await route.GET(f.request('/story'),params)).status,404);
    assert.equal((await route.PUT(form(),params)).status,403);
    f.setToken(f.hash);
    const owner = await route.GET(f.request('/story'),params);
    const ownerBody = await owner.json();
    assert.equal(owner.status,200,JSON.stringify(ownerBody));
    assert.equal(ownerBody.chapters[0].title,'Rascunho');
    assert.equal(ownerBody.story.cover_orientation,'portrait');
    const edited=await route.PUT(form(),params);
    assert.equal(edited.status,200);
    assert.equal((await edited.json()).story.tags[0].name,'Aventura');
    const orientationOnly=new FormData();
    orientationOnly.set('cover_orientation','landscape');
    const changed=await route.PUT(new Request('https://preview.invalid/api/story',{method:'PUT',body:orientationOnly}),params);
    assert.equal(changed.status,200);
    const changedStory=(await changed.json()).story;
    assert.equal(changedStory.cover_orientation,'landscape');
    assert.equal(changedStory.genre,'Romance');
    assert.equal((await (await route.GET(f.request('/story'),params)).json()).story.genre,'Romance');
    assert.equal(changedStory.tags[0].name,'Aventura');
    assert.equal(changedStory.cover_url,ownerBody.story.cover_url);
    const summary=await (await route.GET(f.request('/story?summary=1'),params)).json();
    assert.equal(summary.story.title,'Depois');
    assert.equal(summary.story.cover_orientation,'landscape');
    const remove=value=>route.DELETE(f.request('/story','DELETE',{password:value}),params);
    assert.equal((await remove('wrong')).status,403);
    assert.equal((await remove(password)).status,200);
    assert.equal((await route.GET(f.request('/story'),params)).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 admin management scopes all resources and audits department, role, opportunity and membership changes', async () => {
  const f=fixture();
  try {
    const peer=addMigrationPeer(f);
    f.sqlite.exec("INSERT OR IGNORE INTO permissions(code,name,scope) VALUES('members.view','Membros','department')");
    const route=f.load(root+'/app/api/admin/manage/route.ts');
    const method=(verb,body)=>route[verb](f.request('/api/admin/manage',verb,body));
    const read=resource=>route.GET(f.request('/api/admin/manage?resource='+resource));
    const get=async resource=>(await (await read(resource)).json())[resource];
    assert.equal((await read('departments')).status,403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    const dept={resource:'department',name:'Equipe',slug:'equipe'};
    const created=await method('POST',dept);
    assert.equal(created.status,201);
    const {id:department}=await created.json();
    assert.equal((await method('POST',dept)).status,409);
    assert.equal((await method('PATCH',{...dept,id:department,status:'active',name:'Equipe nova'})).status,200);
    const role={resource:'role',department_id:department,name:'Cargo',permission_codes:['members.view']};
    const roleCreated=await method('POST',role);
    assert.equal(roleCreated.status,201);
    const {id:roleId}=await roleCreated.json();
    assert.equal((await method('PATCH',{...role,id:roleId,status:'active',name:'Cargo novo'})).status,200);
    assert.deepEqual((await get('roles'))[0].permission_codes,['members.view']);
    assert.equal((await read('opportunities')).status,403);
    f.sqlite.prepare('INSERT INTO recruitment_access(department_id,user_id) VALUES(?,?)').run(department,f.user);
    const job={resource:'opportunity',department_id:department,title:'Vaga',openings:1,status:'open',
      questions:[{id:'reason',prompt:'Motivo',required:true}],opens_at:'2000-01-01',closes_at:'2099-01-01'};
    assert.equal((await method('POST',{...job,openings:0})).status,400);
    const jobCreated=await method('POST',job);
    assert.equal(jobCreated.status,201);
    const {id:jobId}=await jobCreated.json();
    assert.equal((await method('PATCH',{...job,id:jobId,status:'closed'})).status,200);
    assert.equal((await get('opportunities'))[0].status,'closed');
    const member=await method('POST',{resource:'member',user_id:peer.user,role_id:roleId});
    assert.equal(member.status,201);
    const {id:memberId}=await member.json();
    assert.equal((await get('members'))[0].profile.username,'http_peer');
    f.setToken(peer.hash);
    assert.equal((await get('members')).length,1);
    assert.equal((await read('opportunities')).status,403);
    assert.equal((await read('audit')).status,403);
    assert.equal((await method('PATCH',{...dept,id:department,status:'archived'})).status,403);
    f.setToken(f.hash);
    assert.equal((await method('DELETE',{resource:'member',id:memberId,confirm:true})).status,200);
    assert.equal((await get('members'))[0].status,'removed');
    assert.equal((await method('POST',{resource:'user_status',user_id:peer.user,status:'suspended',confirm:true})).status,200);
    assert.equal((await (await read('audit')).json()).entries.length,9);
    assert.equal((await get('departments'))[0].name,'Equipe nova');
  } finally { f.sqlite.close(); }
});

test('D1 admin access and post detail respect session and account permissions', async () => {
  const f = fixture();
  try {
    const admin = f.load(root + '/app/api/admin/access/route.ts');
    const detail = f.load(root + '/app/api/nook-posts/detail/route.ts');
    const id = '11000000-0000-4000-8000-000000000041';
    f.sqlite.prepare('INSERT INTO nook_posts (id,user_id,body) VALUES (?,?,?)').run(id, f.profile, 'Post de teste');
    const request = f.request('/api/nook-posts/detail?id=' + id);
    assert.equal((await (await admin.GET(f.request('/api/admin/access'))).json()).allowed, false);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES (?)').run(f.user);
    assert.deepEqual(await (await admin.GET(f.request('/api/admin/access'))).json(), { allowed: true, moderation_allowed: true, workspace_allowed: true, plans_pilot_allowed: false });
    const nativeAccess = await (await admin.GET(f.request('/api/admin/access?native=1'))).json();
    assert.equal(nativeAccess.moderation_reports,true);
    assert.equal(nativeAccess.moderation_manage,true);
    assert.equal(nativeAccess.users_manage,true);
    const post = await detail.GET(request);
    assert.equal(post.status, 200);
    assert.equal((await post.json()).post.author.id, f.profile);
    f.sqlite.prepare("UPDATE auth_accounts SET account_status='suspended' WHERE id=?").run(f.user);
    assert.equal((await (await admin.GET(f.request('/api/admin/access'))).json()).allowed, false);
    assert.equal((await detail.GET(request)).status, 401);
  } finally {
    f.sqlite.close();
  }
});

test('D1 legacy stories media is served only when its referencing story is visible', async () => {
  const f = fixture();
  try {
    const media = f.load(root + '/app/api/content-media/route.ts');
    const storagePath = 'fixture/cover.png';
    const url = 'https://fwwgoyburkdybbqmvljk.supabase.co/storage/v1/object/public/stories/' + storagePath;
    const request = f.request('/api/content-media?' + new URLSearchParams({ bucket: 'stories', path: storagePath }));
    f.objects.set('stories/' + storagePath, Buffer.from('fixture'));
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,cover_url,release_at) VALUES('legacy',?,'Legacy',?,'infinity')")
      .run(f.profile, url);
    f.setToken(null);
    assert.equal((await media.GET(request)).status, 404);
    f.setToken(f.hash);
    assert.equal(await (await media.GET(request)).text(), 'fixture');
    f.sqlite.prepare("UPDATE stories SET moderation_hidden_at='2026-11-19T00:00:00Z' WHERE id='legacy'").run();
    assert.equal((await media.GET(request)).status, 404);
  } finally {
    f.sqlite.close();
  }
});

test('D1 own-post listing stays in D1 and excludes other authors and reposts',async()=>{
 const f=fixture();try{
  f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run('own-post',f.profile,'Own post');
  f.sqlite.exec("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES('other-user','other_reader','synthetic','other-recovery'); INSERT INTO profiles(id,user_id,username) VALUES('other-profile','other-user','other_reader'); INSERT INTO nook_posts(id,user_id,body) VALUES('other-post','other-profile','Other post'); INSERT INTO nook_reposts(id,user_id,post_id) VALUES('other-repost','other-profile','own-post');");
  const route=f.load(root+'/app/api/nook-posts/route.ts');
  const response=await route.GET();assert.equal(response.status,200);
  assert.deepEqual((await response.json()).posts.map(p=>p.id),['own-post']);
  f.setToken(null);assert.equal((await route.GET()).status,401);
 }finally{f.sqlite.close();}
});

test('Author invitation HTTP signup records the author and dashboard rejects anonymous or cross-site access',async()=>{
  const f=fixture();try{
    const invites=f.load(root+'/app/api/author-invites/route.ts');
    const signup=f.load(root+'/app/api/auth/signup/route.ts');
    assert.equal((await invites.POST(f.request('/api/author-invites','POST',{},'https://foreign.invalid'))).status,403);
    assert.equal((await invites.POST(f.request('/api/author-invites','POST',{}))).status,200);
    const result=await signup.POST(f.request('/api/auth/signup','POST',{username:'invited_http_reader',password:'synthetic-passphrase',invitedBy:'http_reader'}));
    assert.equal(result.status,201);
    const dashboard=await(await invites.GET(f.request('/api/author-invites'))).json();
    assert.equal(dashboard.participating,true);assert.equal(dashboard.registrations,1);
    assert.equal(dashboard.readers[0].username,'invited_http_reader');
    const notification=f.sqlite.prepare("SELECT user_id,href FROM user_notifications WHERE notification_type='author_invite_signup'").get();
    assert.equal(notification.user_id,f.user);assert.equal(notification.href,'/convites');
    f.setToken(null);
    assert.equal((await invites.GET(f.request('/api/author-invites'))).status,401);
    assert.equal((await invites.POST(f.request('/api/author-invites','POST',{}))).status,401);
  }finally{f.sqlite.close();}
});

test('Nookview validates reviews, isolates private diaries, and enforces ownership, release, blocks and following',async()=>{
 const f=fixture();try{
  const route=f.load(root+'/app/api/nookview/route.ts');
  const book='22000000-0000-4000-8000-000000000001',chapter='22000000-0000-4000-8000-000000000002';
  const peer='22000000-0000-4000-8000-000000000003',peerUser='22000000-0000-4000-8000-000000000004',peerHash='b'.repeat(64);
  f.sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)').run(peerUser,'community_peer','p','peer-recovery');
  f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(peer,peerUser,'community_peer');
  f.sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').run('peer-session',peerUser,peerHash,'2099-01-01T00:00:00Z');
  f.sqlite.prepare('INSERT INTO stories(id,author_id,title,story_kind) VALUES(?,?,?,?)').run(book,f.profile,'Nookview story','original');
  f.sqlite.prepare('INSERT INTO chapters(id,story_id,title,body,chapter_number,published) VALUES(?,?,?,?,1,1)').run(chapter,book,'One','Body');
  const body={story:book,body:'A review with <script>literal text</script>',stars:4.5,status:'read',favorite:true,spoiler:true,readOn:'2026-01-01',public:false};
  assert.equal((await route.POST(f.request('/api/nookview','POST',body,'https://foreign.invalid'))).status,403);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{...body,stars:6}))).status,400);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{...body,readOn:'2026-02-30'}))).status,400);
  assert.equal((await route.POST(f.request('/api/nookview','POST',body))).status,200);
  let data=await(await route.GET(f.request('/api/nookview?scope=mine'))).json();
  assert.equal(data.entries.length,1);assert.equal(data.stats.finished,1);assert.equal(data.stats.favorites,1);assert.equal(data.entries[0].stars,4.5);
  const id=data.entries[0].id;
  f.setToken(peerHash);
  assert.equal((await(await route.GET(f.request('/api/nookview'))).json()).entries.length,0);
  assert.equal((await route.DELETE(f.request('/api/nookview','DELETE',{id}))).status,404);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{action:'like',id,like:true}))).status,404);
  f.setToken(f.hash);assert.equal((await route.POST(f.request('/api/nookview','POST',{...body,public:true}))).status,200);
  f.setToken(peerHash);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{action:'like',id,like:true}))).status,200);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{action:'like',id,like:true}))).status,200);
  assert.equal((await(await route.GET(f.request('/api/nookview'))).json()).entries[0].likes,1);
  assert.equal((await(await route.GET(f.request('/api/nookview?scope=following'))).json()).entries.length,0);
  f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(peer,f.profile);
  assert.equal((await(await route.GET(f.request('/api/nookview?scope=following'))).json()).entries.length,1);
  f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer,f.profile);
  assert.equal((await(await route.GET(f.request('/api/nookview'))).json()).entries.length,0);
  assert.equal((await route.POST(f.request('/api/nookview','POST',{...body,public:true}))).status,404);
  f.sqlite.exec('DELETE FROM chat_blocks; DELETE FROM follows;');
  f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(f.profile);
  assert.equal((await(await route.GET(f.request('/api/nookview'))).json()).entries.length,0);
  f.sqlite.prepare('UPDATE profiles SET is_private=0 WHERE id=?').run(f.profile);
  f.sqlite.prepare('UPDATE chapters SET published=0 WHERE id=?').run(chapter);
  assert.equal((await(await route.GET(f.request('/api/nookview'))).json()).entries.length,0);
  f.setToken(null);assert.equal((await route.POST(f.request('/api/nookview','POST',body))).status,401);
  assert.equal((await route.GET(f.request('/api/nookview?scope=mine'))).status,401);
  f.setToken(f.hash);assert.equal((await route.DELETE(f.request('/api/nookview','DELETE',{id}))).status,200);
  assert.equal(f.sqlite.prepare('SELECT count(*) n FROM nookview_likes').get().n,0);
  assert.deepEqual(f.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.sqlite.close();}
});

test('Services enforces free-only requests, private inboxes, valid portfolios and participant state transitions with notifications',async()=>{
 const f=fixture();try{
  const route=f.load(root+'/app/api/services/route.ts');
  const peer='33000000-0000-4000-8000-000000000001',peerUser='33000000-0000-4000-8000-000000000002',peerHash='c'.repeat(64);
  f.sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)').run(peerUser,'service_peer','p','service-peer');
  f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(peer,peerUser,'service_peer');
  f.sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').run('services-session',peerUser,peerHash,'2099-01-01T00:00:00Z');
  const body={action:'profile',headline:'Covers and beta',bio:'Creative studio',categories:['cover','beta'],availability:'free',contact:'',portfolio:[{title:'Example cover',url:'https://example.com/work',image:'https://example.com/cover.png'}]};
  assert.equal((await route.POST(f.request('/api/services','POST',body,'https://foreign.invalid'))).status,403);
  assert.equal((await route.POST(f.request('/api/services','POST',{...body,contact:'javascript:alert(1)'}))).status,400);
  assert.equal((await route.POST(f.request('/api/services','POST',{...body,availability:'external'}))).status,400);
  assert.equal((await route.POST(f.request('/api/services','POST',body))).status,200);
  const ask={action:'request',provider:f.profile,category:'cover',title:'A cover request',brief:'Please create a cover for my story.'};
  assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,409); // No self-request.
  f.setToken(peerHash);assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,200);
  assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,409); // Pending duplicate.
  let data=await(await route.GET(f.request('/api/services'))).json();assert.equal(data.requests.length,1);assert.equal(data.requests[0].incoming,0);
  const id=data.requests[0].id;
  assert.equal((await route.POST(f.request('/api/services','POST',{action:'status',id,status:'accepted'}))).status,409);
  f.setToken(null);data=await(await route.GET(f.request('/api/services'))).json();assert.equal(data.requests.length,0);assert.equal(data.mine,null);assert.equal(data.providers.length,1);
  f.setToken(f.hash);data=await(await route.GET(f.request('/api/services'))).json();assert.equal(data.requests[0].incoming,1);
  assert.equal(f.sqlite.prepare("SELECT count(*) n FROM user_notifications WHERE notification_type='service_request'").get().n,1);
  assert.equal((await route.POST(f.request('/api/services','POST',{action:'status',id,status:'completed'}))).status,409);
  assert.equal((await route.POST(f.request('/api/services','POST',{action:'status',id,status:'accepted'}))).status,200);
  assert.equal((await route.POST(f.request('/api/services','POST',{action:'status',id,status:'completed'}))).status,200);
  assert.equal(f.sqlite.prepare("SELECT count(*) n FROM user_notifications WHERE notification_type='service_request'").get().n,3);
  assert.equal((await route.POST(f.request('/api/services','POST',{...body,availability:'external',contact:'https://example.com/contact'}))).status,200);
  f.setToken(peerHash);assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,409);
  f.setToken(f.hash);assert.equal((await route.POST(f.request('/api/services','POST',body))).status,200);
  f.setToken(peerHash);assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,200);
  f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer);
  f.setToken(f.hash);const privateInbox=await(await route.GET(f.request('/api/services'))).json();assert.equal(privateInbox.requests.length,2);
  f.setToken(peerHash);
  data=await(await route.GET(f.request('/api/services'))).json();const pending=data.requests.find(r=>r.status==='pending');
  assert.equal((await route.POST(f.request('/api/services','POST',{action:'status',id:pending.id,status:'cancelled'}))).status,200);
  f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer,f.profile);
  data=await(await route.GET(f.request('/api/services'))).json();assert.equal(data.providers.length,0);assert.equal(data.requests.length,0);
  assert.equal((await route.POST(f.request('/api/services','POST',ask))).status,409);
  assert.deepEqual(f.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.sqlite.close();}
});

test('Service portfolios upload gallery photos without links and retain profile privacy on image reads',async()=>{
 const f=fixture();try{
  const route=f.load(root+'/app/api/services/route.ts');
  const media=f.load(root+'/app/api/services/media/[profile]/[file]/route.ts');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXnUAAAAASUVORK5CYII=','base64');
  const data={action:'profile',headline:'Gallery portfolio',bio:'My own work',categories:['cover'],availability:'free',contact:'',portfolio:[{title:'My cover',url:'',image:''}]};
  const form=new FormData();form.set('data',JSON.stringify(data));form.set('image_0',new File([png],'my-cover.png',{type:'image/png'}));
  const request=new Request('https://preview.invalid/api/services',{method:'POST',headers:{origin:'https://preview.invalid'},body:form});
  const response=await route.POST(request);assert.equal(response.status,200);
  const saved=await response.json();const url=saved.portfolio[0].image;
  assert.equal(saved.portfolio[0].url,'');assert.match(url,new RegExp('^/api/services/media/'+f.profile+'/[a-f0-9-]+\\.png$'));
  const context={params:Promise.resolve({profile:f.profile,file:url.split('/').pop()})};
  const loaded=await media.GET(f.request(url),context);assert.equal(loaded.status,200);assert.equal(loaded.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await loaded.arrayBuffer()),png);assert.match(loaded.headers.get('cache-control'),/private/);
  const visibility = hidden => route.POST(f.request('/api/services','POST',{action:'portfolio_visibility',hidden}));
  assert.equal((await visibility(true)).status,200);
  assert.equal((await media.GET(f.request(url),context)).status,200);
  f.setToken(null);
  assert.equal((await media.GET(f.request(url),context)).status,404);
  assert.deepEqual((await (await route.GET(f.request('/api/services'))).json()).providers[0].portfolio,[]);
  assert.equal((await visibility(false)).status,401);
  f.setToken(f.hash);
  assert.equal((await visibility(false)).status,200);
  f.setToken(null);assert.equal((await media.GET(f.request(url),context)).status,200);
  f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(f.profile);
  assert.equal((await media.GET(f.request(url),context)).status,404);
  f.setToken(f.hash);assert.equal((await media.GET(f.request(url),context)).status,200);
  assert.equal((await route.POST(f.request('/api/services','POST',{...data,portfolio:saved.portfolio}))).status,200);
  const mine=await(await route.GET(f.request('/api/services'))).json();assert.equal(mine.mine.portfolio[0].image,url);
  assert.equal((await route.POST(f.request('/api/services','POST',{...data,portfolio:[]}))).status,200);
  assert.equal((await media.GET(f.request(url),context)).status,404); // Removed works cannot be downloaded by an old URL.
  assert.equal((await media.GET(f.request(url),{params:Promise.resolve({profile:f.profile,file:'../../secret.svg'})})).status,404);
 }finally{f.sqlite.close();}
});

test('Gallery upload rejects anonymous, cross-origin, invalid and oversized files and rolls storage back on failed saves',async()=>{
 const f=fixture();try{
  const route=f.load(root+'/app/api/services/route.ts');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXnUAAAAASUVORK5CYII=','base64');
  const data={action:'profile',headline:'Gallery portfolio',bio:'My work',categories:['cover'],availability:'free',contact:'',portfolio:[{title:'My cover',url:'',image:''}]};
  function upload(file,origin='https://preview.invalid',extraHeaders={}){const form=new FormData();form.set('data',JSON.stringify(data));form.set('image_0',file);return new Request('https://preview.invalid/api/services',{method:'POST',headers:{origin,...extraHeaders},body:form});}
  const file=()=>new File([png],'cover.png',{type:'image/png'});
  assert.equal((await route.POST(upload(file(),'https://foreign.invalid'))).status,403);
  f.setToken(null);assert.equal((await route.POST(upload(file()))).status,401);f.setToken(f.hash);
  assert.equal((await route.POST(upload(new File(['<svg/>'],'cover.svg',{type:'image/svg+xml'})))).status,400);
  assert.equal((await route.POST(upload(new File(['pretend PNG'],'cover.png',{type:'image/png'})))).status,415);
  assert.equal((await route.POST(upload(new File([new Uint8Array(3*1024*1024+1)],'large.png',{type:'image/png'})))).status,413);
  assert.equal((await route.POST(upload(file(),'https://preview.invalid',{'content-length':String(13*1024*1024)}))).status,413);
  assert.equal((await route.POST(f.request('/api/services','POST',data))).status,400); // Neither a file nor a link.
  const foreign='/api/services/media/99999999-9999-4999-8999-999999999999/99999999-9999-4999-8999-999999999999.png';
  assert.equal((await route.POST(f.request('/api/services','POST',{...data,portfolio:[{title:'Foreign photo',url:'',image:foreign}]}))).status,400);
  assert.equal(f.objects.size,0);
  assert.equal((await route.POST(upload(file()))).status,200);const count=f.objects.size;
  f.sqlite.exec("CREATE TRIGGER reject_portfolio BEFORE UPDATE ON service_profiles BEGIN SELECT RAISE(ABORT,'simulated save failure'); END;");
  assert.equal((await route.POST(upload(file()))).status,503);assert.equal(f.objects.size,count);
  const {serviceBody}=f.load(root+'/lib/community/portfolio-upload.ts');
  let sent=false;const stream=new ReadableStream({pull(controller){if(sent){controller.close();return;}sent=true;controller.enqueue(new Uint8Array(13*1024*1024));}});
  await assert.rejects(()=>serviceBody(new Request('https://preview.invalid/api/services',{method:'POST',duplex:'half',headers:{'content-type':'multipart/form-data; boundary=test'},body:stream})),/12 MB/);
 }finally{f.sqlite.close();}
});

test('Reprimand HTTP flow validates permissions, stores private evidence, expires strikes, and accepts appeals without granting sessions', async () => {
  const f = fixture();
  try {
    const { createHash, randomUUID } = nativeRequire('node:crypto');
    const bcrypt = nativeRequire('bcryptjs');
    const password = 'synthetic-reprimand-password';
    const [owner, secretary, moderator, stranger] = ['owner','secretary','moderator','stranger'].map(username => ({
      username, id: randomUUID(), raw: createHash('sha256').update('cookie:'+username).digest('hex'),
    })).map(user => ({ ...user, hash: createHash('sha256').update(user.raw).digest('hex') }));
    f.sqlite.prepare('UPDATE auth_accounts SET password_hash=? WHERE id=?').run(await bcrypt.hash(password,4),f.user);
    f.sqlite.prepare('INSERT INTO auth_sessions (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)')
      .run(randomUUID(),f.user,f.hash,'2099-01-01');
    for (const user of [owner, secretary, moderator, stranger]) {
      f.sqlite.prepare('INSERT INTO auth_accounts (id,username,password_hash,recovery_key_hash) VALUES (?,?,?,?)')
        .run(user.id,user.username,await bcrypt.hash(password,4),randomUUID());
      f.sqlite.prepare('INSERT INTO auth_sessions (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)')
        .run(randomUUID(),user.id,user.hash,'2099-01-01');
    }
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES (?)').run(owner.id);
    f.sqlite.exec(`
      INSERT INTO departments(id,name,slug) VALUES('moderation','Moderação','moderacao');
      INSERT INTO team_roles(id,department_id,name) VALUES
        ('secretary','moderation','Secretário da Comunidade'),('moderator','moderation','Moderador');
    `);
    f.sqlite.exec(readFileSync(root+'/d1/permissions/moderation-reprimands.sql','utf8'));
    for (const user of [secretary, moderator]) {
      f.sqlite.prepare('INSERT INTO team_memberships(id,user_id,department_id,role_id) VALUES (?,?,?,?)')
        .run(randomUUID(),user.id,'moderation',user.username);
    }

    const staff = f.load(root+'/app/api/moderation/reprimands/route.ts');
    const mine = f.load(root+'/app/api/moderation/reprimands/mine/route.ts');
    const evidence = f.load(root+'/app/api/moderation/reprimands/evidence/[id]/[file]/route.ts');
    const login = f.load(root+'/app/api/auth/login/route.ts');
    const access = f.load(root+'/app/api/admin/access/route.ts');
    const { reprimandGate } = await import('../cloudflare/reprimand-gate.mjs');
    const url = '/api/moderation/reprimands';
    const send = (id, fields = {}, image = false) => {
      const form = new FormData();
      for (const [key,value] of Object.entries({
        id, username:'@http_reader', rule:'respect', reason:'Justificativa sintética para moderação.',
        mode:'apply', level:'1', links:'/feed', ...fields,
      })) form.set(key,value);
      if (image) form.set('evidence',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nb8AAAAASUVORK5CYII=','base64')],{type:'image/png'}),'test.png');
      return staff.POST(new Request('https://preview.invalid'+url,{method:'POST',headers:{origin:'https://preview.invalid'},body:form}));
    };
    const decide = (id, action, fields = {}, origin) =>
      staff.PATCH(f.request(url,'PATCH',{id,action,...fields},origin));
    const signIn = body => login.POST(f.request('/api/auth/login','POST',{
      username:'http_reader', password, ...body,
    }));
    const appeal = (id, reason='Este recurso é um teste sintético.') =>
      mine.POST(f.request(url+'/mine','POST',{id,reason}));
    const history = async () => (await (await mine.GET()).json()).cases;
    const creds = (target) => f.sqlite.prepare('SELECT count(*) AS n FROM auth_sessions WHERE user_id=?').get(target).n;
    const count = () => f.sqlite.prepare('SELECT count(*) AS n FROM moderation_reprimands').get().n;

    f.setToken(null);
    assert.equal((await staff.GET(f.request(url))).status,401);
    f.setToken(stranger.hash);
    assert.equal((await send(randomUUID())).status,403);
    f.setToken(secretary.hash);
    assert.deepEqual(await (await access.GET(f.request('/api/admin/access'))).json(),{allowed:false,moderation_allowed:true,workspace_allowed:false,plans_pilot_allowed:false});
    assert.equal((await send(randomUUID(),{level:'4',days:'3'},true)).status,403);
    assert.equal((await send(randomUUID(),{level:'5'})).status,403);
    assert.equal(count(),0);
    assert.equal(f.objects.size,0);

    const guidance = randomUUID(), warning = randomUUID(), strike = randomUUID(), forwarded = randomUUID(), pending = randomUUID();
    assert.equal((await send(guidance)).status,201);
    assert.equal((await send(warning,{level:'2'},true)).status,201);
    assert.equal((await send(strike,{level:'3'})).status,201);
    assert.equal((await send(pending,{mode:'open'})).status,201);
    assert.equal((await decide(pending,'apply',{level:4,days:7})).status,403);
    assert.equal((await decide(pending,'apply',{level:1},'https://elsewhere.invalid')).status,403);
    assert.equal((await send(forwarded,{mode:'forward'})).status,201);
    assert.equal((await decide(forwarded,'apply',{level:1})).status,403);
    assert.equal(creds(f.user),1);
    assert.equal(f.sqlite.prepare(`SELECT round((julianday(expires_at)-julianday(applied_at))*24) AS hours
      FROM moderation_reprimands WHERE id=?`).get(strike).hours,24);
    const found = await (await staff.GET(f.request(url+'?username=%40http_reader'))).json();
    const file = found.cases.find(item=>item.id===warning).evidence_files[0];
    const evidenceRequest = () => evidence.GET(f.request(url),{params:Promise.resolve({id:warning,file})});
    assert.equal(found.target.id,f.user);
    assert.equal(found.state.pending,1);
    assert.equal(found.state.forwarded,1);
    assert.equal((await evidenceRequest()).status,200);
    assert.equal((await send(warning,{level:'2'},true)).status,409);
    assert.equal(f.objects.size,1);
    assert.equal(found.state.active,1);
    assert.equal((await decide(warning,'revoke',{reason:'Apenas a administração revoga.'})).status,403);

    const raw = '0123456789abcdef'.repeat(4);
    const readerHash = createHash('sha256').update(raw).digest('hex');
    f.sqlite.prepare('UPDATE auth_sessions SET token_hash=? WHERE user_id=?').run(readerHash,f.user);
    f.setToken(readerHash);
    assert.equal((await evidenceRequest()).status,404);
    const post = () => f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES (?,?,?)')
      .run(randomUUID(),f.profile,'Synthetic');
    assert.throws(post,/Interaction restricted/);
    const gated = method => reprimandGate(new Request('https://preview.invalid/api/nook-posts',{
      method, headers:{cookie:'toriland_session='+raw},
    }),f.db);
    assert.equal((await gated('POST')).status,403);
    assert.equal(await gated('GET'),null);
    assert.equal((await appeal(guidance)).status,409);
    assert.equal((await appeal(warning)).status,201);
    assert.equal((await appeal(warning)).status,409);
    const personal = await history();
    assert.equal(personal.length,3);
    assert.ok(personal.every(item=>!('evidence_files' in item) && !('created_by' in item)));
    f.sqlite.prepare("UPDATE moderation_reprimands SET expires_at='2001-01-01' WHERE id=?").run(strike);
    assert.equal(await gated('POST'),null);
    assert.doesNotThrow(post);

    f.setToken(moderator.hash);
    assert.equal((await decide(forwarded,'apply',{level:4,days:4})).status,400);
    assert.equal((await decide(forwarded,'apply',{level:4,days:7})).status,200);
    assert.equal(creds(f.user),0);
    assert.equal(f.sqlite.prepare(`SELECT round(julianday(expires_at)-julianday(applied_at)) AS days
      FROM moderation_reprimands WHERE id=?`).get(forwarded).days,7);
    assert.equal((await decide(warning,'uphold',{reason:'A decisão pertence à administração.'})).status,403);
    assert.equal((await (await signIn({password:'wrong'})).json()).reprimands,undefined);
    const suspended = await signIn({});
    assert.equal(suspended.status,403);
    assert.equal(suspended.headers.get('set-cookie'),null);
    assert.deepEqual((await suspended.json()).reprimands.map(item=>item.id),[forwarded]);
    assert.equal((await signIn({ appeal:{id:forwarded,reason:'Contestação sintética da suspensão.'} })).status,201);
    assert.equal(creds(f.user),0);
    const banned = randomUUID();
    assert.equal((await send(banned,{level:'5'})).status,201);
    const locked = await signIn({});
    assert.equal(locked.status,403);
    assert.equal((await locked.json()).reprimands[0].id,banned);

    f.setToken(owner.hash);
    assert.equal((await decide(warning,'uphold',{reason:'A advertência foi mantida pela administração.'})).status,200);
    assert.equal((await decide(banned,'revoke',{reason:'A administração revogou o banimento.'})).status,200);
    assert.equal((await signIn({})).status,403,'suspension remains independent of the revoked ban');
    f.sqlite.prepare("UPDATE moderation_reprimands SET expires_at='2001-01-01' WHERE id=?").run(forwarded);
    assert.equal((await signIn({})).status,200,'temporary suspension expires without a cron');
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM user_notifications WHERE notification_type='moderation_reprimand'").get().n,7);
    assert.throws(()=>f.sqlite.exec("DELETE FROM admin_audit_log WHERE subject_type='moderation_reprimand'"),/permanent/i);
    assert.deepEqual(f.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally { f.sqlite.close(); }
});

test('D1 mural enforces visitor privacy, allows pinning, and blocks post deletion', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const wall = f.load(root + '/app/api/profile/mural/route.ts');
    const publicProfile = f.load(root + '/app/api/public-profile/[username]/route.ts');
    const read = async username => (await publicProfile.GET(f.request('/api/public-profile/' + username), {
      params: Promise.resolve({ username }),
    })).json();
    const publish = (origin, body = '  Olá, vizinha!  ') => wall.POST(f.request('/api/profile/mural', 'POST', {
      profile_id: peer.profile, body,
    }, origin));
    const pin = (id, pinned) => wall.PATCH(f.request('/api/profile/mural', 'PATCH', { id, pinned }));
    const remove = id => wall.DELETE(f.request('/api/profile/mural', 'DELETE', { id }));

    f.setToken(null);
    assert.equal((await read('http_peer')).can_write_wall, false);
    assert.equal((await publish()).status, 401);
    f.setToken(f.hash);
    assert.equal((await publish('https://foreign.invalid')).status, 403);
    assert.equal((await publish(undefined, '   ')).status, 400);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer.profile);
    assert.equal((await publish()).status, 403);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(f.profile, peer.profile);
    assert.equal((await read('http_peer')).can_write_wall, true);

    const created = await publish();
    assert.equal(created.status, 201, await created.clone().text());
    const { message } = await created.json();
    assert.equal(message.body, 'Olá, vizinha!');
    assert.equal(message.author.username, 'http_reader');
    assert.equal(Object.hasOwn(message, 'can_remove'), false);
    assert.equal((await read('http_reader')).wall_messages.length, 0);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM nook_posts').get().n, 0);
    assert.equal((await pin(message.id, true)).status, 404);

    f.setToken(peer.hash);
    assert.equal((await pin(message.id, true)).status, 200);
    assert.equal((await read('http_peer')).wall_messages[0].pinned, true);
    assert.equal((await pin(message.id, false)).status, 200);

    f.setToken(f.hash);
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer.profile, f.profile);
    assert.equal((await publish()).status, 403);
    f.setToken(peer.hash);
    assert.deepEqual((await read('http_peer')).wall_messages, []);
    f.sqlite.prepare('DELETE FROM chat_blocks WHERE blocker_id=? AND blocked_id=?').run(peer.profile, f.profile);
    assert.equal((await remove(message.id)).status, 405, 'wall owner cannot delete posts');
    f.setToken(f.hash);
    assert.equal((await remove(message.id)).status, 405, 'post author cannot delete wall posts');
    f.setToken(peer.hash);
    assert.deepEqual((await read('http_peer')).wall_messages.map(post => post.id), [message.id]);
  } finally { f.sqlite.close(); }
});

test('D1 post author can pin and unpin a post with only attachments', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const id = '33000000-0000-4000-8000-000000000090';
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body,publication_origin) VALUES(?,?,'','mural')").run(id, f.profile);
    f.sqlite.prepare("INSERT INTO nook_post_media(id,post_id,media_url,media_type) VALUES('image',?,'example','image')").run(id);
    const post = f.load(root + '/app/api/nook-posts/[id]/route.ts');
    const pin = pinned => post.PATCH(f.request('/api/nook-posts/' + id, 'PATCH', { pinned }), {
      params: Promise.resolve({ id }),
    });
    f.setToken(peer.hash);
    assert.equal((await pin(true)).ok, false);
    f.setToken(f.hash);
    assert.equal((await (await pin(true)).json()).post.pinned, true);
    assert.equal((await (await pin(false)).json()).post.pinned, false);
  } finally { f.sqlite.close(); }
});

test('D1 mural threads link replies, reject another thread’s parent, and respect blocks', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const wall = f.load(root + '/app/api/profile/mural/route.ts');
    const replies = f.load(root + '/app/api/profile/mural/replies/route.ts');
    const path = '/api/profile/mural/replies';
    const makeMessage = async () => {
      const response = await wall.POST(f.request('/api/profile/mural', 'POST', { profile_id: peer.profile, body: 'Oi!' }));
      assert.equal(response.status, 201);
      return (await response.json()).message.id;
    };
    const first = await makeMessage();
    const second = await makeMessage();
    const read = message => replies.GET(f.request(path + '?message_id=' + message));
    const write = (message, parent = null) => replies.POST(f.request(path, 'POST', {
      message_id: message, parent_id: parent, content: 'Uma resposta',
    }));
    f.setToken(null);
    assert.equal((await write(first)).status, 401);
    f.setToken(peer.hash);
    const created = await write(first);
    assert.equal(created.status, 201, await created.clone().text());
    const { id } = await created.json();
    assert.equal((await write(second, id)).status, 404);
    f.setToken(f.hash);
    assert.equal((await write(first, id)).status, 201);
    const { comments } = await (await read(first)).json();
    assert.equal(comments.find(comment => comment.author.username === 'http_reader').parent_id, id);
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer.profile, f.profile);
    assert.equal((await read(first)).status, 404);
    assert.equal((await wall.DELETE(f.request('/api/profile/mural', 'DELETE', { id: first }))).status, 405);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS count FROM profile_wall_replies WHERE message_id=?').get(first).count, 2);
  } finally { f.sqlite.close(); }
});

test('D1 username change updates login and keeps old links until someone claims the name', async () => {
  const f = fixture();
  try {
    addMigrationPeer(f);
    const password = 'synthetic-password';
    const bcrypt = nativeRequire('bcryptjs');
    f.sqlite.prepare('UPDATE auth_accounts SET password_hash=? WHERE id=?').run(await bcrypt.hash(password, 4), f.user);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('new-session',?,?,'2099-01-01')").run(f.user,f.hash);
    const route = f.load(root + '/app/api/auth/account/username/route.ts');
    const patch = (username, pass = password) => route.PATCH(f.request('/api/auth/account/username','PATCH',{username,password:pass}));
    assert.equal((await patch('too-short!')).status, 400);
    assert.equal((await patch('name_test','wrong')).status, 403);
    assert.equal((await patch('http_peer')).status, 409);
    assert.equal((await patch('@Name_Test')).status, 200);
    const { d1PublicProfile } = f.load(root + '/lib/database/d1-public-profile.ts');
    assert.equal((await d1PublicProfile(f.db,f.hash,'http_reader')).user.username,'name_test');
    assert.equal((await d1PublicProfile(f.db,null,'name_test')).user.id,f.profile);
    const { d1Auth } = f.load(root + '/lib/database/d1-auth.ts');
    assert.equal(await d1Auth(f.db).accountForLogin('http_reader'),null);
    assert.equal((await d1Auth(f.db).accountForLogin('name_test')).id,f.user);
    assert.equal(await d1Auth(f.db).register('other','http_reader','password','recovery',null),true);
    assert.equal((await d1PublicProfile(f.db,null,'http_reader')).user.id,'other');
    assert.equal((await patch('http_reader')).status,409);
    assert.equal((await patch('another_name')).status,200);
    assert.equal((await d1PublicProfile(f.db,null,'name_test')).user.username,'another_name');
  } finally { f.sqlite.close(); }
});

test('D1 account deletion confirms identity and revokes every session permanently', async () => {
  const f = fixture();
  try {
    const bcrypt = nativeRequire('bcryptjs');
    const password = 'synthetic-password';
    const passwordHash = await bcrypt.hash(password, 4);
    f.sqlite.prepare('UPDATE auth_accounts SET password_hash=? WHERE id=?').run(passwordHash,f.user);
    const sessions = f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,'2099-01-01')");
    sessions.run('new-session',f.user,f.hash);
    sessions.run('other-device',f.user,'f'.repeat(64));
    f.sqlite.prepare("UPDATE profiles SET bio='Bio',pronouns='ela/dela' WHERE id=?").run(f.profile);

    const route = f.load(root + '/app/api/auth/account/route.ts');
    const remove = (body, origin) => route.DELETE(f.request('/api/auth/account','DELETE',body,origin));
    const approved = { password, confirmation: 'EXCLUIR' };
    assert.equal((await remove(approved,'https://foreign.invalid')).status,403);
    assert.equal((await remove({ password })).status,400);
    assert.equal((await remove({ ...approved, password:'wrong' })).status,403);
    const result = await remove(approved);
    assert.equal(result.status,200,await result.clone().text());
    assert.equal(result.headers.get('set-cookie'),'toriland_session=');
    const account = f.sqlite.prepare('SELECT * FROM auth_accounts WHERE id=?').get(f.user);
    assert.ok(account.deleted_at);
    assert.notEqual(account.password_hash,passwordHash);
    assert.notEqual(account.recovery_key_hash,'synthetic');
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM auth_sessions WHERE user_id=?').get(f.user).n,0);
    const profile = f.sqlite.prepare('SELECT bio,pronouns FROM profiles WHERE id=?').get(f.profile);
    assert.equal(profile.bio,null);
    assert.equal(profile.pronouns,null);
    const { d1PublicProfile } = f.load(root + '/lib/database/d1-public-profile.ts');
    assert.equal(await d1PublicProfile(f.db,null,'http_reader'),null);
    assert.throws(() => f.sqlite.prepare("UPDATE auth_accounts SET account_status='active' WHERE id=?").run(f.user));
    assert.equal((await remove(approved)).status,401);
  } finally { f.sqlite.close(); }
});

test('D1 chat capacity is 30 including the owner and pending invitations', async () => {
  const f = fixture();
  try {
    const groups = f.load(root + '/app/api/chat/groups/route.ts');
    const invites = f.load(root + '/app/api/chat/groups/invitations/route.ts');
    const names = Array.from({length:31},(_,index)=>'participant_' + index);
    const account = f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,'pw',?)");
    const profile = f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)');
    for (const name of names) {
      account.run(name,name,name);
      profile.run(name,name,name);
    }
    const create = usernames => groups.POST(f.request('/api/chat/groups','POST',{name:'Grupo',usernames}));
    assert.equal((await create(names.slice(0,30))).status,400);
    const created = await create(names.slice(0,28));
    assert.equal(created.status,201);
    const { thread_id } = await created.json();
    const invite = username => invites.PATCH(f.request('/api/chat/groups/invitations','PATCH',{thread_id,usernames:[username]}));
    assert.equal((await invite(names[28])).status,200);
    assert.equal((await invite(names[29])).status,409);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM chat_group_members WHERE thread_id=?').get(thread_id).n,30);
    assert.throws(() => f.sqlite.prepare("INSERT INTO chat_group_members(thread_id,profile_id,status) VALUES(?,?,'pending')").run(thread_id,names[29]), /Group limit is 30/);
  } finally { f.sqlite.close(); }
});

test('D1 story stats use recorded visits, distinct readers and owner visibility', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const story = '11000000-0000-4000-8000-000000000079';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'Metrics')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES('metrics-chapter',?,1,'Chapter','Text',1)").run(story);
    const daily = f.sqlite.prepare('INSERT INTO story_daily_engagement(story_id,reader_id,activity_day,viewed,read) VALUES(?,?,?,1,1)');
    daily.run(story,peer.profile,'2026-11-28');
    daily.run(story,peer.profile,'2026-11-29');
    daily.run(story,f.profile,'2026-11-29');
    const listing = f.load(root + '/app/api/my-stories/route.ts');
    const {stories} = await (await listing.GET()).json();
    assert.equal(stories[0].views_count,2);
    assert.equal(stories[0].readers_count,1);
    const details = f.load(root + '/lib/database/d1-story-details.ts');
    const visible = await details.d1StoryDetails(f.db,null,story,false);
    assert.equal(visible.story.views_count,2);
    assert.equal(visible.story.readers_count,1);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(f.profile);
    assert.equal(await details.d1StoryDetails(f.db,null,story,false),null);
  } finally { f.sqlite.close(); }
});

test('D1 separates team seals from public verification in feed, comments and profiles', async () => {
  const owner = 'be272a49-1f7b-49ca-998f-d265029f4b34';
  const nookulture = 'fef49e1b-a494-4bb7-af84-68ffa23bcc36';
  const ownerHash = 'e'.repeat(64);
  const f = fixture((db, migration) => {
    if (!migration.startsWith('0077_')) return;
    for (const [id, username] of [[owner, 'renamed_owner'], [nookulture, 'renamed_events']]) {
      db.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)')
        .run(id,username,'synthetic',username);
      db.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(id,id,username);
    }
    db.prepare('INSERT INTO platform_admins(user_id) VALUES (?)').run(owner);
    db.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('owner-session',?,?,'2099-01-01')")
      .run(owner,ownerHash);
  });
  try {
    const peer = addMigrationPeer(f);
    const postId = '11000000-0000-4000-8000-000000000119';
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,'Team post')").run(postId,peer.profile);
    f.sqlite.prepare("INSERT INTO nook_comments(id,post_id,author_id,content) VALUES('staff-comment',?,?,'Team comment')").run(postId,peer.profile);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('community','Comunidade','comunidade'); INSERT INTO team_roles(id,department_id,name) VALUES('team-role','community','Secretária');");
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id) VALUES('membership',?,'community','team-role')").run(peer.user);
    const feed = f.load(root+'/app/api/feed/route.ts');
    const profile = f.load(root+'/lib/database/d1-public-profile.ts');
    const comments = f.load(root+'/app/api/nook-comments/route.ts');
    const readFeed = async () => (await (await feed.GET(f.request('/api/feed'))).json()).posts[0].author;
    const readProfile = async () => (await profile.d1PublicProfile(f.db,f.hash,'http_peer')).user;
    const readComments = async () => (await (await comments.GET(f.request('/api/nook-comments?post_id='+postId))).json()).comments[0].author;

    assert.equal((await readFeed()).verified,false);
    assert.equal((await readFeed()).is_official,false);
    assert.equal((await readProfile()).verified,false);
    assert.equal((await readFeed()).staff_group,'social');
    assert.equal((await readProfile()).staff_group,'social');
    assert.equal((await readComments()).staff_group,'social');
    assert.equal((await readComments()).verified,false);
    const animation = { url: '/api/public-media/avatars/peer/avatar.gif', zoom: 1.5, x: 20, y: 70 };
    f.sqlite.prepare('UPDATE profiles SET avatar_animation=? WHERE id=?').run(JSON.stringify(animation),peer.profile);
    assert.deepEqual((await readFeed()).avatar_animation,animation);
    assert.deepEqual((await readComments()).avatar_animation,animation);
    assert.equal(f.sqlite.prepare('SELECT verified FROM profiles WHERE id=?').get(peer.profile).verified,0);
    f.sqlite.exec("UPDATE team_roles SET status='archived' WHERE id='team-role'");
    assert.equal((await readFeed()).verified,false);
    assert.equal((await readComments()).staff_group,null);
    f.sqlite.exec("UPDATE team_roles SET status='active' WHERE id='team-role'");
    f.sqlite.exec("UPDATE team_memberships SET status='removed',removed_at='2026-11-29' WHERE id='membership'");
    assert.equal((await readProfile()).verified,false);
    f.sqlite.prepare('UPDATE profiles SET verified=1 WHERE id=?').run(peer.profile);
    assert.equal((await readFeed()).verified,false);

    const ownerProfile = await profile.d1PublicProfile(f.db, f.hash, 'renamed_owner');
    const eventsProfile = await profile.d1PublicProfile(f.db, f.hash, 'renamed_events');
    assert.equal(ownerProfile.user.verified, true);
    assert.equal(eventsProfile.user.verified, true);
    assert.equal(eventsProfile.user.official_team_profile, true);
    assert.equal(eventsProfile.user.is_official, false);

    const endpoint = f.load(root+'/app/api/admin/manage/route.ts');
    const setVerification = (verified, userId = peer.user) => endpoint.POST(f.request('/api/admin/manage', 'POST', {
      resource: 'user_verification', user_id: userId, verified,
    }));
    assert.equal((await setVerification(true)).status, 403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES (?)').run(f.user);
    assert.equal((await setVerification(true)).status, 403);
    f.setToken(null);
    assert.equal((await setVerification(true)).status, 401);
    f.setToken(ownerHash);
    assert.equal((await setVerification('true')).status, 400);
    assert.equal((await setVerification(true, 'missing')).status, 404);
    assert.equal((await setVerification(true)).status, 200);
    assert.equal((await setVerification(true)).status, 200);
    f.setToken(f.hash);
    assert.equal((await readProfile()).verified, true);
    assert.equal((await readFeed()).verified, true);
    assert.equal((await readComments()).verified, true);
    assert.equal((await readFeed()).staff_group, null);
    f.setToken(ownerHash);
    assert.equal((await setVerification(false)).status, 200);
    assert.equal((await readProfile()).verified, false);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE action='profile.verification_updated' AND actor_user_id=?").get(owner).n, 2);
  } finally { f.sqlite.close(); }
});

test('D1 chapter PUT publishes multiple images in their inline document order in one save', async () => {
  const f = fixture();
  const story = '77000000-0000-4000-8000-000000000001';
  const chapter = '77000000-0000-4000-8000-000000000002';
  const first = '77000000-0000-4000-8000-000000000003';
  const second = '77000000-0000-4000-8000-000000000004';
  try {
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'Story')").run(story, f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body) VALUES(?,?,1,'Chapter','Test')").run(chapter, story);
    const path = '/api/chapters/' + chapter;
    const route = f.load(root + '/app/api/chapters/[id]/route.ts');
    const form = new FormData();
    form.set('title', 'Capítulo com imagens');
    form.set('body', `<p>Antes</p><div data-pending-media-id="${second}"></div><p>Entre</p><div data-pending-media-id="${first}"></div><p>Fim</p>`);
    form.set('publication_status', 'published');
    form.append('pending_media_ids', first);
    form.append('media', new File([Buffer.from('GIF89a000000000000')], 'primeira.gif', {type:'image/gif'}));
    form.append('pending_media_ids', second);
    form.append('media', new File([Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])], 'segunda.png', {type:'image/png'}));
    const response = await route.PUT(new Request('https://preview.invalid' + path, {
      method:'PUT', headers:{origin:'https://preview.invalid'}, body:form,
    }), {params:Promise.resolve({id:chapter})});
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(result.inline_media_saved, true);
    assert.equal(result.chapter.publication_status, 'published');
    assert.deepEqual(result.media.map(row => row.media_type), ['image','gif']);
    assert.deepEqual(result.chapter.body.match(/data-media-id="[^"]+"/g),
      result.media.map(row => 'data-media-id="' + row.id + '"'));
    assert.equal(f.objects.size, 2);

    const reordered = new FormData();
    reordered.set('title', 'Capítulo com imagens');
    reordered.set('body', result.chapter.body.replace(/<img\b[^>]+>/g, (() => {
      const images = (result.chapter.body.match(/<img\b[^>]+>/g) ?? []).reverse();
      return () => images.shift();
    })()));
    reordered.set('replace_media', '1');
    result.media.forEach(row => reordered.append('existing_media_ids', row.id));
    const saved = await route.PUT(new Request('https://preview.invalid' + path, {
      method:'PUT', headers:{origin:'https://preview.invalid'}, body:reordered,
    }), {params:Promise.resolve({id:chapter})});
    assert.equal(saved.status, 200);
    const read = await route.GET(f.request(path), {params:Promise.resolve({id:chapter})});
    const chapterAfter = await read.json();
    assert.deepEqual(chapterAfter.media.map(row => row.id), result.media.map(row => row.id).reverse());
    assert.match(chapterAfter.chapter.body, /Antes.*Entre.*Fim/s);
    assert.equal(f.objects.size, 2);
  } finally { f.sqlite.close(); }
});

test('D1 reading preference hides both AI signals before catalog and detail reads, while authors can edit', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const stories = ['work', 'cover', 'original', 'clean'].map((name, i) => ({
      name, id: '77000000-0000-4000-8000-00000000001' + i,
      chapter: '77000000-0000-4000-8000-00000000002' + i,
    }));
    const insertStory = f.sqlite.prepare('INSERT INTO stories(id,author_id,title,story_kind,work_has_ai,cover_has_ai) VALUES(?,?,?,?,?,?)');
    const insertChapter = f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES(?,?,1,'Capítulo','Texto',1,'published')");
    for (const story of stories) {
      insertStory.run(story.id, peer.profile, story.name, story.name === 'original' ? 'original' : 'fanfic',
        Number(story.name === 'work' || story.name === 'original'), Number(story.name === 'cover'));
      insertChapter.run(story.chapter, story.id);
    }
    const route = name => f.load(root + '/app/api/' + name + '/route.ts');
    const params = id => ({ params: Promise.resolve({ id }) });
    const details = (id, suffix = '') => route('stories/[id]').GET(f.request('/api/stories/' + id + suffix), params(id));
    const chapter = id => route('chapters/[id]').GET(f.request('/api/chapters/' + id), params(id));
    const preference = route('reader/content-preferences');
    const toggle = (accountId, hideAiFanfiction) =>
      preference.PUT(f.request('/api/reader/content-preferences', 'PUT', { accountId, hideAiFanfiction }));
    const titles = async () => {
      const response = await route('explore').GET(f.request('/api/explore'));
      assert.equal(response.status, 200);
      return (await response.json()).stories.map(row => row.title).sort();
    };
    const posts = stories.map((story, i) => {
      const id = '77000000-0000-4000-8000-00000000003' + i;
      f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body,story_id) VALUES(?,?,?,?)')
        .run(id,peer.profile,story.name,story.id);
      return id;
    });
    const timeline = async () => (await (await route('feed').GET(f.request('/api/feed'))).json()).posts;
    assert.deepEqual(await titles(), ['clean', 'cover', 'original', 'work']);
    assert.equal((await timeline()).length,4);
    assert.equal((await toggle(peer.user, true)).status, 409);
    assert.equal((await toggle(f.user, true)).status, 200);
    assert.deepEqual(await titles(), ['clean']);
    assert.deepEqual((await timeline()).map(post => post.id),[posts[3]]);
    assert.equal((await details(stories[0].id, '?editor=1')).status, 404);
    assert.equal((await chapter(stories[1].chapter)).status, 404);
    assert.equal((await details(stories[2].id)).status, 404);
    f.sqlite.prepare("INSERT INTO user_notifications(id,user_id,notification_type,title,href) VALUES('ai-chapter',?,'chapter_release','Título',?)")
      .run(f.user, '/capitulo/' + stories[1].chapter);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS count FROM reader_hidden_notifications').get().count, 1);
    assert.equal((await toggle(f.user, false)).status, 200);
    assert.equal((await chapter(stories[1].chapter)).status, 200);
    f.setToken(peer.hash);
    assert.equal((await toggle(peer.user, true)).status, 200);
    assert.equal((await details(stories[0].id)).status, 404);
    assert.equal((await details(stories[0].id, '?editor=1')).status, 200);
  } finally { f.sqlite.close(); }
});

test('D1 grants a public donation badge and one private thank-you only after admin confirmation', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root + '/app/api/admin/doacoes/route.ts');
    const confirm = () => route.POST(f.request('/api/admin/doacoes', 'POST', { username: '@http_peer' }));
    assert.equal((await confirm()).status, 403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    assert.deepEqual(await (await confirm()).json(), { username: 'http_peer', awarded: true });
    assert.deepEqual(await (await confirm()).json(), { username: 'http_peer', awarded: false });
    const notes = f.sqlite.prepare("SELECT user_id,body FROM user_notifications WHERE notification_type='donation'").all();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].user_id, peer.user);
    assert.match(notes[0].body, /@http_peer/);
    const { d1PublicProfile } = f.load(root + '/lib/database/d1-public-profile.ts');
    assert.equal((await d1PublicProfile(f.db, null, 'http_peer')).user.donation_supporter, true);
  } finally { f.sqlite.close(); }
});

test('D1 restores the Christmas overlay from active entries and lets only the author position it', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const { christmasEventId } = f.load(root + '/lib/discovery/christmas-badge.ts');
    const story = '88000000-0000-4000-8000-000000000001';
    f.sqlite.prepare("INSERT INTO story_events(id,title,description,starts_at,ends_at,created_by,revision) VALUES(?,'Natal','Mostra','2026-11-01','2099-12-25',?,'initial')")
      .run(christmasEventId, f.user);
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'História participante')").run(story, peer.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES('natal-cap',?,1,'Natal','Texto',1,'published')").run(story);
    f.sqlite.prepare('INSERT INTO story_event_entries(event_id,story_id) VALUES(?,?)').run(christmasEventId, story);
    const route = f.load(root + '/app/api/events/christmas-participants/route.ts');
    const path = '/api/events/christmas-participants';
    const read = async (query = '') => (await route.GET(f.request(path + query))).json();
    const change = () => route.PUT(f.request(path, 'PUT', { storyId: story, position: 'top' }));
    assert.deepEqual((await read()).storyIds, [story]);
    assert.deepEqual((await read('?own=1')).storyIds, []);
    assert.equal((await change()).status, 404);
    f.setToken(peer.hash);
    assert.equal((await change()).status, 200);
    assert.equal((await read('?own=1')).positions[story], 'top');
    assert.equal((await read()).positions[story], 'top');
  } finally { f.sqlite.close(); }
});

test('chapter polls enforce author and vote scope and chapter grifos belong to each reader', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/chapters/[id]/reader-tools/route.ts');
    const story = crypto.randomUUID();
    const id = crypto.randomUUID();
    const other = crypto.randomUUID();
    f.sqlite.prepare('INSERT INTO stories (id, author_id, title) VALUES (?, ?, ?)').run(story, f.profile, 'A fanfic');
    const chapter = f.sqlite.prepare(`INSERT INTO chapters (id,story_id,chapter_number,title,body,published,publication_status)
      VALUES (?,?,?,?,?,1,'published')`);
    chapter.run(id, story, 1, 'Primeiro', '<p>Olá mundo</p>');
    chapter.run(other, story, 2, 'Segundo', '<p>O fim</p>');
    const context = chapterId => ({ params: Promise.resolve({ id: chapterId }) });
    const url = (chapterId, edit) => '/api/chapters/' + chapterId + '/reader-tools' + (edit ? '?editor=1' : '');
    const get = (chapterId, edit) => route.GET(f.request(url(chapterId, edit)), context(chapterId));
    const post = (chapterId, body, edit) => route.POST(f.request(url(chapterId, edit), 'POST', body), context(chapterId));
    const pollData = { action: 'create-poll', question: 'Qual final?', options: ['Feliz', 'Aberto'] };
    assert.equal((await post(id, pollData, true)).status, 201);
    assert.equal((await post(id, pollData, true)).status, 409);
    const [poll] = (await (await get(id)).json()).polls;
    assert.deepEqual(poll.options.map(option => option.text), pollData.options);
    const vote = { action: 'vote', pollId: poll.id, optionId: poll.options[0].id };
    assert.equal((await post(other, vote)).status, 409);
    assert.equal((await post(id, vote)).status, 200);
    assert.equal((await post(id, vote)).status, 409);
    assert.equal((await post(id, { action: 'remove-poll', pollId: poll.id }, true)).status, 409);
    const marked = await post(id, { action: 'highlight', start: 4, quote: 'mundo' });
    assert.equal(marked.status, 201);
    const { highlight } = await marked.json();
    assert.equal((await (await get(id)).json()).highlights[0].id, highlight.id);
    f.setToken(null);
    assert.deepEqual((await (await get(id)).json()).highlights, []);
    assert.equal((await get(id, true)).status, 403);
    assert.equal((await post(id, { action: 'remove-highlight', id: highlight.id })).status, 401);
    f.setToken(f.hash);
    assert.equal((await post(id, { action: 'remove-highlight', id: highlight.id })).status, 200);
    assert.deepEqual((await (await get(id)).json()).highlights, []);
  } finally {
    f.sqlite.close();
  }
});

test('coauthorship requires the recipient’s acceptance and gifts reach eligible readers once', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/story-connections/route.ts');
    const dbProfile = f.load(root + '/lib/database/d1-public-profile.ts');
    const recipient = { user: crypto.randomUUID(), profile: crypto.randomUUID(), hash: 'b'.repeat(64) };
    f.sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)')
      .run(recipient.user, 'leitora', 'synthetic', 'recipient-recovery');
    f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(recipient.profile, recipient.user, 'leitora');
    f.sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)')
      .run('recipient-session', recipient.user, recipient.hash, '2099-01-01T00:00:00Z');
    const storyId = crypto.randomUUID();
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title,story_kind) VALUES(?,?,?,'fanfic')").run(storyId, f.profile, 'Uma história');
    const post = (action, extra) => route.POST(f.request('/api/story-connections', 'POST', { action, storyId, ...extra }));
    assert.equal((await post('gift', { username: 'leitora' })).status, 409);
    f.sqlite.prepare(`INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status)
      VALUES(?,?,1,'Capítulo','Texto',1,'published')`).run(crypto.randomUUID(), storyId);
    assert.equal((await post('invite', { username: '@leitora' })).status, 201);
    assert.equal((await post('accept')).status, 404);
    assert.deepEqual((await dbProfile.d1PublicProfile(f.db, null, 'leitora')).stories, []);
    f.setToken(recipient.hash);
    const inbox = await (await route.GET(f.request('/api/story-connections'))).json();
    assert.equal(inbox.connections[0].id, storyId);
    assert.equal((await post('accept')).status, 200);
    assert.deepEqual((await dbProfile.d1PublicProfile(f.db, null, 'leitora')).stories.map(story => story.id), [storyId]);
    f.setToken(f.hash);
    assert.equal((await post('gift', { username: 'leitora', message: 'Boa leitura!' })).status, 201);
    assert.equal((await post('gift', { username: 'leitora' })).status, 409);
    const notice = f.sqlite.prepare("SELECT body FROM user_notifications WHERE user_id=? AND notification_type='story_gift'").all(recipient.user);
    assert.equal(notice.length, 1);
    assert.match(notice[0].body, /Boa leitura!/);
    assert.equal((await post('remove-coauthor', { profileId: recipient.profile })).status, 200);
    assert.deepEqual((await dbProfile.d1PublicProfile(f.db, null, 'leitora')).stories, []);
  } finally {
    f.sqlite.close();
  }
});

test('D1 account preferences keep age private and allow the owner to clear both fields', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root + '/app/api/auth/account/preferences/route.ts');
    const { d1PublicProfile } = f.load(root + '/lib/database/d1-public-profile.ts');
    const save = (age, mood, origin) => route.PATCH(f.request('/api/auth/account/preferences','PATCH',{ age, mood },origin));
    assert.equal((await save(22,'Lendo','https://foreign.invalid')).status,403);
    assert.equal((await save(22.5,'Lendo')).status,400);
    assert.equal((await save(22,'Lendo')).status,200);
    assert.deepEqual(await (await route.GET()).json(),{ age:22,mood:'Lendo' });
    const publicProfile = await d1PublicProfile(f.db,peer.hash,'http_reader');
    assert.equal(publicProfile.user.mood,'Lendo');
    assert.ok(!Object.hasOwn(publicProfile.user,'age'));
    f.setToken(peer.hash);
    assert.deepEqual(await (await route.GET()).json(),{ age:null,mood:null });
    f.setToken(f.hash);
    assert.equal((await save(null,'')).status,200);
    assert.deepEqual(await (await route.GET()).json(),{ age:null,mood:null });
  } finally { f.sqlite.close(); }
});

test('D1 quoted photo posts keep prior text visible only to readers of the current post', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const original = '11000000-0000-4000-8000-000000000115';
    f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run(original,peer.profile,'Original');
    const attachments = f.load(root + '/app/api/nook-posts/attachments/route.ts');
    const form = new FormData();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=','base64');
    form.set('files',new File([png],'quote.png',{type:'image/png'}));
    form.set('quote_post_id',original);
    form.set('body','Legenda original');
    const response = await attachments.POST(new Request('https://preview.invalid/api/nook-posts/attachments',{
      method:'POST', headers:{origin:'https://preview.invalid'}, body:form,
    }));
    assert.equal(response.status,201);
    const { post: { id } } = await response.json();
    assert.equal(f.sqlite.prepare('SELECT quote_post_id FROM nook_posts WHERE id=?').get(id).quote_post_id,original);
    assert.equal(f.sqlite.prepare('SELECT media_type FROM nook_post_media WHERE post_id=?').get(id).media_type,'image');
    const post = f.load(root + '/app/api/nook-posts/[id]/route.ts');
    const history = f.load(root + '/app/api/nook-posts/[id]/history/route.ts');
    const params = { params: Promise.resolve({ id }) };
    const edit = fields => post.PATCH(f.request('/api/nook-posts/'+id,'PATCH',fields),params);
    const revisions = () => history.GET(f.request('/api/nook-posts/'+id+'/history'),params);
    assert.equal((await edit({ body:'Primeira legenda' })).status,200);
    assert.equal((await edit({ pinned:true })).status,200);
    assert.equal((await edit({ body:'Segunda legenda' })).status,200);
    assert.deepEqual((await (await revisions()).json()).revisions.map(row => row.body),['Primeira legenda','Legenda original']);
    f.setToken(peer.hash);
    assert.equal((await revisions()).status,200);
    assert.equal((await edit({ body:'Edição de terceiro' })).status,404);
    assert.equal((await post.DELETE()).status,405);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(f.profile);
    assert.equal((await revisions()).status,404);
    f.sqlite.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(peer.profile,f.profile);
    assert.equal((await revisions()).status,200);
    f.sqlite.prepare("UPDATE nook_posts SET moderation_hidden_at='2026-12-01' WHERE id=?").run(id);
    assert.equal((await revisions()).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 editorial news can be shared and discussed once published', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const article = 'd3ef2bbb-084c-4cf7-80c5-e7cdab45f852';
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('journal','Jornal','jornal-nooklie');");
    f.sqlite.prepare("INSERT INTO team_work_items(id,department_id,author_id,title,summary,status) VALUES(?,'journal',?,'Edição','Resumo','draft')")
      .run(article,f.user);
    const comments = f.load(root+'/app/api/news/comments/route.ts');
    const preview = f.load(root+'/app/api/news/article/[id]/route.ts');
    const feed = f.load(root+'/app/api/nook-posts/route.ts');
    const list = () => comments.GET(f.request('/api/news/comments?article='+article));
    const metadata = () => preview.GET(f.request('/api/news/article/'+article),{params:Promise.resolve({id:article})});
    const post = (body, parent_id = null) => comments.POST(f.request('/api/news/comments','POST',{article,body,parent_id}));
    const share = () => feed.POST(f.request('/api/nook-posts','POST',{news_slug:article}));
    assert.equal((await list()).status,404);
    assert.equal((await metadata()).status,404);
    assert.equal((await post('Comentário em rascunho')).status,404);
    assert.equal((await share()).status,400);

    f.sqlite.prepare("UPDATE team_work_items SET status='published',published_at=CURRENT_TIMESTAMP WHERE id=?").run(article);
    assert.deepEqual(await (await metadata()).json(),{article:{title:'Edição',description:'Resumo'}});
    assert.equal((await list()).status,200);
    const shared = await share();
    assert.equal(shared.status,201);
    assert.equal((await shared.json()).post.news_slug,article);

    const rootComment = await post('Comentário na edição');
    assert.equal(rootComment.status,201);
    const original = (await rootComment.json()).comment;
    f.setToken(peer.hash);
    const answer = await post('Resposta na edição',original.id);
    assert.equal(answer.status,201);
    const reply = (await answer.json()).comment;
    const notice = f.sqlite.prepare('SELECT href FROM user_notifications WHERE source_key=?').get('news-reply:'+reply.id);
    assert.equal(notice.href,'/noticias/materia/'+article+'#comentario-'+reply.id);
    assert.equal((await (await list()).json()).comments.find(comment=>comment.id===reply.id).parent_id,original.id);
  } finally {
    f.sqlite.close();
  }
});

test('D1 writing clubs require membership, support pins, and filter the normal feed', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const clubs = f.load(root + '/app/api/writing-clubs/route.ts');
    const feed = f.load(root + '/app/api/feed/route.ts');
    const send = payload => clubs.POST(f.request('/api/writing-clubs','POST',payload));
    assert.equal((await send({ action:'create',name:'Clube de escrita' })).status,201);
    const { clubs:[club] } = await (await clubs.GET(f.request('/api/writing-clubs'))).json();
    assert.equal((await send({ action:'pin',club:club.id,pinned:true })).status,200);
    const username = f.sqlite.prepare('SELECT username FROM profiles WHERE id=?').get(peer.profile).username;
    assert.equal((await send({ action:'invite',club:club.id,username })).status,200);
    const timeline = () => feed.GET(f.request('/api/feed?club='+club.id));
    f.setToken(peer.hash);
    assert.equal((await timeline()).status,403);
    assert.equal((await send({ action:'accept',club:club.id })).status,200);
    const post = '33000000-0000-4000-8000-000000000031';
    f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run(post,f.profile,'Uma publicação do clube');
    assert.deepEqual((await (await timeline()).json()).posts.map(item => item.id),[post]);
    assert.equal((await send({ action:'leave',club:club.id })).status,200);
    assert.equal((await timeline()).status,403);
  } finally { f.sqlite.close(); }
});

test('D1 club directory preserves private memberships and only owners can change covers', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root + '/app/api/writing-clubs/route.ts');
    const covers = f.load(root + '/app/api/writing-clubs/[id]/cover/route.ts');
    const send = payload => route.POST(f.request('/api/writing-clubs','POST',payload));
    const browse = async () => (await (await route.GET(f.request('/api/writing-clubs?browse=1'))).json()).clubs;
    const club = async data => (await (await send({action:'create',...data})).json()).club.id;
    const privateId = await club({name:'Clube privado'});
    const publicId = await club({name:'Leitura em grupo',description:'Leituras do mês',discoverable:true});
    const coverArgs = {params:Promise.resolve({id:publicId})};
    const png = Buffer.from('89504e470d0a1a0a00000000','hex');
    const upload = () => {
      const form = new FormData();
      form.set('cover',new File([png],'cover.png',{type:'image/png'}));
      return covers.PUT(new Request('https://preview.invalid/api/writing-clubs/'+publicId+'/cover',{method:'PUT',headers:{origin:'https://preview.invalid'},body:form}),coverArgs);
    };
    assert.equal((await upload()).status,200);
    f.setToken(peer.hash);
    const directory = await browse();
    assert.equal(directory.length,1);
    const get = suffix => route.GET(f.request('/api/writing-clubs'+suffix));
    assert.equal((await get('?id='+privateId)).status,404);
    assert.equal((await (await get('?id='+publicId)).json()).club.name,'Leitura em grupo');
    assert.deepEqual((await (await get('?browse=1&scope=mine')).json()).clubs,[]);
    assert.equal((await (await get('?browse=1&scope=discover')).json()).clubs[0].id,publicId);
    assert.equal(directory[0].status,'available');
    assert.equal(directory[0].description,'Leituras do mês');
    assert.ok(directory[0].cover_url.includes(publicId));
    assert.equal((await upload()).status,403);
    assert.equal((await send({action:'join',club:privateId})).status,409);
    assert.equal((await send({action:'join',club:publicId})).status,200);
    assert.equal((await send({action:'pin',club:publicId,pinned:true})).status,200);
    const cover = await covers.GET(f.request(directory[0].cover_url),coverArgs);
    assert.equal(cover.status,200);
    assert.deepEqual(Buffer.from(await cover.arrayBuffer()),png);
    assert.equal((await browse())[0].pinned,1);
    assert.equal((await (await get('?browse=1&scope=mine')).json()).clubs[0].id,publicId);
    assert.deepEqual((await (await get('?browse=1&scope=discover')).json()).clubs,[]);
    f.setToken(null);
    assert.equal((await covers.GET(f.request(directory[0].cover_url),coverArgs)).status,404);
  } finally { f.sqlite.close(); }
});

test('D1 direct writing challenges are private, monthly, and require recipient acceptance', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const route = f.load(root + '/app/api/writing-challenges/route.ts');
    const username = f.sqlite.prepare('SELECT username FROM profiles WHERE id=?').get(peer.profile).username;
    const send = payload => route.POST(f.request('/api/writing-challenges','POST',payload));
    const invitation = { action:'invite',username,title:'Uma crônica',prompt:'Escreva sobre um dia de chuva.',genre:'chronicle',due:'2099-01-01T15:00' };
    const invited = await send(invitation);
    assert.equal(invited.status,201);
    const { id } = await invited.json();
    assert.equal((await send(invitation)).status,409);
    assert.equal((await send({ action:'join',id })).status,409);
    f.setToken(peer.hash);
    const { challenges:[listed] } = await (await route.GET(f.request('/api/writing-challenges?id='+id))).json();
    assert.equal(listed.incoming,1);
    assert.equal((await send({ action:'join',id })).status,200);
  } finally { f.sqlite.close(); }
});

test('Permanent bans block sessions, expose the email deadline, and finalize only unrevoked accounts', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const insert = f.sqlite.prepare(`INSERT INTO moderation_reprimands(id,target_user_id,created_by,rule,reason,status)
      VALUES(?,?,?,'respect','Violação reiterada das regras','pending')`);
    const ban = f.sqlite.prepare(`UPDATE moderation_reprimands SET level=5,status='applied',applied_at='2026-12-01T17:00:00.000Z',
      applied_by=? WHERE id=?`);
    insert.run('case-a',peer.user,f.user);
    ban.run(f.user,'case-a');
    const deadlines = f.sqlite.prepare('SELECT appeal_until,delete_at FROM moderation_reprimands WHERE id=?').get('case-a');
    assert.equal(deadlines.appeal_until,'2026-12-02T17:00:00.000Z');
    assert.equal(deadlines.delete_at,'2026-12-03T17:00:00.000Z');
    assert.throws(() => f.sqlite.prepare("INSERT INTO moderation_reprimand_appeals(case_id,reason) VALUES('case-a','Uma manifestação do usuário')").run(),/requires email/);
    assert.throws(() => f.sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)')
      .run('blocked',peer.user,'e'.repeat(64),'2099-01-01'),/restricted/);
    const { finalizePermanentBans } = await import('../cloudflare/d1-scheduled.mjs');
    const deletion = () => f.sqlite.prepare('SELECT deleted_at FROM auth_accounts WHERE id=?').get(peer.user).deleted_at;
    await finalizePermanentBans(f.db,Date.parse('2026-12-03T16:59:00.000Z'));
    assert.equal(deletion(),null);
    f.sqlite.prepare("UPDATE moderation_reprimands SET revoked_at='2026-12-02T12:00:00.000Z' WHERE id='case-a'").run();
    await finalizePermanentBans(f.db,Date.parse('2026-12-03T17:00:00.000Z'));
    assert.equal(deletion(),null);
    insert.run('case-b',peer.user,f.user);
    ban.run(f.user,'case-b');
    await finalizePermanentBans(f.db,Date.parse('2026-12-03T17:00:00.000Z'));
    assert.equal(deletion(),'2026-12-03T17:00:00.000Z');
    assert.equal(f.sqlite.prepare('SELECT count(*) AS count FROM auth_sessions WHERE user_id=?').get(peer.user).count,0);
  } finally { f.sqlite.close(); }
});

test('Christmas draw is private per participant, excludes self and runs only once', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const id = '33000000-0000-4000-8000-000000000032';
    f.sqlite.prepare(`INSERT INTO writing_challenges(id,owner_id,kind,title,prompt,genre,registration_until,due_at)
      VALUES(?,?,'secret_santa','Amigo secreto','Escreva uma história.','free','2026-12-10T03:00:00.000Z','2026-12-24T03:00:00.000Z')`).run(id,f.profile);
    const join = f.sqlite.prepare('INSERT INTO writing_challenge_entries(challenge_id,profile_id) VALUES(?,?)');
    join.run(id,f.profile); join.run(id,peer.profile);
    const { drawSecretSanta } = await import('../cloudflare/d1-scheduled.mjs');
    await drawSecretSanta(f.db,Date.parse('2026-12-10T02:59:00.000Z'));
    assert.equal(f.sqlite.prepare('SELECT count(*) AS count FROM writing_challenge_draws').get().count,0);
    await drawSecretSanta(f.db,Date.parse('2026-12-10T03:00:00.000Z'));
    await drawSecretSanta(f.db,Date.parse('2026-12-10T03:01:00.000Z'));
    const assignments = f.sqlite.prepare('SELECT profile_id,assigned_id FROM writing_challenge_entries WHERE challenge_id=?').all(id);
    assert.equal(assignments.find(row => row.profile_id===f.profile).assigned_id,peer.profile);
    assert.equal(assignments.find(row => row.profile_id===peer.profile).assigned_id,f.profile);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS count FROM user_notifications WHERE source_key=?").get('secret-santa-draw:'+id).count,2);
    const route = f.load(root + '/app/api/writing-challenges/route.ts');
    const { challenges:[visible] } = await (await route.GET(f.request('/api/writing-challenges?id='+id))).json();
    assert.equal(visible.assigned,f.sqlite.prepare('SELECT username FROM profiles WHERE id=?').get(peer.profile).username);
    assert.equal(Object.hasOwn(visible,'assignments'),false);
  } finally { f.sqlite.close(); }
});

test('NookDocs enforces private documents, collaboration, comment access, and revisions', async () => {
  const f = fixture();
  try {
    const ownerId = '60000000-0000-4000-8000-000000000001';
    const guestId = '60000000-0000-4000-8000-000000000002';
    const ownerHash = 'b'.repeat(64), guestHash = 'c'.repeat(64);
    for (const [id,username,hash] of [[ownerId,'docs_owner',ownerHash],[guestId,'docs_guest',guestHash]]) {
      f.sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)').run(id,username,'synthetic',username);
      f.sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(id,id,username);
      f.sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').run(username,id,hash,'2099-01-01');
    }
    const route = f.load(root + '/app/api/nookdocs/route.ts');
    const sharing = f.load(root + '/app/api/nookdocs/sharing/route.ts');
    const comments = f.load(root + '/app/api/nookdocs/comments/route.ts');
    const images = f.load(root + '/app/api/nookdocs/images/[documentId]/[[...image]]/route.ts');
    const list = () => route.GET(f.request('/api/nookdocs'));
    assert.deepEqual((await (await list()).json()).documents,[]);
    f.setToken(ownerHash);
    const { document } = await (await route.POST(f.request('/api/nookdocs','POST'))).json();
    const read = () => route.GET(f.request('/api/nookdocs?id='+document.id));
    const offline = () => route.GET(f.request('/api/nookdocs?id='+document.id+'&offline=1'));
    const sendComment = (revision, excerpt = 'Uma história inédita.') => comments.POST(f.request('/api/nookdocs/comments','POST',{
      id:document.id,revision,start:12,excerpt,body:'Sugiro desenvolver esta cena.',
    }));
    const listComments = async () => (await (await comments.GET(f.request('/api/nookdocs/comments?id='+document.id))).json()).comments;
    const imageRoot = '/api/nookdocs/images/' + document.id;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jHTUAAAAASUVORK5CYII=', 'base64');
    const upload = (body = png, origin = 'https://preview.invalid') => images.POST(
      new Request('https://preview.invalid'+imageRoot, { method:'POST', headers:{ origin, 'Content-Type':'image/png' }, body }),
      { params:Promise.resolve({ documentId:document.id }) },
    );
    const save = (revision, alignment, retry) => route.PATCH(f.request('/api/nookdocs','PATCH',{
      id:document.id,revision,title:'Primeiro manuscrito',body:'## Cena um\n\nUma história inédita.',notes:'Planejamento privado',word_goal:500,alignment,retry,
    }));
    const grant = permission => sharing.POST(f.request('/api/nookdocs/sharing','POST',{ id:document.id,username:'docs_guest',permission }));
    assert.equal(document.alignment,'left');
    assert.equal((await save(document.revision,'center')).status,400);
    assert.equal((await save(document.revision,'justify')).status,200);
    const aligned = await (await read()).json();
    assert.equal(aligned.document.alignment,'justify');
    assert.equal(aligned.versions[0].alignment,'left');
    const repeated = await save(document.revision, 'justify', true);
    assert.equal(repeated.status, 200);
    assert.equal((await repeated.json()).document.revision, aligned.document.revision);
    assert.equal((await save(document.revision, 'left', true)).status, 409);
    const [card] = (await (await list()).json()).documents;
    assert.equal(card.preview,aligned.document.body);
    assert.equal(card.revision,aligned.document.revision);
    assert.deepEqual(await (await offline()).json(), {
      accountId:ownerId,
      document:{ id:document.id, title:aligned.document.title, body:aligned.document.body, updated_at:aligned.document.updated_at },
    });
    assert.equal((await upload(png,'https://foreign.invalid')).status,403);
    assert.equal((await upload(Buffer.from('<svg>invalid</svg>'))).status,415);
    const form = new FormData();
    form.append('image',new File([png],'native-image.png',{type:'image/png'}));
    const nativeUpload = await images.POST(new Request('https://preview.invalid'+imageRoot,{
      method:'POST',headers:{origin:'https://preview.invalid'},body:form,
    }),{params:Promise.resolve({documentId:document.id})});
    assert.equal(nativeUpload.status,201);
    const uploaded = await upload();
    assert.equal(uploaded.status,201);
    const { url } = await uploaded.json();
    const fetchImage = () => images.GET(f.request(url), {
      params:Promise.resolve({ documentId:document.id, image:[url.split('/').at(-1)] }),
    });
    const picture = await fetchImage();
    assert.equal(picture.headers.get('Cache-Control'),'private, no-store');
    assert.deepEqual(Buffer.from(await picture.arrayBuffer()),png);
    f.setToken(guestHash);
    assert.equal((await read()).status,404);
    assert.equal((await fetchImage()).status,404);
    f.setToken(ownerHash);
    assert.equal((await grant('read')).status,200);
    f.setToken(guestHash);
    const shared = (await (await read()).json()).document;
    assert.equal(shared.access,'read');
    assert.equal(shared.alignment,'justify');
    assert.equal((await offline()).status,404);
    assert.equal((await fetchImage()).status,200);
    assert.equal((await sendComment(shared.revision)).status,409);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS count FROM user_notifications WHERE user_id=? AND notification_type='nookdocs_share'").get(guestId).count,1);
    assert.equal((await upload()).status,403);
    assert.equal((await save(document.revision+1)).status,403);
    f.setToken(ownerHash);
    assert.equal((await grant('edit')).status,200);
    f.setToken(guestHash);
    assert.equal((await upload()).status,201);
    assert.equal((await save(document.revision)).status,409);
    assert.equal((await save(document.revision+1)).status,200);
    assert.equal((await sendComment(shared.revision)).status,409);
    assert.equal((await sendComment(shared.revision+1,'Trecho inexistente')).status,409);
    assert.equal((await sendComment(shared.revision+1)).status,201);
    assert.equal((await listComments())[0].username,'docs_guest');
    f.setToken(ownerHash);
    assert.equal((await listComments()).length,1);
    assert.equal((await grant('remove')).status,200);
    f.setToken(guestHash);
    assert.deepEqual(await listComments(),[]);
    assert.equal((await read()).status,404);
    assert.equal((await fetchImage()).status,404);
  } finally { f.sqlite.close(); }
});

test('Moderation observations and suggestion votes enforce staff permissions', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec(`INSERT INTO departments(id,name,slug) VALUES('test-mod','Moderação','moderacao');
      INSERT INTO team_roles(id,department_id,name) VALUES('test-secretary','test-mod','Secretário da Comunidade')`);
    f.sqlite.prepare('INSERT INTO team_memberships(id,user_id,department_id,role_id) VALUES(?,?,?,?)')
      .run('test-membership',f.user,'test-mod','test-secretary');
    const post = '33000000-0000-4000-8000-000000000041';
    const ticket = '33000000-0000-4000-8000-000000000042';
    const username = f.sqlite.prepare('SELECT username FROM profiles WHERE id=?').get(peer.profile).username;
    f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run(post,peer.profile,'Uma publicação');
    f.sqlite.prepare(`INSERT INTO support_tickets(id,reporter_id,department_id,category,subject,details)
      VALUES(?,?,'test-mod','feedback','Sugestão','Uma sugestão para melhorar a plataforma.')`).run(ticket,peer.user);
    const triage = f.load(root + '/app/api/moderation/triage/route.ts');
    const feed = f.load(root + '/app/api/feed/route.ts');
    const send = payload => triage.POST(f.request('/api/moderation/triage','POST',payload));
    const list = () => triage.GET(f.request('/api/moderation/triage'));
    const timeline = async () => (await (await feed.GET(f.request('/api/feed'))).json()).posts;
    assert.equal((await send({ action:'watch',username,reason:'Contexto interno da ocorrência.' })).status,200);
    assert.equal((await send({ action:'vote',id:ticket,useful:true })).status,200);
    assert.equal((await send({ action:'vote',id:ticket,useful:false })).status,200);
    const { suggestions:[suggestion] } = await (await list()).json();
    assert.deepEqual([suggestion.useful,suggestion.not_useful,suggestion.vote],[0,1,0]);
    assert.equal((await timeline()).find(item => item.id===post).staff_observed,true);
    f.setToken(peer.hash);
    assert.equal((await list()).status,403);
    assert.equal((await send({ action:'vote',id:ticket,useful:true })).status,403);
    assert.equal(Object.hasOwn((await timeline()).find(item => item.id===post),'staff_observed'),false);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS count FROM user_notifications WHERE user_id=?").get(peer.user).count,0);
  } finally { f.sqlite.close(); }
});

test('D1 post keeps the selected attachment order in storage, feed and detail', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/nook-posts/attachments/route.ts');
    const form = new FormData();
    form.set('body','Imagens em sequência');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=','base64');
    for (const number of [3,1,2]) {
      form.append('files',new File([png,Uint8Array.of(number)],`imagem-${number}.png`,{type:'image/png'}));
    }
    const response = await route.POST(new Request('https://preview.invalid/api/nook-posts/attachments',{
      method:'POST',headers:{origin:'https://preview.invalid'},body:form,
    }));
    assert.equal(response.status,201);
    const { post:{id} } = await response.json();
    const stored = f.sqlite.prepare('SELECT id,position,media_url FROM nook_post_media WHERE post_id=? ORDER BY position').all(id);
    assert.deepEqual(stored.map(row => row.position),[0,1,2]);
    const selected = stored.map(row => f.objects.get('nook-media/'+new URL(row.media_url,'https://preview.invalid').searchParams.get('path')).at(-1));
    assert.deepEqual(selected,[3,1,2]);
    f.sqlite.prepare("UPDATE nook_post_media SET created_at=CASE position WHEN 0 THEN '2030-01-01' ELSE '2025-01-01' END WHERE post_id=?").run(id);
    for (const path of ['feed','nook-posts/detail?id='+id]) {
      const name = path.split('?')[0];
      const read = await f.load(root + '/app/api/' + name + '/route.ts').GET(f.request('/api/'+path));
      assert.equal(read.status,200);
      const result = await read.json();
      assert.deepEqual((result.post ?? result.posts[0]).media.map(row => row.id),stored.map(row => row.id));
    }
  } finally { f.sqlite.close(); }
});

test('Entre Nooks question boxes attach to a published story and keep the inbox private', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const story = '33000000-0000-4000-8000-000000000093';
    const chapter = '33000000-0000-4000-8000-000000000094';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'História teste')").run(story,f.profile);
    f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES(?,?,1,'Cena','Texto',1)").run(chapter,story);
    const route = f.load(root + '/app/api/entre-nooks/questions/route.ts');
    const post = payload => route.POST(f.request('/api/entre-nooks/questions','POST',payload));
    const get = query => route.GET(f.request('/api/entre-nooks/questions?' + query));
    const created = await post({ action:'create',body:'Qual sua cena favorita?',story });
    assert.equal(created.status,201);
    const { id } = await created.json();
    assert.equal((await (await get('story='+story)).json()).boxes[0].id,id);
    assert.equal((await post({ action:'ask',id,body:'Pergunta do próprio autor' })).status,409);
    f.setToken(peer.hash);
    assert.equal((await post({ action:'create',body:'Minha caixinha',story })).status,409);
    assert.equal((await post({ action:'ask',id,body:'Você pretende escrever uma continuação?' })).status,201);
    assert.deepEqual((await (await get('id='+id)).json()).questions,[]);
    assert.equal((await post({ action:'close',id,closed:true })).status,409);
    f.setToken(f.hash);
    assert.equal((await (await get('id='+id)).json()).questions[0].username,'http_peer');
    assert.equal((await post({ action:'close',id,closed:true })).status,200);
    assert.deepEqual((await (await get('story='+story)).json()).boxes,[]);
    f.setToken(peer.hash);
    assert.equal((await post({ action:'ask',id,body:'Ainda está aberta?' })).status,409);
  } finally { f.sqlite.close(); }
});

test('Only the owner can view recruitment outside assigned departments without receiving write access', async () => {
  const f = fixture();
  try {
    const owner = 'be272a49-1f7b-49ca-998f-d265029f4b34';
    const ownerHash = 'd'.repeat(64);
    const opportunity = '33000000-0000-4000-8000-000000000095';
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'owner_test','synthetic','owner-recovery')").run(owner);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('owner_session',?,?,'2099-01-01')").run(owner,ownerHash);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?),(?)').run(owner,f.user);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('test-hiring','Recrutamento','test-hiring')");
    f.sqlite.prepare("INSERT INTO opportunities(id,department_id,title,created_by,opens_at,closes_at) VALUES(?,'test-hiring','Vaga',?,'2000-01-01','2099-01-01')").run(opportunity,f.user);
    const permissions = f.load(root+'/lib/database/d1-permissions.ts').d1Permissions(f.db);
    const admin = f.load(root+'/app/api/admin/manage/route.ts');
    const read = () => admin.GET(f.request('/api/admin/manage?resource=opportunities'));
    const triage = f.load(root+'/app/api/moderation/triage/route.ts');
    const readTriage = () => triage.GET(f.request('/api/moderation/triage'));
    assert.equal((await readTriage()).status,403);
    assert.equal(await permissions.hasPermission(f.hash,'opportunities.view','test-hiring'),false);
    f.setToken(ownerHash);
    assert.equal((await readTriage()).status,200);
    assert.equal(await permissions.hasPermission(ownerHash,'applications.view','test-hiring'),true);
    assert.equal(await permissions.hasPermission(ownerHash,'applications.review','test-hiring'),false);
    assert.equal(await permissions.hasPermission(ownerHash,'opportunities.manage','test-hiring'),false);
    assert.equal((await (await read()).json()).opportunities[0].id,opportunity);
  } finally { f.sqlite.close(); }
});

test('Nooklie Labs restricts pilot access and suggestions are curated before voting', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    const labs = f.load(root + '/app/api/labs/route.ts');
    const read = async query => (await labs.GET(f.request('/api/labs?' + query))).json();
    const post = (action, fields = {}, origin) => labs.POST(f.request('/api/labs','POST',{action,...fields},origin));
    assert.deepEqual((await read('view=state')).experiments.map(row => row.experiment), ['hidden']);
    assert.equal((await post('choose',{experiment:'studio',enabled:true})).status,403);
    assert.equal((await post('choose',{experiment:'hidden',enabled:true},'https://other.invalid')).status,403);
    assert.equal((await post('choose',{experiment:'hidden',enabled:true})).status,200);
    assert.equal((await post('feedback',{experiment:'hidden',rating:4,body:'Gostei das indicações.'})).status,200);
    assert.equal((await post('suggest',{title:'Ideia editorial',body:'Uma proposta de exemplo para leitores.'})).status,200);
    assert.deepEqual((await read('view=suggestions')).suggestions,[]);
    const [idea] = (await read('view=suggestions&scope=mine')).suggestions;
    assert.equal(idea.status,'pending');
    assert.equal((await post('vote',{id:idea.id,enabled:true})).status,404);
    assert.equal((await post('classify',{id:idea.id,status:'planned'})).status,403);
    f.setToken(peer.hash);
    assert.equal((await read('view=state')).experiments.length,4);
    assert.equal((await read('view=feedback')).reviews[0].rating,4);
    assert.equal((await read('view=suggestions&scope=queue')).suggestions[0].id,idea.id);
    assert.equal((await post('classify',{id:idea.id,status:'planned'})).status,200);
    assert.equal((await post('release',{experiment:'collection',enabled:true})).status,200);
    f.setToken(f.hash);
    for (let i=0; i<2; i++) assert.equal((await post('vote',{id:idea.id,enabled:true})).status,200);
    assert.equal((await read('view=suggestions')).suggestions[0].votes,1);
    assert.equal((await post('vote',{id:idea.id,enabled:false})).status,200);
    assert.equal((await read('view=suggestions')).suggestions[0].votes,0);
    assert.equal((await post('choose',{experiment:'collection',enabled:true})).status,200);
    assert.deepEqual((await read('view=collection')).owned.sort(),['ring','rose']);
    assert.equal((await post('appearance',{kind:'frame',enabled:true})).status,200);
    assert.equal((await read('view=collection')).frame,true);
    assert.equal((await post('appearance',{kind:'background',enabled:true})).status,403);
    f.setToken(null);
    assert.equal((await labs.GET(f.request('/api/labs'))).status,401);
  } finally {
    f.sqlite.close();
  }
});

test('Histórias Escondidas honors publication, public profiles, age rating and AI preferences', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const labs = f.load(root + '/app/api/labs/route.ts');
    const get = () => labs.GET(f.request('/api/labs?view=hidden'));
    const create = (title,rating,ai) => {
      const story = crypto.randomUUID();
      f.sqlite.prepare("INSERT INTO stories(id,author_id,title,rating,work_has_ai,story_kind) VALUES(?,?,?,?,?,'fanfic')")
        .run(story,peer.profile,title,rating,ai);
      f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published) VALUES(?,?,1,'Capítulo','Texto',1)")
        .run(crypto.randomUUID(),story);
      return story;
    };
    const expected = create('A public story','Livre',0);
    create('Adult story','18',0);
    create('AI fanfiction','Livre',1);
    f.sqlite.prepare('INSERT INTO reader_ai_filters(user_id) VALUES(?)').run(f.user);
    assert.equal((await get()).status,403);
    await labs.POST(f.request('/api/labs','POST',{action:'choose',experiment:'hidden',enabled:true}));
    assert.deepEqual((await (await get()).json()).stories.map(story => story.id),[expected]);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(peer.profile);
    assert.deepEqual((await (await get()).json()).stories,[]);
  } finally {
    f.sqlite.close();
  }
});

test('NookStudio preserves document ownership, revision conflicts and acyclic family relationships', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?),(?)').run(f.user,peer.user);
    const labs = f.load(root + '/app/api/labs/route.ts');
    const post = (data) => labs.POST(f.request('/api/labs','POST',data));
    const document = crypto.randomUUID();
    f.sqlite.prepare("INSERT INTO nookdocs_documents(id,owner_id,title) VALUES(?,?,'My story')").run(document,f.user);
    await post({action:'choose',experiment:'studio',enabled:true});
    const put = (fields) => post({action:'card',document,revision:0,body:'',...fields});
    const get = () => labs.GET(f.request('/api/labs?view=studio&document=' + document));
    assert.equal((await put({kind:'character',title:'Ana'})).status,200);
    assert.equal((await put({kind:'character',title:'Bia'})).status,200);
    const [ana,bia] = (await (await get()).json()).cards;
    assert.equal((await put({kind:'event',title:'Começo',date:'2026-02-31'})).status,400);
    const relation = {kind:'relationship',title:'Mãe de',relation:'parent',source:ana.id,target:bia.id};
    assert.equal((await put(relation)).status,200);
    assert.equal((await put({...relation,source:bia.id,target:ana.id})).status,409);
    assert.equal((await put({...relation})).status,409);
    assert.equal((await put({kind:'character',id:ana.id,revision:1,title:'Ana editada'})).status,200);
    assert.equal((await put({kind:'character',id:ana.id,revision:1,title:'Ana desatualizada'})).status,409);
    f.setToken(peer.hash);
    await post({action:'choose',experiment:'studio',enabled:true});
    assert.equal((await get()).status,404);
    assert.equal((await put({kind:'event',title:'Forbidden'})).status,409);
    f.setToken(f.hash);
    assert.equal((await post({action:'removeCard',document,id:ana.id,revision:2})).status,200);
    assert.deepEqual((await (await get()).json()).cards.map(card => card.title),['Bia']);
  } finally {
    f.sqlite.close();
  }
});

test('Correio Literário uses accepted unblocked chats, recipient consent and unlocked decorations', async () => {
  const f = fixture();
  const oldKey = process.env.CHAT_ENCRYPTION_KEY_V2;
  process.env.CHAT_ENCRYPTION_KEY_V2 = 'e'.repeat(64);
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?),(?)').run(f.user,peer.user);
    const labs = f.load(root + '/app/api/labs/route.ts');
    const post = (data) => labs.POST(f.request('/api/labs','POST',data));
    const list = async () => (await labs.GET(f.request('/api/labs?view=letters'))).json();
    const thread = crypto.randomUUID();
    f.sqlite.prepare("INSERT INTO chat_threads(id,initiator_id,recipient_id,status) VALUES(?,?,?,'accepted')")
      .run(thread,f.profile,peer.profile);
    await post({action:'choose',experiment:'letters',enabled:true});
    const letter = {action:'letter',thread,paper:'linen',seal:'cloud',envelope:'classic',body:'Uma carta privada de teste.'};
    assert.equal((await post(letter)).status,409);
    f.setToken(peer.hash);
    await post({action:'choose',experiment:'letters',enabled:true});
    assert.equal((await post({action:'receive',enabled:true})).status,200);
    f.setToken(f.hash);
    assert.deepEqual((await list()).recipients.map(item => item.id),[thread]);
    assert.equal((await post({...letter,envelope:'star'})).status,409);
    assert.equal((await post(letter)).status,200);
    assert.ok((await list()).owned.includes('star'));
    assert.ok(!f.sqlite.prepare('SELECT body_cipher FROM chat_messages').get().body_cipher.includes(letter.body));
    f.setToken(peer.hash);
    const received = (await list()).letters;
    assert.equal(received[0].body,letter.body);
    assert.equal(received[0].outgoing,0);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM user_notifications WHERE notification_type='literary_letter'").get().n,1);
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer.profile,f.profile);
    assert.deepEqual((await list()).letters,[]);
    f.setToken(f.hash);
    assert.equal((await post(letter)).status,409);
  } finally {
    if (oldKey === undefined) delete process.env.CHAT_ENCRYPTION_KEY_V2;
    else process.env.CHAT_ENCRYPTION_KEY_V2 = oldKey;
    f.sqlite.close();
  }
});

test('D1 Ouvidoria accepts a private screenshot and rejects another account', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('moderation','Moderação','moderacao')");
    const support = f.load(root + '/app/api/support/route.ts');
    const attachment = f.load(root + '/app/api/support/attachment/[id]/route.ts');
    const form = new FormData();
    form.set('category', 'bug');
    form.set('subject', 'Erro no leitor');
    form.set('details', 'A tela fechou durante a leitura.');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAd0boU0AAAAASUVORK5CYII=', 'base64');
    form.set('attachment', new File([png], 'tela.png', { type: 'image/png' }));
    const response = await support.POST(new Request('https://preview.invalid/api/support', {
      method: 'POST', headers: { origin: 'https://preview.invalid' }, body: form,
    }));
    assert.equal(response.status, 201);
    const { id } = await response.json();
    const read = () => attachment.GET(f.request('/api/support/attachment/' + id), { params: Promise.resolve({ id }) });
    assert.deepEqual(Buffer.from(await (await read()).arrayBuffer()), png);
    const [ticket] = (await (await support.GET()).json()).tickets;
    assert.equal(ticket.has_attachment, 1);
    assert.equal(ticket.is_bug_report, 1);
    f.setToken(peer.hash);
    assert.equal((await read()).status, 404);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(peer.user);
    assert.equal((await read()).status, 200);
    f.setToken(null);
    assert.equal((await read()).status, 404);
  } finally { f.sqlite.close(); }
});

test('D1 feed mentions notify one eligible recipient and respect blocks', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    const { notifyFeedMentions } = f.load(root + '/lib/database/d1-mentions.ts');
    const post = '55000000-0000-4000-8000-000000000020';
    const link = 'https://example.invalid/@http_peer';
    f.sqlite.prepare('INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,?)').run(post, f.profile, 'Post');
    await notifyFeedMentions(f.db, f.hash, link, post);
    const recipients = () => f.sqlite.prepare("SELECT user_id FROM user_notifications WHERE notification_type='nook_post_mention'").all().map(row => row.user_id);
    assert.deepEqual(recipients(), []);
    await notifyFeedMentions(f.db, f.hash, 'Olá, @HTTP_PEER e @http_peer, de @http_reader.', post);
    assert.deepEqual(recipients(), [peer.user]);
    f.sqlite.prepare('DELETE FROM user_notifications WHERE user_id=?').run(peer.user);
    f.sqlite.prepare('INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES(?,?)').run(peer.profile, f.profile);
    await notifyFeedMentions(f.db, f.hash, '@http_peer', post);
    assert.deepEqual(recipients(), []);
  } finally { f.sqlite.close(); }
});

test('D1 comments can attach a chapter image only to its own chapter', async () => {
  const f = fixture();
  try {
    const story = '55000000-0000-4000-8000-000000000030';
    const chapter = '55000000-0000-4000-8000-000000000031';
    const other = '55000000-0000-4000-8000-000000000032';
    const media = '55000000-0000-4000-8000-000000000033';
    f.sqlite.prepare("INSERT INTO stories(id,author_id,title) VALUES(?,?,'Livro')").run(story,f.profile);
    const insert = f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES(?,?,?,'Capítulo','Corpo',1,'published')");
    insert.run(chapter,story,1);
    insert.run(other,story,2);
    f.sqlite.prepare("INSERT INTO chapter_media(id,chapter_id,media_url,media_type) VALUES(?,?,?,'image')").run(media,chapter,'https://example.invalid/imagem.png');
    const route = f.load(root + '/app/api/comments/route.ts');
    const comment = chapter_id => route.POST(f.request('/api/comments','POST',{ chapter_id, chapter_media_id: media, body: 'Adorei a imagem.' }));
    assert.equal((await comment(other)).status, 404);
    const created = await comment(chapter);
    assert.equal(created.status, 201);
    assert.equal((await created.json()).comment.chapter_media_id, media);
    const list = await route.GET(f.request('/api/comments?chapter_id=' + chapter));
    assert.equal((await list.json()).comments[0].chapter_media_id, media);
  } finally { f.sqlite.close(); }
});


test('NookReads publishes every part atomically and retries without duplicates', async () => {
  const f = fixture();
  try {
    const id = '77000000-0000-4000-8000-000000000013';
    const route = f.load(root + '/app/api/nook-posts/nookreads/route.ts');
    const send = parts => route.POST(f.request('/api/nook-posts/nookreads','POST',{id,parts}));
    assert.equal((await send(['First',''])).status,400);
    assert.equal((await send(['First','Second #writing'])).status,201);
    assert.equal((await send(['First','Second #writing'])).status,200);
    const rows = f.sqlite.prepare('SELECT id,body FROM nook_posts WHERE nookread_id=? ORDER BY nookread_position').all(id);
    assert.equal(rows.length,2);
    assert.equal(rows[0].id,id);
    const feed = f.load(root + '/app/api/feed/route.ts');
    const posts = (await (await feed.GET(f.request('/api/feed'))).json()).posts;
    assert.equal(posts.length,1);
    assert.deepEqual(posts[0].nookread,[{id,position:1},{id:rows[1].id,position:2}]);
    const deletion = f.load(root + '/app/api/nook-posts/[id]/route.ts');
    assert.equal((await deletion.DELETE()).status,405);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM nook_posts WHERE nookread_id=?').get(id).n,2);
  } finally { f.sqlite.close(); }
});

test('D1 art credits are gated by verification and read back from the feed', async () => {
  const f = fixture();
  try {
    const route = f.load(root+'/app/api/nook-posts/route.ts');
    const post = () => route.POST(f.request('/api/nook-posts','POST',{body:'Arte nova',design_credit:' @artista '}));
    assert.equal((await post()).status,403);
    const verified = '5685e19f-3d1e-4551-918d-036f7fa78aee';
    const hash = 'f'.repeat(64);
    f.sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,'verified_art','pw','art-key')").run(verified);
    f.sqlite.prepare("INSERT INTO profiles(id,user_id,username,public_verification) VALUES(?,?,'verified_art',1)").run(verified,verified);
    f.sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('art-session',?,?,'2099-01-01')").run(verified,hash);
    f.setToken(hash);
    assert.equal((await post()).status,201);
    const timeline = f.load(root+'/app/api/feed/route.ts');
    const [created] = (await (await timeline.GET(f.request('/api/feed'))).json()).posts;
    assert.equal(created.design_credit,'@artista');
  } finally { f.sqlite.close(); }
});

test('D1 workspace grants audit administrator, target and action atomically', async () => {
  const f = fixture();
  try {
    const peer = addMigrationPeer(f);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('team-audit','Equipe','team-audit'); INSERT INTO team_roles(id,department_id,name) VALUES('audit-role','team-audit','Integrante');");
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id,status) VALUES('audit-member',?,'team-audit','audit-role','active')").run(peer.user);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    const route = f.load(root+'/app/api/team/access/route.ts');
    const update = granted => route.POST(f.request('/api/team/access','POST',{userId:peer.user,granted}));
    f.setToken(peer.hash);
    assert.equal((await update(true)).status,403);
    f.setToken(f.hash);
    assert.equal((await update(true)).status,200);
    assert.equal((await update(false)).status,200);
    const audit = f.sqlite.prepare("SELECT actor_user_id,subject_id,action FROM admin_audit_log WHERE subject_type='team_workspace_access' ORDER BY action").all();
    assert.deepEqual(audit.map(row=>[row.actor_user_id,row.subject_id,row.action]),[
      [f.user,peer.user,'workspace_access_granted'],
      [f.user,peer.user,'workspace_access_revoked'],
    ]);
  } finally { f.sqlite.close(); }
});

test('D1 Community can edit the current Entre Nooks question while readers can only view it', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/entre-nooks/route.ts');
    const week = async () => (await (await route.GET(f.request('/api/entre-nooks?view=week'))).json());
    const original = await week();
    const save = (date, question) => route.POST(f.request('/api/entre-nooks','POST',{
      action:'weeklyQuestion',week:date,question,
    }));
    assert.equal(original.canManage,false);
    assert.equal((await save(original.monday,'Qual leitura você indica?')).status,403);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('week-community','Comunidade','comunidade'); INSERT INTO team_roles(id,department_id,name) VALUES('week-role','week-community','Comunidade');");
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id,status) VALUES('week-member',?,'week-community','week-role','active')").run(f.user);
    assert.equal((await week()).canManage,true);
    assert.equal((await save('1900-01-01','Semana antiga')).status,409);
    assert.equal((await save(original.monday,'Qual leitura você indica?')).status,200);
    const peer = addMigrationPeer(f);
    f.setToken(peer.hash);
    const updated = await week();
    assert.equal(updated.canManage,false);
    assert.equal(updated.question,'Qual leitura você indica?');
    assert.deepEqual(updated.messages,original.messages);
    assert.equal(f.sqlite.prepare('SELECT updated_by FROM entre_nooks_weekly_questions').get().updated_by,f.user);
  } finally { f.sqlite.close(); }
});


test('D1 active Community members create public challenges from Entre Nooks', async () => {
  const f = fixture();
  try {
    const route = f.load(root + '/app/api/writing-challenges/route.ts');
    const path = '/api/writing-challenges';
    const list = async () => (await (await route.GET(f.request(path))).json());
    const create = () => route.POST(f.request(path,'POST',{action:'create',kind:'weekly',genre:'free',
      title:'Escrita da semana',prompt:'Escreva uma cena curta.',registration:'2098-01-01T12:00',due:'2098-01-08T12:00'}));
    assert.equal((await list()).organize,false);
    assert.equal((await create()).status,403);
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('challenge-community','Comunidade','comunidade'); INSERT INTO team_roles(id,department_id,name) VALUES('challenge-role','challenge-community','Comunidade');");
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id,status) VALUES('challenge-member',?,'challenge-community','challenge-role','active')").run(f.user);
    assert.equal((await list()).organize,true);
    assert.equal((await create()).status,201);
    f.sqlite.exec("UPDATE team_roles SET status='archived' WHERE id='challenge-role'");
    assert.equal((await list()).organize,false);
    assert.equal((await create()).status,403);
  } finally { f.sqlite.close(); }
});

test('D1 staff removal of a reported post hides it and preserves the audit record', async () => {
  const f = fixture();
  try {
    const reviewer = addMigrationPeer(f);
    const post = '11000000-0000-4000-8000-000000000092';
    f.sqlite.exec("INSERT INTO departments(id,name,slug) VALUES('mod-post','Moderação','moderacao')");
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(reviewer.user);
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,'Publicação de teste')").run(post,f.profile);
    const report = f.load(root+'/app/api/reports/route.ts');
    const reports = f.load(root+'/app/api/admin/reports/route.ts');
    const feed = f.load(root+'/app/api/feed/route.ts');
    f.setToken(reviewer.hash);
    const filed = await report.POST(f.request('/api/reports','POST',{content_type:'post',content_id:post,reason:'safety'}));
    assert.equal(filed.status,201);
    const reportId = f.sqlite.prepare('SELECT id FROM moderation_reports WHERE content_id=?').get(post).id;
    const review = () => reports.PATCH(f.request('/api/admin/reports','PATCH',{
      id:reportId,status:'resolved',content_action:'hide',notes:'Violação confirmada pela moderação.',confirm:true,
    }));
    f.setToken(f.hash);
    assert.equal((await review()).status,403);
    f.setToken(reviewer.hash);
    assert.equal((await review()).status,200);
    assert.ok(f.sqlite.prepare('SELECT moderation_hidden_at FROM nook_posts WHERE id=?').get(post).moderation_hidden_at);
    const timeline = await (await feed.GET(f.request('/api/feed'))).json();
    assert.ok(!timeline.posts.some(row => row.id === post));
    const audit = f.sqlite.prepare("SELECT actor_user_id,details FROM admin_audit_log WHERE subject_id=? AND action='moderation.report.resolved'").get(reportId);
    assert.equal(audit.actor_user_id,reviewer.user);
    assert.equal(JSON.parse(audit.details).content_action,'hide');
  } finally { f.sqlite.close(); }
});

test('NookCare lets moderators manage settings and records the actor without granting escalated access', async () => {
  const f = fixture();
  try {
    f.sqlite.exec(`
      INSERT INTO departments(id,name,slug) VALUES('care-mod','Moderação','moderacao');
      INSERT INTO team_roles(id,department_id,name) VALUES('care-role','care-mod','Moderador');
      INSERT INTO permissions(code,name) VALUES('moderation.view','Consultar moderação'),('moderation.manage','Gerenciar moderação');
      INSERT INTO team_role_permissions(role_id,permission_code) VALUES('care-role','moderation.view');
    `);
    f.sqlite.prepare("INSERT INTO team_memberships(id,user_id,department_id,role_id) VALUES('care-member',?,'care-mod','care-role')").run(f.user);
    const route = f.load(root + '/app/api/moderation/nookcare/route.ts');
    const url = '/api/moderation/nookcare';
    const save = () => route.PATCH(f.request(url,'PATCH',{
      type:'settings', enabled:true, sensitivity:'high', expressions:['Expressão de teste'], spaces:['feed'], revision:0,
    }));
    assert.equal((await (await route.GET(f.request(url))).json()).settings,null);
    assert.equal((await save()).status,403);

    f.sqlite.exec("INSERT INTO team_role_permissions(role_id,permission_code) VALUES('care-role','moderation.manage');");
    const overview = await (await route.GET(f.request(url))).json();
    assert.equal(overview.access.can_configure,1);
    assert.equal(overview.access.can_escalated,0);
    assert.equal(overview.settings.revision,0);
    assert.equal((await save()).status,200);
    assert.equal((await save()).status,409);
    const updated = await (await route.GET(f.request(url))).json();
    assert.equal(updated.settings.revision,1);
    assert.deepEqual(updated.settings.expressions,['Expressão de teste']);
    const audit = f.sqlite.prepare("SELECT actor_user_id FROM admin_audit_log WHERE action='nookcare.settings'").all();
    assert.deepEqual(audit.map(row => row.actor_user_id),[f.user]);

    f.sqlite.exec("UPDATE team_memberships SET status='removed', removed_at=datetime('now') WHERE id='care-member';");
    assert.equal((await route.GET(f.request(url))).status,403);
    assert.equal((await save()).status,403);
  } finally {
    f.sqlite.close();
  }
});

test('NookCare validates direct public writes and releases retained attachments only after an authorized decision', async () => {
  const f = fixture();
  const previous = process.env.NOOKLIE_NOOKCARE;
  process.env.NOOKLIE_NOOKCARE = '1';
  try {
    f.sqlite.exec("UPDATE nookcare_settings SET enabled=1; INSERT OR IGNORE INTO departments(id,name,slug) VALUES('nookcare-dept','Moderação','moderacao');");
    const posts = f.load(root + '/app/api/nook-posts/route.ts');
    const attachments = f.load(root + '/app/api/nook-posts/attachments/route.ts');
    const comments = f.load(root + '/app/api/nook-comments/route.ts');
    const moderation = f.load(root + '/app/api/moderation/nookcare/route.ts');
    const edits = f.load(root + '/app/api/nook-posts/[id]/route.ts');
    const media = f.load(root + '/app/api/content-media/route.ts');
    const quotes = f.load(root + '/app/api/nook-posts/reposts/route.ts');
    const pub = (body, token = '') => posts.POST(new Request('https://preview.invalid/api/nook-posts', {
      method:'POST',headers:{origin:'https://preview.invalid','x-nookcare-confirm':token},
      body:JSON.stringify({body}),
    }));
    const normal = await pub('Terminei o capítulo!');
    assert.equal(normal.status,201);
    const postId = (await normal.json()).post.id;
    const warning = await pub('Você é uma idiota.','forged');
    assert.equal(warning.status,409);
    assert.equal((await pub('Você é uma idiota.',(await warning.json()).token)).status,201);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM nookcare_cases WHERE status='flagged'").get().n,1);

    const reply = await comments.POST(f.request('/api/nook-comments','POST',{ post_id:postId,content:'Vou te matar.' }));
    assert.equal(reply.status,409);
    const quote = await quotes.POST(f.request('/api/nook-posts/reposts','POST',{ post_id:postId,comment:'Vou te matar.' }));
    assert.equal(quote.status,409);
    const edit = await edits.PATCH(f.request('/api/nook-posts/'+postId,'PATCH',{body:'Vou te matar.'}),{params:Promise.resolve({id:postId})});
    assert.equal(edit.status,409);
    assert.equal(f.sqlite.prepare('SELECT body FROM nook_posts WHERE id=?').get(postId).body,'Terminei o capítulo!');

    const sendImage = (token = '') => {
      const form = new FormData();
      form.set('body','Vou te matar.');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0UAAAAASUVORK5CYII=','base64');
      form.append('files',new File([png,Buffer.alloc(4 * 1024 * 1024)],'image.png',{ type:'image/png' }));
      return attachments.POST(new Request('https://preview.invalid/api/nook-posts/attachments?images=1',{
        method:'POST',headers:{origin:'https://preview.invalid','x-nookcare-confirm':token},body:form,
      }));
    };
    const challenge = await sendImage();
    assert.equal(challenge.status,409);
    assert.equal(f.objects.size,0);
    const challengeToken = (await challenge.json()).token;
    assert.equal((await sendImage(challengeToken)).status,202);
    assert.equal((await sendImage(challengeToken)).status,202);
    assert.equal(f.objects.size,1);
    assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM nook_posts WHERE body='Vou te matar.'").get().n,0);
    const item = f.sqlite.prepare("SELECT id,content_id,payload FROM nookcare_cases WHERE status='pending'").get();
    const url = JSON.parse(item.payload).input.media[0].media_url;
    assert.equal((await media.GET(f.request(url))).status,404);
    const decision = (origin = 'https://preview.invalid') => f.request('/api/moderation/nookcare','PATCH',{
      id:item.id,decision:'approve',reason:'Contexto verificado pela equipe.',
    },origin);
    assert.equal((await moderation.GET(f.request('/api/moderation/nookcare'))).status,403);
    assert.equal((await moderation.PATCH(decision())).status,403);
    f.sqlite.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(f.user);
    assert.equal((await moderation.PATCH(decision('https://foreign.invalid'))).status,403);
    assert.equal((await moderation.GET(f.request('/api/moderation/nookcare?case='+item.id+'&attachment=0'))).status,200);
    assert.equal((await moderation.PATCH(decision())).status,200);
    assert.equal((await media.GET(f.request(url))).status,200);
    assert.equal(f.sqlite.prepare('SELECT body FROM nook_posts WHERE id=?').get(item.content_id).body,'Vou te matar.');
  } finally {
    if (previous === undefined) delete process.env.NOOKLIE_NOOKCARE;
    else process.env.NOOKLIE_NOOKCARE = previous;
    f.sqlite.close();
  }
});

test('D1 feed counts visible simple nookladas and quotes independently', async () => {
  const f=fixture();
  try {
    const peer=addMigrationPeer(f);
    const post='11000000-0000-4000-8000-000000000071';
    const quote='11000000-0000-4000-8000-000000000072';
    const simple='11000000-0000-4000-8000-000000000073';
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body) VALUES(?,?,'Post')").run(post,f.profile);
    f.sqlite.prepare("INSERT INTO nook_posts(id,user_id,body,quote_post_id) VALUES(?,?,'Quote',?)").run(quote,peer.profile,post);
    f.sqlite.prepare('INSERT INTO nook_reposts(id,user_id,post_id) VALUES(?,?,?)').run(simple,peer.profile,post);
    const {readD1Feed}=f.load(root+'/lib/database/d1-feed-read.ts');
    const counts=async()=>{
      const {posts:[row]}=await readD1Feed(f.db,f.hash,false,'',null,1,undefined,post);
      return [row.reposts_count,row.quotes_count,row.viewer_reposted];
    };
    const { d1PublicProfile } = f.load(root+'/lib/database/d1-public-profile.ts');
    const profilePost = async hash => (await d1PublicProfile(f.db,hash,'http_reader')).posts[0];
    f.sqlite.prepare('INSERT INTO nook_post_reactions(id,post_id,user_id,emoji) VALUES(?,?,?,?)')
      .run('profile-heart',post,peer.profile,'❤️');
    f.sqlite.prepare('INSERT INTO nook_saved_posts(id,user_id,post_id) VALUES(?,?,?)').run('profile-save',peer.profile,post);
    const own = await profilePost(f.hash);
    assert.deepEqual(own.reaction_counts,{'❤️':1});
    assert.equal(own.saved,false);
    assert.deepEqual(own.user_reactions,[]);
    const viewer = await profilePost(peer.hash);
    assert.deepEqual(viewer.user_reactions,['❤️']);
    assert.equal(viewer.saved,true);
    assert.equal(viewer.viewer_reposted,true);
    assert.deepEqual([own.reposts_count,own.quotes_count],[1,1]);
    assert.deepEqual(await counts(),[1,1,false]);
    f.sqlite.prepare('UPDATE profiles SET reposts_private=1 WHERE id=?').run(peer.profile);
    assert.deepEqual(await counts(),[0,0,false]);
    const privateCounts = await profilePost(f.hash);
    assert.deepEqual([privateCounts.reposts_count,privateCounts.quotes_count],[0,0]);
    const ownPrivateCounts = await profilePost(peer.hash);
    assert.deepEqual([ownPrivateCounts.reposts_count,ownPrivateCounts.quotes_count],[1,1]);
    f.sqlite.prepare('UPDATE profiles SET reposts_private=0 WHERE id=?').run(peer.profile);
    f.sqlite.prepare('DELETE FROM nook_reposts WHERE id=?').run(simple);
    assert.deepEqual(await counts(),[0,1,false]);
    f.sqlite.prepare('INSERT INTO nook_reposts(id,user_id,post_id) VALUES(?,?,?)').run(simple,f.profile,post);
    assert.deepEqual(await counts(),[1,1,true]);
  } finally { f.sqlite.close(); }
});

test('Amigo Oculto badge follows the published event entry on covers and profiles', async () => {
  const f = fixture();
  try {
    const { christmasEventId, secretSantaEventId } = f.load(root+'/lib/discovery/christmas-badge.ts');
    const event = f.sqlite.prepare("INSERT INTO story_events(id,title,description,starts_at,ends_at,created_by,revision) VALUES(?,?,'Evento','2026-01-01','2099-01-01',?,'initial')");
    event.run(christmasEventId,'Natal',f.user);
    event.run(secretSantaEventId,'Amigo Oculto',f.user);
    const ids = Array.from({length:4}, () => crypto.randomUUID());
    const [gift, christmas, both, scheduled] = ids;
    for (const id of ids) {
      f.sqlite.prepare("INSERT INTO stories(id,author_id,title,release_at) VALUES(?,?,'Amigo Oculto',?)").run(id,f.profile,id === scheduled ? '2099-01-01' : null);
      f.sqlite.prepare("INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status) VALUES(?,?,1,'Um','Texto',1,'published')").run(crypto.randomUUID(),id);
    }
    const enter = f.sqlite.prepare('INSERT INTO story_event_entries(event_id,story_id) VALUES(?,?)');
    for (const id of [gift,both,scheduled]) enter.run(secretSantaEventId,id);
    for (const id of [christmas,both]) enter.run(christmasEventId,id);
    const route = f.load(root+'/app/api/events/christmas-participants/route.ts');
    const list = async () => (await route.GET(f.request('/api/events/christmas-participants?badges=all'))).json();
    const profile = f.load(root+'/lib/database/d1-public-profile.ts');
    const cards = async () => (await profile.d1PublicProfile(f.db,null,'http_reader')).stories;
    const details = f.load(root+'/lib/database/d1-story-details.ts');
    const detail = async id => (await details.d1StoryDetails(f.db,f.hash,id,false)).story.badges;
    assert.deepEqual((await list()).secretSantaIds.sort(),[gift,both].sort());
    assert.deepEqual((await cards()).filter(s=>s.badges.secretSanta).map(s=>s.id).sort(),[gift,both].sort());
    assert.deepEqual(await detail(both),{christmas:'default',secretSanta:true});
    assert.deepEqual(await detail(christmas),{christmas:'default',secretSanta:false});
    assert.equal((await detail(scheduled)).secretSanta,false);
    f.sqlite.prepare('DELETE FROM story_event_entries WHERE event_id=? AND story_id=?').run(secretSantaEventId,gift);
    assert.equal((await detail(gift)).secretSanta,false);
    f.sqlite.prepare('UPDATE profiles SET is_private=1 WHERE id=?').run(f.profile);
    assert.deepEqual((await list()).secretSantaIds,[]);
    assert.deepEqual(await cards(),[]);
  } finally { f.sqlite.close(); }
});
