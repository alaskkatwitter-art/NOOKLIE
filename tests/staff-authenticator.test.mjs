import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { generate, generateSecret } from 'otplib';
import { encryptStaffAuthenticator, staffAuthenticatorCounter } from '../lib/auth/staff-authenticator.ts';

const user = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const other = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('staff authenticator stores the enrollment secret encrypted and rejects a previously accepted code', async () => {
  process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32);
  const secret = generateSecret();
  const enrollmentId = 'test-enrollment';
  const enrollment = {
    enrollment_id: enrollmentId,
    secret_cipher: encryptStaffAuthenticator(secret, user, enrollmentId),
    last_counter: -1,
  };
  assert.ok(!enrollment.secret_cipher.includes(secret));
  const code = await generate({ secret });
  const counter = await staffAuthenticatorCounter(enrollment, user, code);
  assert.ok(Number.isSafeInteger(counter));
  assert.equal(await staffAuthenticatorCounter({ ...enrollment, last_counter: counter }, user, code), null);
  await assert.rejects(staffAuthenticatorCounter(enrollment, other, code));
});

test('enabling an authenticator revokes old sessions and the database accepts each code once', () => {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../d1/migrations/0001_auth_foundation.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../d1/migrations/0078_staff_authenticator.sql', import.meta.url), 'utf8'));
  database.prepare('INSERT INTO auth_accounts (id,username,password_hash,recovery_key_hash) VALUES (?,?,?,?)')
    .run(user, 'author', 'mock-password-hash', 'mock-recovery-hash');
  const login = database.prepare(`INSERT INTO auth_sessions
    (id,user_id,token_hash,expires_at,mfa_enrollment_id,mfa_counter) VALUES (?,?,?,?,?,?)`);
  const expiresAt = new Date(Date.now() + 60_000).toISOString();
  const session = (n, enrollment = null, counter = null) => login.run(
    '00000000-0000-0000-0000-00000000000' + n, user, String(n).repeat(64), expiresAt, enrollment, counter,
  );
  session(1);
  database.prepare(`INSERT INTO auth_staff_totp(user_id,enrollment_id,secret_cipher,setup_expires_at)
    VALUES (?,?,?,?)`).run(user, 'fixture-factor', 'fixture-encrypted-value', Date.now() + 60_000);
  database.prepare('UPDATE auth_staff_totp SET enabled_at=?,last_counter=10 WHERE user_id=?').run(Date.now(), user);
  assert.equal(database.prepare('SELECT count(*) AS total FROM auth_sessions').get().total, 0);
  assert.throws(() => session(2), /Authenticator code required/);
  assert.throws(() => session(2, 'fixture-factor', 10), /Authenticator code required/);
  session(2, 'fixture-factor', 11);
  assert.throws(() => session(3, 'fixture-factor', 11), /Authenticator code required/);
  database.prepare('UPDATE auth_accounts SET recovery_key_hash=? WHERE id=?').run('new-recovery-hash', user);
  assert.equal(database.prepare('SELECT count(*) AS total FROM auth_staff_totp').get().total, 0);
  assert.equal(database.prepare('SELECT count(*) AS total FROM auth_sessions').get().total, 0);
});
