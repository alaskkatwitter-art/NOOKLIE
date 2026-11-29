import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { getReprimandAccess } from '../lib/database/d1-moderation-reprimands.ts';

test('reprimand levels follow active moderation roles and do not open other moderation panels', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    sqlite.exec('PRAGMA foreign_keys = ON');
    const directory = new URL('../d1/migrations/', import.meta.url);
    const paths = readdirSync(directory).filter(name => name.endsWith('.sql')).sort();
    const migration = '0019_moderation_reprimand_permissions.sql';
    for (const path of paths.filter(name => name < migration)) {
      sqlite.exec(readFileSync(new URL(path, directory), 'utf8'));
    }

    sqlite.exec(`
      INSERT INTO departments (id, name, slug) VALUES
        ('moderation', 'Moderação', 'moderacao'), ('news', 'Jornal', 'jornal');
      INSERT INTO team_roles (id, department_id, name) VALUES
        ('secretary', 'moderation', 'Secretário da Comunidade'),
        ('moderator', 'moderation', 'Moderador'),
        ('coordinator', 'moderation', 'Coordenador de Redes Sociais'),
        ('news-moderator', 'news', 'Moderador');
    `);

    const users = ['secretary', 'moderator', 'coordinator', 'news-moderator', 'reader', 'owner'];
    const tokens = Object.fromEntries(users.map((user, index) => [user, String(index).repeat(64)]));
    for (const user of users) {
      sqlite.prepare('INSERT INTO auth_accounts (id, username, password_hash, recovery_key_hash) VALUES (?, ?, ?, ?)')
        .run(user, user, 'unused', 'recovery-' + user);
      sqlite.prepare('INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)')
        .run('session-' + user, user, tokens[user], '2099-01-01');
    }

    sqlite.exec(`
      INSERT INTO platform_admins (user_id) VALUES ('owner');
      INSERT INTO team_memberships (id, user_id, department_id, role_id) VALUES
        ('s', 'secretary', 'moderation', 'secretary'),
        ('m', 'moderator', 'moderation', 'moderator'),
        ('c', 'coordinator', 'moderation', 'coordinator'),
        ('n', 'news-moderator', 'news', 'news-moderator');
    `);
    sqlite.exec(readFileSync(new URL(migration, directory), 'utf8'));
    sqlite.exec(readFileSync(new URL('../d1/permissions/moderation-reprimands.sql', import.meta.url), 'utf8'));

    const db = {
      prepare(sql) {
        return {
          bind(...parameters) {
            return { first: async () => sqlite.prepare(sql).get(...parameters) ?? null };
          },
        };
      },
    };
    const access = user => getReprimandAccess(db, tokens[user]);

    assert.equal((await access('secretary')).max_level, 3);
    assert.equal((await access('moderator')).max_level, 5);
    assert.equal((await access('owner')).max_level, 5);
    assert.equal((await access('coordinator')).max_level, 0);
    assert.equal((await access('news-moderator')).max_level, 0);
    assert.equal((await access('reader')).max_level, 0);
    const grants = sqlite.prepare('SELECT code FROM d1_mod_grants WHERE token_hash = ?').all(tokens.secretary);
    assert.deepEqual(grants.map(row => row.code), ['moderation.reprimands.apply']);

    sqlite.exec("UPDATE team_memberships SET status = 'removed', removed_at = '2026-11-29' WHERE id = 's'");
    assert.equal((await access('secretary')).max_level, 0);
    sqlite.exec("UPDATE auth_accounts SET account_status = 'suspended' WHERE id = 'moderator'");
    assert.equal(await access('moderator'), null);
  } finally {
    sqlite.close();
  }
});
