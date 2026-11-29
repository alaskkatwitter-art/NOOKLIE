import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, generateKeyPairSync, hkdfSync, verify } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { deliverBrowserPush } from '../lib/notifications/d1-browser-push.mjs';
import { pushEndpoint, readVapidKey } from '../lib/notifications/web-push.mjs';

const aliceSession = 'a'.repeat(64);
const endpoint = 'https://web.push.apple.com/device/example';

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  const migrations = new URL('../d1/migrations/', import.meta.url);
  for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  sqlite.exec(`INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash)
    VALUES ('a','alice','pa','ra'),('b','bob','pb','rb');
    INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES ('s','a','${aliceSession}','2099-01-01');`);
  function notify(user) {
    sqlite.prepare(`INSERT INTO user_notifications(id,user_id,notification_type,title,body)
      VALUES (?,?,'literary_event','Evento','Detalhes privados')`).run(crypto.randomUUID(), user);
  }
  function subscribe(p256dh = 'p256dh', auth = 'auth') {
    sqlite.prepare('INSERT INTO browser_push_subscriptions VALUES (?,?,?,?,?,?)')
      .run('device', 'a', aliceSession, endpoint, p256dh, auth);
  }
  const db = {
    prepare(sql) {
      let values = [];
      return {
        bind(...params) { values = params; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...values) }; },
        async run() { return { success: true, meta: sqlite.prepare(sql).run(...values) }; },
      };
    },
    async batch(statements) { return Promise.all(statements.map(statement => statement.run())); },
  };
  return { sqlite, db, notify, subscribe };
}

test('Only opted-in current sessions queue alerts, coalesce unread events and remove jobs on logout', () => {
  const { sqlite, notify, subscribe } = fixture();
  try {
    const count = () => sqlite.prepare('SELECT count(*) AS count FROM browser_push_queue').get().count;
    notify('a');
    subscribe();
    notify('b');
    assert.equal(count(), 0);
    notify('a');
    notify('a');
    assert.equal(count(), 1);
    assert.equal(sqlite.prepare('SELECT revision FROM browser_push_queue').get().revision, 1);
    sqlite.exec("DELETE FROM auth_sessions WHERE id='s'");
    assert.equal(count(), 0);
    assert.equal(sqlite.prepare('SELECT count(*) AS count FROM browser_push_subscriptions').get().count, 0);
  } finally {
    sqlite.close();
  }
});

test('The cron signs a generic encrypted push and removes the completed job', async (t) => {
  const { sqlite, db, notify, subscribe } = fixture();
  t.after(() => sqlite.close());
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const secret = JSON.stringify(privateKey.export({ format: 'jwk' }));
  const receiver = createECDH('prime256v1');
  const receiverPublic = receiver.generateKeys();
  const auth = Buffer.alloc(16, 7);
  subscribe(receiverPublic.toString('base64url'), auth.toString('base64url'));
  sqlite.exec(`INSERT INTO profiles(id,user_id,username) VALUES ('alice-profile','a','alice'),('bob-profile','b','bob');
    INSERT INTO follow_requests(requester_id,target_id) VALUES ('bob-profile','alice-profile')
    ON CONFLICT DO NOTHING;`);
  const alerts = sqlite.prepare('SELECT user_id,notification_type,href FROM user_notifications').all();
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].user_id, 'a');
  assert.equal(alerts[0].notification_type, 'follows');
  assert.equal(alerts[0].href, '/perfil/bob');

  const delivery = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 201 }));
  await deliverBrowserPush(db, secret);
  assert.equal(delivery.mock.callCount(), 1);
  const [url, options] = delivery.mock.calls[0].arguments;
  assert.equal(url.href, endpoint);
  assert.equal(options.redirect, 'manual');
  assert.equal(options.headers['Content-Encoding'], 'aes128gcm');

  const [, jwt, key] = options.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, readVapidKey(secret).publicKey);
  const [header, claims, signature] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, new URL(endpoint).origin);
  assert(verify('sha256', Buffer.from(header + '.' + claims), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));

  const body = Buffer.from(options.body);
  const salt = body.subarray(0, 16);
  const senderPublic = body.subarray(21, 21 + body[20]);
  const ciphertext = body.subarray(21 + body[20]);
  const material = hkdfSync('sha256', receiver.computeSecret(senderPublic), auth,
    Buffer.concat([Buffer.from('WebPush: info\0'), receiverPublic, senderPublic]), 32);
  const cipherKey = hkdfSync('sha256', material, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdfSync('sha256', material, salt, 'Content-Encoding: nonce\0', 12);
  const decipher = createDecipheriv('aes-128-gcm', cipherKey, nonce);
  decipher.setAuthTag(ciphertext.subarray(-16));
  assert.deepEqual(Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]), Buffer.from([123, 125, 2]));
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM browser_push_queue').get().count, 0);
});

test('Push endpoints are restricted to HTTPS browser providers', () => {
  for (const url of ['https://localhost/abc', 'http://fcm.googleapis.com/abc', 'https://fcm.googleapis.com.example.com/abc',
    'https://secret@web.push.apple.com/abc', 'https://web.push.apple.com:8443/abc']) {
    assert.equal(pushEndpoint(url), null);
  }
  assert.equal(pushEndpoint(endpoint)?.href, endpoint);
});
