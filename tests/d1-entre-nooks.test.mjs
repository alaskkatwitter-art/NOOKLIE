import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { monthlyWindow, weeklyQuestion, noteMessage, readCommunityCard, thanksMessage } from '../lib/community/entre-nooks.ts';
import { registerHooks } from 'node:module';
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === '../community/entre-nooks' ? specifier + '.ts' : specifier, context);
  },
});
const { entreNooks } = await import('../lib/database/d1-entre-nooks.ts');
hooks.deregister();

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  const files = [
    '0001_auth_foundation','0002_profiles_social_permissions','0003_books_reading','0004_comments_reader_beta',
    '0005_feed_events','0006_notification_import_guard','0011_remaining_tables','0016_nookview_services',
    '0029_reading_and_support','0031_entre_nooks','0032_story_cover_orientation','0072_entre_nooks_weekly_questions',
  ];
  for (const file of files) sqlite.exec(readFileSync(new URL(`../d1/migrations/${file}.sql`,import.meta.url),'utf8'));
  const db = {
    prepare(sql) {
      let args = [];
      function query(method) {
        const statement = sqlite.prepare(sql);
        const named = {};
        for (const [parameter] of sql.matchAll(/\?\d+/g)) named[parameter] = args[Number(parameter.slice(1))-1];
        return statement[method](...(Object.keys(named).length ? [named] : args));
      }
      return {
        bind(...values) { args = values;return this; },
        async all() { return {success:true,results:query('all')}; },
        async first() { return query('get') ?? null; },
        async run() { return {success:true,meta:query('run')}; },
      };
    },
    async batch(statements) {
      const result = [];
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) result.push(await statement.run());
        sqlite.exec('COMMIT');
      } catch (error) { sqlite.exec('ROLLBACK');throw error; }
      return result;
    },
  };
  return {sqlite,db};
}

test('Entre Nooks respects chapter and profile visibility, membership, and public favorites', async () => {
  const {sqlite,db}=fixture();
  try {
    const hash = user => user.repeat(64);
    for (const user of ['a','b','c']) {
      sqlite.prepare('INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,?,?)')
        .run(user,'user_'+user,'password','key_'+user);
      sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run('p'+user,user,'user_'+user);
      sqlite.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)')
        .run('s'+user,user,hash(user),'2099-01-01');
    }
    const a=entreNooks(db,hash('a')), b=entreNooks(db,hash('b')), c=entreNooks(db,hash('c'));
    sqlite.exec(`
      INSERT INTO stories (id,author_id,title) VALUES ('story','pa','Story'),('second','pc','Second');
      INSERT INTO chapters (id,story_id,chapter_number,title,body,published,publication_status)
        VALUES ('chapter','story',1,'Chapter','Text',1,'published'),('draft','story',2,'Draft','Text',0,'draft'),
               ('other','second',1,'Other','Text',1,'published');
      INSERT INTO comments (id,chapter_id,user_id,body) VALUES ('comment','chapter','pb','Gostei muito.');
      INSERT INTO nookview_entries (id,profile_id,story_id,reading_status,favorite,is_public)
        VALUES ('a','pa','story','read',1,0),('b','pb','story','read',1,1),('c','pc','story','read',1,0);
      INSERT INTO story_daily_engagement (story_id,reader_id,read) VALUES ('story','pb',1);
    `);
    const month=monthlyWindow(null);
    const recap=await a.monthly(month);
    assert.equal(recap.stats.chapters,1);
    assert.equal(recap.thanks[0].person.username,'user_b');
    assert.equal(recap.circle[0].reason,'Comentou em um capítulo seu');
    assert.equal((await b.monthly(month)).stats.stories,1);
    assert.equal((await c.monthly(month)).stats.stories,0);
    assert.deepEqual((await a.common()).map(item=>item.username),['user_b']);
    assert.deepEqual((await a.stories('Story',true)).map(item=>item.id),['story']);
    assert.equal(await b.create('review','Review','Original feedback','story',60),null);
    assert.ok(await a.create('review','Review','Original feedback','story',60));
    const club=await a.create('club','Read together','','story',60);
    assert.ok(club);
    assert.equal((await a.room(club,null)).room.owner,1);
    await a.join(club,false);
    assert.equal((await a.room(club,null)).room.joined,1);
    assert.equal(await b.say(club,'Requires joining','chapter',null),false);
    await b.join(club,true);
    assert.equal(await b.say(club,'Spoiler!','chapter',null),true);
    assert.equal(await b.say(club,'Wrong chapter','other',null),false);
    assert.equal(await b.say(club,'Unpublished','draft',null),false);
    assert.equal((await a.room(club,null)).messages.length,0);
    assert.equal((await a.room(club,'chapter')).messages[0].body,'Spoiler!');
    assert.equal(await a.say(null,'Answer',null,null),true);
    const answer=(await b.week()).messages[0];
    assert.equal(await b.say(null,'Reply',null,answer.id),true);
    assert.equal((await a.week()).messages.find(m=>m.body==='Reply').reply_username,'user_a');
    sqlite.exec("INSERT INTO chat_blocks (blocker_id,blocked_id) VALUES ('pa','pb')");
    assert.equal(await b.room(club,null),null);
    assert.equal((await a.common()).length,0);
    assert.equal((await a.monthly(month)).circle.length,0);
    assert.equal((await a.room(club,'chapter')).messages.length,0);
  } finally { sqlite.close(); }
});

test('Entre Nooks computes Brasília month and week boundaries and card consent', () => {
  assert.equal(monthlyWindow(null,Date.parse('2026-12-01T02:59:00Z')).key,'2026-11');
  assert.equal(monthlyWindow(null,Date.parse('2026-12-01T03:00:00Z')).key,'2026-12');
  assert.equal(weeklyQuestion(Date.parse('2026-11-30T02:59:00Z')).monday,'2026-11-23');
  assert.equal(weeklyQuestion(Date.parse('2026-11-30T03:00:00Z')).monday,'2026-11-30');
  const id='12345678-1234-1234-1234-123456789abc';
  assert.equal(readCommunityCard(noteMessage(id,'Para você')).story,id);
  assert.equal(readCommunityCard(thanksMessage('Obrigada',false)).share,false);
  assert.equal(readCommunityCard(thanksMessage('Obrigada',true)).share,true);
});
