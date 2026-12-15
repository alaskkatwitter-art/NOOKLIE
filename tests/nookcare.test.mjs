import assert from 'node:assert/strict';
import { readdirSync,readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { classify } from '../lib/nookcare/classifier.ts';
import { checkCare, holdCare, readCareWrite, writeCare } from '../lib/nookcare/server.ts';
import { decideCase, staffAccess } from '../lib/nookcare/moderation.ts';
import { d1Feed } from '../lib/database/d1-feed.ts';

const examples = [
  [0,'Curti o capítulo! Bora ler a continuação?', 'comum'],
  [0,'Égua, bah, esse livro é foda!', 'gíria e regionalismo'],
  [0,'Porra, que final bom!', 'palavrão informal'],
  [0,'No capítulo a personagem disse “vou te matar” e o narrador comentou a ameaça.','citação'],
  [0,'Na aula discutimos o significado do termo “idiota”.','discussão educativa'],
  [0,'Vou te matar de rir com esse meme.','expressão figurada'],
  [0,'Não vou te matar.','negação'],
  [1,'Merda, porra, caralho!', 'vulgaridade excessiva'],
  [2,'Você é uma inútil. Cala a boca.', 'humilhação direcionada'],
  [2,'v0cê é i.d.i.0.t.@!', 'substituições e pontuação'],
  [2,'v o c ê é i d i o t a!', 'espaços'],
  [2,'Eu sei onde você mora.', 'assédio'],
  [2,'Você e uma sapatona.', 'discriminação direcionada'],
  [2,'Chupa meu pau, vc.', 'linguagem sexual explícita'],
  [3,'Eu vou te m4tar.', 'ameaça'],
  [3,'Matem todos os gays.', 'violência discriminatória'],
];
for (const [level,text,description] of examples) test('classifica ' + description,() => assert.equal(classify(text).level,level));

test('sensibilidade e expressões usam limites de palavra e contexto', () => {
  assert.equal(classify('Merda, porra','low').level,0);
  assert.equal(classify('Merda, porra','high').level,1);
  assert.equal(classify('Você é um palhaço','balanced',['palhaço']).level,2);
  assert.equal(classify('O palhaço entrou','balanced',['palhaçada']).level,0);
});

const author = 'a'.repeat(64);
const admin = 'b'.repeat(64);
const reader = 'c'.repeat(64);
async function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const migrations = new URL('../d1/migrations/',import.meta.url);
  for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file,migrations),'utf8'));
  }
  sqlite.exec("PRAGMA foreign_keys=ON; INSERT INTO departments(id,name,slug) VALUES('dept','Moderação','moderacao');");
  for (const [name,hash] of [['author',author],['admin',admin],['reader',reader]]) {
    sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)')
      .run(name,name,'password-'+name,'recovery-'+name);
    sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(name,name,name);
    sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').run(name,name,hash,'2099-01-01');
  }
  sqlite.exec("INSERT INTO platform_admins(user_id) VALUES('admin'); INSERT INTO nook_posts(id,user_id,body) VALUES('original','reader','Antes');");
  const db = {
    prepare(sql) {
      let params = [];
      const statement = sqlite.prepare(sql);
      return {
        bind(...values) {
          params = /\?1\b/.test(sql) ? [Object.fromEntries(values.map((value,index) => ['?' + (index + 1),value]))] : values;
          return this;
        },
        async all() { return { success: true, results: statement.all(...params) }; },
        async first() { return statement.get(...params) ?? null; },
        async run() {
          if (/\bRETURNING\b/i.test(sql)) {
            const results = statement.all(...params);
            return { success:true,meta:{changes:results.length},results };
          }
          return { success:true,meta:statement.run(...params) };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = [];
        for (const statement of statements) result.push(await statement.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  process.env.NOOKLIE_NOOKCARE = '1';
  return { db,sqlite };
}

const request = (token = '', nonce = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') => new Request('https://local.test', {
  method: 'POST', headers: { 'x-nookcare-attempt': nonce, 'x-nookcare-confirm': token },
});
async function confirmed(db,text,surface = 'feed',target = null) {
  const first = await checkCare(db,request(), 'author',surface,text,target);
  assert.equal(first.response.status,409);
  assert.ok(!JSON.stringify(await first.response.clone().json()).includes(text));
  const { token } = await first.response.json();
  const result = await checkCare(db,request(token),'author',surface,text,target);
  assert.ok(result.care);
  return { ...result, token };
}

test('flag off, espaços ativos e abandono sem persistência', async t => {
  const { db,sqlite } = await fixture(t);
  assert.deepEqual(await checkCare(db,request(),'author','feed','Vou te matar.'),{});
  sqlite.exec(`UPDATE nookcare_settings SET enabled=1,surfaces='["comments"]'`);
  assert.deepEqual(await checkCare(db,request(),'author','feed','Vou te matar.'),{});
  const challenge = await checkCare(db,request('forged'),'author','comments','Vou te matar.');
  assert.equal(challenge.response.status,409);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM nookcare_cases').get().n,0);
  const token = (await challenge.response.json()).token;
  assert.equal((await checkCare(db,request(token),'author','comments','Vamos te socar.')).response.status,409);
});

test('nível 2 publica e registra um caso na mesma transação, inclusive em tentativas repetidas', async t => {
  const { db,sqlite } = await fixture(t);
  sqlite.exec('UPDATE nookcare_settings SET enabled=1');
  const text = 'Você é uma idiota.';
  const { care,token } = await confirmed(db,text);
  const input = { body:text,origin:'feed',image:null,story:null,news:null,tags:[] };
  const feed = d1Feed(db);
  assert.equal((await readCareWrite(db,care,'post','flagged',feed.preparePublication(author,'flagged',input))).id,'flagged');
  await assert.rejects(() => writeCare(db,care,'post','duplicate',feed.preparePublication(author,'duplicate',input)),/UNIQUE/);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM nook_posts WHERE id='duplicate'").get().n,0);
  assert.equal((await checkCare(db,request(token),'author','feed',text)).response.status,202);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM nookcare_cases').get().n,1);
  assert.equal(sqlite.prepare("SELECT total FROM nookcare_metrics WHERE event='flagged'").get().total,1);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM moderation_reprimands').get().n,0);
});

test('nível 3 mantém texto e anexos fora do feed até aprovação com auditoria', async t => {
  const { db,sqlite } = await fixture(t);
  sqlite.exec('UPDATE nookcare_settings SET enabled=1');
  const text = 'Vou te matar.';
  const { care } = await confirmed(db,text,'quotes','original');
  const image = '/api/content-media?bucket=nook-media&path=d1-feed%2Fauthor%2Ftest.png';
  const draft = { kind:'post',input:{ body:text,origin:'feed',image:null,story:null,news:null,tags:[],quote:'original',
    media:[{media_url:image,media_type:'image'}],ownedMedia:['d1-feed/author/test.png'] } };
  assert.equal((await holdCare(db,care,'post','held',draft)).stored,true);
  assert.equal((await holdCare(db,care,'post','held-again',draft)).stored,false);
  assert.equal(await d1Feed(db).post(reader,'held'),null);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM nook_post_media').get().n,0);
  assert.equal(await staffAccess(db,reader),null);
  assert.equal(await decideCase(db,reader,care.id,'approve','Motivo de teste.'),null);
  assert.ok(await decideCase(db,admin,care.id,'escalate','Encaminhado para análise.'));
  assert.ok(await decideCase(db,admin,care.id,'false_positive','A equipe verificou o contexto.'));
  assert.equal((await d1Feed(db).post(reader,'held')).body,text);
  assert.equal(sqlite.prepare('SELECT media_url FROM nook_post_media WHERE post_id=?').get('held').media_url,image);
  assert.equal(sqlite.prepare('SELECT payload FROM nookcare_cases').get().payload,null);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE subject_type='nookcare_case'").get().n,2);
  assert.equal(sqlite.prepare("SELECT total FROM nookcare_metrics WHERE event='false_positive'").get().total,1);
});

test('resposta retida, edição concorrente e liberação sem sessão do autor', async t => {
  const { db,sqlite } = await fixture(t);
  sqlite.exec("UPDATE nookcare_settings SET enabled=1; INSERT INTO nook_comments(id,post_id,author_id,content) VALUES('parent','original','reader','Oi');");
  const text = 'Vou te matar.';
  const reply = await confirmed(db,text,'replies','parent');
  await holdCare(db,reply.care,'comment','held-reply',{ kind:'comment',post:'original',parent:'parent',text,image:null });
  const current = await d1Feed(db).comments(reader,'original');
  assert.equal(current.length,1);
  sqlite.exec("DELETE FROM auth_sessions WHERE user_id='author'");
  assert.ok(await decideCase(db,admin,reply.care.id,'approve','Contexto verificado.'));
  assert.equal((await d1Feed(db).comments(reader,'original')).length,2);
  sqlite.exec("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES('author','author','" + author + "','2099-01-01')");
  const edit = await confirmed(db,'Vou te socar.','edits','held-reply');
  await holdCare(db,edit.care,'comment','held-reply',{ kind:'editComment',text:'Vou te socar.',version:'versão antiga' });
  assert.equal(await decideCase(db,admin,edit.care.id,'approve','Tentativa de aprovar edição desatualizada.'),null);
  assert.equal(sqlite.prepare('SELECT status FROM nookcare_cases WHERE id=?').get(edit.care.id).status,'pending');
});
