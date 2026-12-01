import { getSessionTokenHash } from '@/lib/auth/session';
import { privateHeaders, sameOrigin } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

async function context() {
  const db = getD1PreviewDatabase('auth');
  const hash = db && await getSessionTokenHash();
  return db && hash ? { db, hash } : null;
}

export async function GET() {
  try {
    const auth = await context();
    if (!auth) return reply({ error: 'Entre na sua conta.' }, 401);
    const settings = await auth.db.prepare(`SELECT settings.age,profile.mood FROM d1_social_actors viewer
      JOIN profiles profile ON profile.id=viewer.profile_id
      LEFT JOIN account_private_preferences settings ON settings.user_id=viewer.user_id
      WHERE viewer.token_hash=?`).bind(auth.hash).first();
    return settings ? reply(settings) : reply({ error: 'Entre na sua conta.' }, 401);
  } catch {
    return reply({ error: 'Não foi possível carregar suas preferências.' }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const auth = await context();
    if (!auth) return reply({ error: 'Entre na sua conta.' }, 401);
    const raw = await request.text();
    const body = raw.length <= 1024 ? await new Response(raw).json().catch(() => null) : null;
    const age = body?.age;
    const mood = typeof body?.mood === 'string' ? body.mood.trim() : null;
    if ((age !== null && (!Number.isInteger(age) || age < 1 || age > 120)) || mood === null || mood.length > 80) {
      return reply({ error: 'Informe uma idade entre 1 e 120 ou deixe em branco. O mood aceita até 80 caracteres.' }, 400);
    }
    const result = await auth.db.batch([
      auth.db.prepare(`UPDATE profiles SET mood=?2 WHERE id=(SELECT profile_id FROM d1_social_actors WHERE token_hash=?1)`)
        .bind(auth.hash,mood || null),
      auth.db.prepare(`INSERT INTO account_private_preferences(user_id,age)
        SELECT user_id,?2 FROM d1_social_actors WHERE token_hash=?1
        ON CONFLICT(user_id) DO UPDATE SET age=excluded.age`).bind(auth.hash,age),
    ]);
    if (result.some(row => !row.success)) throw Error('Account preferences write failed');
    return result[0].meta.changes ? reply({ age, mood }) : reply({ error: 'Entre na sua conta.' }, 401);
  } catch {
    return reply({ error: 'Não foi possível salvar suas preferências.' }, 503);
  }
}
