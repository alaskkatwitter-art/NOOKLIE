import { NextResponse } from 'next/server';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { d1Auth } from '@/lib/database/d1-auth';
import { d1FollowActor } from '@/lib/database/d1-follow-http';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { rateLimitKey } from '@/lib/security/rate-key';

const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: privateHeaders });
const viewer = 'SELECT profile_id FROM d1_social_actors WHERE token_hash=?1';
const owner = `SELECT 1 FROM stories WHERE id=?2 AND author_id=(${viewer}) AND moderation_hidden_at IS NULL`;
const eligible = `recipient.moderation_hidden_at IS NULL AND account.account_status='active'
  AND recipient.id<>actor.profile_id AND NOT EXISTS(SELECT 1 FROM chat_blocks b
    WHERE (b.blocker_id=actor.profile_id AND b.blocked_id=recipient.id)
    OR (b.blocker_id=recipient.id AND b.blocked_id=actor.profile_id))
  AND NOT EXISTS(SELECT 1 FROM profile_mutes m WHERE m.user_id=recipient.id AND m.target_id=actor.profile_id)
  AND NOT EXISTS(SELECT 1 FROM d1_active_reprimand_restrictions r WHERE r.target_user_id=actor.user_id)`;

export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Recurso indisponível.' }, 503);
    const actor = await d1FollowActor(db);
    if (!actor) return reply({}, 401);
    const id = new URL(request.url).searchParams.get('story');
    if (id && !uuid.test(id)) return reply({}, 400);
    const result = id
      ? await db.prepare(`SELECT c.profile_id AS id,p.username,p.display_name,c.accepted
          FROM story_coauthors c JOIN profiles p ON p.id=c.profile_id
          WHERE c.story_id=?2 AND EXISTS(${owner})
          ORDER BY c.accepted DESC,p.username`).bind(actor.hash, id).all()
      : await db.prepare(`SELECT s.id,s.title,p.username,p.display_name,c.accepted,
          EXISTS(SELECT 1 FROM released_stories WHERE id=s.id) AND
            (p.is_private=0 OR EXISTS(SELECT 1 FROM follows f WHERE f.following_id=p.id AND f.follower_id=c.profile_id))
            AS released
          FROM story_coauthors c JOIN stories s ON s.id=c.story_id
          JOIN profiles p ON p.id=s.author_id JOIN auth_accounts account ON account.id=p.user_id
          WHERE c.profile_id=(${viewer}) AND s.moderation_hidden_at IS NULL
            AND p.moderation_hidden_at IS NULL AND account.account_status='active'
            AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
              (b.blocker_id=p.id AND b.blocked_id=c.profile_id) OR (b.blocker_id=c.profile_id AND b.blocked_id=p.id))
          ORDER BY c.accepted,p.username,s.title`).bind(actor.hash).all();
    if (!result.success) throw Error('Coauthor list unavailable');
    return reply({ connections: result.results });
  } catch (error) {
    console.error('Story connections:', error);
    return reply({ error: 'Não foi possível carregar as coautorias.' }, 503);
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({}, 403);
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Recurso indisponível.' }, 503);
    const actor = await d1FollowActor(db);
    if (!actor) return reply({ error: 'Entre na sua conta para continuar.' }, 401);
    const raw = await request.text();
    if (raw.length > 2500) return reply({}, 413);
    const { storyId, action, username, profileId, message } = JSON.parse(raw) ?? {};
    if (typeof storyId !== 'string' || !uuid.test(storyId)) return reply({}, 400);
    if (action === 'accept') {
      const row = await db.prepare(`UPDATE story_coauthors SET accepted=1 WHERE story_id=?2 AND profile_id=(${viewer})
        AND EXISTS(SELECT 1 FROM stories s JOIN profiles p ON p.id=s.author_id
          JOIN auth_accounts a ON a.id=p.user_id WHERE s.id=?2 AND s.moderation_hidden_at IS NULL
          AND p.moderation_hidden_at IS NULL AND a.account_status='active'
          AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
            (b.blocker_id=p.id AND b.blocked_id=(${viewer})) OR (b.blocker_id=(${viewer}) AND b.blocked_id=p.id)))
        RETURNING story_id`).bind(actor.hash, storyId).first();
      return row ? reply({}) : reply({ error: 'Convite indisponível.' }, 404);
    }

    if (action === 'leave' || action === 'remove-coauthor') {
      const own = action === 'leave';
      if (!own && (typeof profileId !== 'string' || !uuid.test(profileId))) return reply({}, 400);
      const row = own
        ? await db.prepare(`DELETE FROM story_coauthors WHERE story_id=?2 AND profile_id=(${viewer})
            RETURNING story_id`).bind(actor.hash, storyId).first()
        : await db.prepare(`DELETE FROM story_coauthors WHERE story_id=?2 AND profile_id=?3 AND EXISTS(${owner})
            RETURNING story_id`).bind(actor.hash, storyId, profileId).first();
      return row ? reply({}) : reply({ error: 'Coautoria indisponível.' }, 404);
    }

    const name = typeof username === 'string' ? username.trim().replace(/^@/, '').toLowerCase() : '';
    if (!/^[a-z0-9_.-]{2,40}$/.test(name) || (action !== 'invite' && action !== 'gift')) {
      return reply({ error: 'Informe o @ da pessoa.' }, 400);
    }
    const giftMessage = typeof message === 'string' ? message.trim() : '';
    if (giftMessage.length > 300) return reply({ error: 'A dedicatória pode ter até 300 caracteres.' }, 400);
    if (!await d1Auth(db).consumeRateLimit(rateLimitKey('story-connection', actor.id), 20, 3600)) {
      return reply({ error: 'Você atingiu o limite de envios. Tente novamente mais tarde.' }, 429);
    }
    const row = action === 'invite'
      ? await db.prepare(`INSERT INTO story_coauthors(story_id,profile_id)
        SELECT ?2,recipient.id FROM profiles recipient JOIN auth_accounts account ON account.id=recipient.user_id
        JOIN d1_social_actors actor ON actor.token_hash=?1 WHERE recipient.username=?3 AND ${eligible}
          AND EXISTS(${owner}) AND (SELECT count(*) FROM story_coauthors WHERE story_id=?2)<10
        ON CONFLICT DO NOTHING RETURNING story_id`).bind(actor.hash, storyId, name).first()
      : await db.prepare(`INSERT INTO story_gifts(story_id,sender_id,recipient_id,message)
        SELECT s.id,actor.profile_id,recipient.id,?4 FROM released_stories s
        JOIN profiles author ON author.id=s.author_id AND author.moderation_hidden_at IS NULL
        JOIN auth_accounts author_account ON author_account.id=author.user_id AND author_account.account_status='active'
        JOIN profiles recipient ON recipient.username=?3
        JOIN auth_accounts account ON account.id=recipient.user_id
        JOIN d1_social_actors actor ON actor.token_hash=?1
        WHERE s.id=?2 AND s.story_kind<>'original' AND ${eligible}
          AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
            (b.blocker_id=author.id AND b.blocked_id IN (recipient.id,actor.profile_id))
            OR (b.blocked_id=author.id AND b.blocker_id IN (recipient.id,actor.profile_id)))
          AND (author.is_private=0 OR (
            (author.id=recipient.id OR EXISTS(SELECT 1 FROM follows f WHERE f.following_id=author.id AND f.follower_id=recipient.id))
            AND (author.id=actor.profile_id OR EXISTS(SELECT 1 FROM follows f WHERE f.following_id=author.id AND f.follower_id=actor.profile_id))))
          AND (s.work_has_ai=0 AND s.cover_has_ai=0 OR NOT EXISTS(SELECT 1 FROM reader_ai_filters
            WHERE user_id IN (recipient.user_id,actor.user_id)))
        ON CONFLICT DO NOTHING RETURNING story_id`).bind(actor.hash, storyId, name, giftMessage).first();
    return row ? reply({}, 201) : reply({ error: 'Não foi possível enviar. Confira o @, o acesso à obra e se já houve um envio.' }, 409);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: 'Dados inválidos.' }, 400);
    console.error('Story connections:', error);
    return reply({ error: 'Não foi possível concluir a ação.' }, 503);
  }
}
