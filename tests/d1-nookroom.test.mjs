import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { monthlyWindow } from '../lib/community/entre-nooks.ts';
import { defaultDecor, nookroomLoginDestination, validDecoration } from '../lib/community/nookroom.ts';
import { d1Auth } from '../lib/database/d1-auth.ts';
import { d1Nookroom } from '../lib/database/d1-nookroom.ts';

async function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const migrations = new URL('../d1/migrations/', import.meta.url);
  for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  sqlite.exec('PRAGMA foreign_keys=ON');
  const db = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      let params = [];
      return {
        bind(...values) {
          params = /\?1\b/.test(sql) ? [Object.fromEntries(values.map((value, index) => ['?' + (index + 1), value]))] : values;
          return this;
        },
        async first() { return statement.get(...params) ?? null; },
        async all() { return { success: true, results: statement.all(...params) }; },
        async run() { return { success: true, meta: statement.run(...params) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const auth = d1Auth(db);
  async function account(id, hash) {
    await auth.register(id, id, 'password-' + id, 'recovery-' + id, null);
    await auth.createSession(id + '-session', id, hash, new Date(Date.now() + 86400000).toISOString());
    const room = await d1Nookroom(db, hash);
    assert.ok(room);
    return room;
  }
  const owner = await account('owner', 'a'.repeat(64));
  const guest = await account('guest', 'b'.repeat(64));
  return { sqlite, owner, guest };
}

test('NookRoom counts real activities, grants once per month, and keeps decoration account-scoped', async t => {
  const { sqlite, owner, guest } = await fixture(t);
  const month = monthlyWindow(null);
  const initial = await owner.state();
  assert.deepEqual(initial.decor, defaultDecor);
  assert.equal(await owner.claim('read', month.key), false);
  assert.equal(validDecoration({ ...defaultDecor, wall: 'moon' }, initial), false);
  assert.equal(validDecoration({ ...defaultDecor, rug: 'cloud' }, initial), false);
  const legacy = { wall: 'dusk', rug: 'berry', lamp: 'cream', plant: 'sprout' };
  sqlite.prepare("UPDATE nookrooms SET decor=? WHERE owner_id='owner'").run(JSON.stringify(legacy));
  assert.deepEqual((await owner.state()).decor, { ...defaultDecor, ...legacy });

  const story = sqlite.prepare('INSERT INTO stories(id,author_id,title) VALUES(?,?,?)');
  const chapter = sqlite.prepare(`INSERT INTO chapters(id,story_id,chapter_number,title,body,published,publication_status,original_published_at)
    VALUES(?,?,1,'Capítulo','Texto',1,'published',?)`);
  const reading = sqlite.prepare('INSERT INTO story_daily_engagement(story_id,reader_id,activity_day,viewed,read) VALUES(?,\'owner\',?,1,1)');
  sqlite.exec("INSERT INTO reading_lists(id,user_id,name) VALUES('list','owner','Para ler'),('list-2','owner','Favoritos')");
  const save = sqlite.prepare('INSERT INTO reading_list_items(id,list_id,story_id,added_at,position) VALUES(?,?,?,?,?)');
  for (const id of ['a', 'b', 'c']) {
    story.run(id, 'guest', id);
    chapter.run('chapter-' + id, id, month.start);
    reading.run(id, month.startDay);
  }
  reading.run('a', new Date(Date.parse(month.start) + 86400000).toISOString().slice(0, 10));
  save.run('saved-a', 'list', 'a', month.start, 0);
  save.run('duplicate-a', 'list-2', 'a', month.start, 0);
  assert.equal((await owner.state()).progress.save, 1);
  save.run('saved-b', 'list', 'b', month.start, 1);
  story.run('own', 'owner', 'Das minhas histórias');
  chapter.run('own-chapter', 'own', month.start);
  reading.run('own', month.startDay);

  assert.deepEqual({ ...(await owner.state()).progress }, { read: 3, save: 2, write: 1, invite: 0, reading_days: 2, votes: 0 });
  const vote = sqlite.prepare("INSERT INTO chapter_likes(chapter_id,user_id,created_at) VALUES(?,'owner',?)");
  for (const id of ['chapter-a', 'chapter-b', 'own-chapter']) vote.run(id, month.start);
  assert.equal((await owner.state()).progress.votes, 2);
  assert.equal(await owner.claim('votes', month.key), false);
  vote.run('chapter-c', month.start);
  assert.equal(await owner.claim('read', '2000-01'), false);
  assert.deepEqual(await Promise.all([owner.claim('read', month.key), owner.claim('read', month.key)]), [true, true]);
  assert.equal(await owner.claim('save', month.key), true);
  const rewarded = await owner.state();
  assert.deepEqual(rewarded.claimed, ['read', 'save']);
  assert.deepEqual(rewarded.keepsakes, [month.key]);
  assert.equal(rewarded.rescueCount, 2);
  assert.equal(validDecoration({ ...defaultDecor, wall: 'midnight' }, rewarded), false);
  const decorated = { ...defaultDecor, wall: 'moon', rug: 'cloud', skin: 'ebony', hair: 'braids', outfit: 'stargazer' };
  assert.equal(validDecoration(decorated, rewarded), true);
  assert.equal(await owner.save(decorated, rewarded.revision), true);
  assert.equal(await owner.save(defaultDecor, rewarded.revision), false);
  assert.equal(await owner.claim('votes', month.key), true);
  assert.deepEqual((await owner.state()).decor, decorated);
  assert.deepEqual((await guest.state()).decor, defaultDecor);
});

test('NookRoom invitations exclude the owner, blocked profiles and duplicate visits', async t => {
  const { sqlite, owner, guest } = await fixture(t);
  const { invitation, month } = await owner.state();
  await owner.visit(invitation);
  sqlite.exec("INSERT INTO chat_blocks(blocker_id,blocked_id) VALUES('owner','guest')");
  await guest.visit(invitation);
  assert.equal((await owner.state()).progress.invite, 0);
  sqlite.exec('DELETE FROM chat_blocks');
  await guest.visit(invitation);
  await guest.visit(invitation);
  assert.equal((await owner.state()).progress.invite, 1);
  assert.equal(await owner.claim('invite', month), true);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
});

test('NookRoom login returns only to the room and valid invitation URLs', () => {
  assert.equal(nookroomLoginDestination('/nookroom'), '/nookroom');
  const invitation = '/nookroom/convite?codigo=808e4e85-a6b4-4b01-ab29-29c6d02b6889';
  assert.equal(nookroomLoginDestination(invitation), invitation);
  for (const url of ['//example.com', '/nookroom/convite?codigo=test', invitation + '&next=//example.com']) {
    assert.equal(nookroomLoginDestination(url), null);
  }
});
