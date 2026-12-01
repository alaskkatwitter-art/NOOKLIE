import { chatCipherVersion, encodeChatBody, encryptChat } from '@/lib/chat/crypto';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { d1Chat } from '@/lib/database/d1-chat';
import { d1FollowActor } from '@/lib/database/d1-follow-http';
import { d1VisibleSocialStories } from '@/lib/database/d1-social-stories';
import { getD1PreviewDatabase } from '@/lib/database/preview';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  const { id } = await params;
  if (!uuid.test(id)) return reply({ error: 'Story inválido.' }, 400);
  try {
    const db = getD1PreviewDatabase('auth');
    const actor = db && await d1FollowActor(db);
    if (!db || !actor) return reply({ error: 'Entre na sua conta.' }, 401);
    const raw = await request.text();
    const body = raw.length <= 4000 ? await new Response(raw).json().catch(() => null) : null;
    if (body?.action === 'vote' && Number.isInteger(body.choice) && body.choice >= 0 && body.choice < 4) {
      const vote = await db.prepare(d1VisibleSocialStories + `
        INSERT INTO social_story_votes(story_id,profile_id,choice)
        SELECT s.id,v.profile_id,?3 FROM visible s CROSS JOIN viewer v
        WHERE s.id=?2 AND s.user_id<>v.profile_id AND ?3<json_array_length(s.poll_options)
        ON CONFLICT DO NOTHING RETURNING choice`).bind(actor.hash,id,body.choice).first();
      const state = await db.prepare(d1VisibleSocialStories + ` SELECT vote.choice,
        (SELECT json_group_array((SELECT count(*) FROM social_story_votes WHERE story_id=s.id AND choice=opt.key))
          FROM json_each(s.poll_options) opt) AS totals
        FROM visible s JOIN social_story_votes vote ON vote.story_id=s.id AND vote.profile_id=(SELECT profile_id FROM viewer)
        WHERE s.id=?2`).bind(actor.hash,id).first<{ choice: number; totals: string }>();
      return state ? reply({ choice:state.choice, totals:JSON.parse(state.totals), saved:Boolean(vote) })
        : reply({ error: 'Enquete indisponível.' }, 404);
    }
    if (body?.action === 'reply' && typeof body.text === 'string' && body.text.trim() && body.text.length <= 1000) {
      const story = await db.prepare(d1VisibleSocialStories + ' SELECT user_id FROM visible WHERE id=?2 AND user_id<>(SELECT profile_id FROM viewer)')
        .bind(actor.hash,id).first<{ user_id: string }>();
      if (!story) return reply({ error: 'Story indisponível.' }, 404);
      const thread = await db.prepare(`SELECT id FROM d1_chat_access WHERE token_hash=?1 AND kind='direct'
        AND blocked=0 AND member_status='accepted' AND ?2 IN (initiator_id,recipient_id)`)
        .bind(actor.hash,story.user_id).first<{ id: string }>();
      if (!thread) return reply({ error: 'Abra uma conversa com o autor no perfil dele e aguarde a aceitação para responder pelo Story.' }, 403);
      const messageId = crypto.randomUUID();
      const text = 'Em resposta ao seu Story:\n' + body.text.trim();
      const cipher = encodeChatBody(encryptChat(Buffer.from(text), thread.id + ':' + messageId + ':body'));
      const sent = await d1Chat(db,chatCipherVersion()).send(actor.hash,messageId,thread.id,cipher);
      return sent ? reply({ sent: true }, 201) : reply({ error: 'Não foi possível enviar a resposta.' }, 409);
    }
    return reply({ error: 'Confira a resposta ou a opção da enquete.' }, 400);
  } catch {
    return reply({ error: 'Não foi possível interagir com o Story.' }, 503);
  }
}
