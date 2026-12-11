import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin, uuid } from '@/lib/chat/server';
import { challengeGenres, challengeKinds, type Challenge } from '@/lib/community/writing-challenges';
import { monthlyWindow } from '@/lib/community/entre-nooks';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body:object,status=200) => Response.json(body,{ status,headers:{'Cache-Control':'private, no-store'} });
const actorSql = 'SELECT profile_id FROM d1_social_actors WHERE token_hash=?1';
const organizerSql = `SELECT a.profile_id FROM d1_social_actors a WHERE a.token_hash=?1
  AND (EXISTS(SELECT 1 FROM platform_admins pa WHERE pa.user_id=a.user_id)
    OR EXISTS(SELECT 1 FROM team_memberships m
      JOIN departments d ON d.id=m.department_id AND d.slug IN ('eventos','comunidade') AND d.status='active'
      JOIN team_roles r ON r.id=m.role_id AND r.department_id=d.id AND r.status='active'
      WHERE m.user_id=a.user_id AND m.status='active'))`;
const see = "(c.kind<>'direct' OR c.recipient_id=v.profile_id OR c.owner_id=v.profile_id)";
async function actor() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash) return null;
  const who = await db.prepare(actorSql).bind(hash).first<{ profile_id:string }>();
  return who ? { db,hash,who } : null;
}

function date(value: unknown) {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(value+':00-03:00');
  return Number.isFinite(parsed.getTime()) && new Date(parsed.getTime()-10800000).toISOString().slice(0,16)===value ? parsed.toISOString() : null;
}

export async function GET(request:Request) {
  try {
    const ctx = await actor();
    if (!ctx) return reply({ error:'Entre na sua conta para participar.' },401);
    const id = new URL(request.url).searchParams.get('id');
    if (id && !uuid.test(id)) return reply({ error:'Desafio inválido.' },400);
    const [rows,organize] = await Promise.all([
      ctx.db.prepare(`SELECT c.id,c.kind,c.title,c.prompt,c.genre,c.registration_until,c.due_at,c.release_mode,c.release_at,c.draw_status,c.declined,
        p.username AS author,target.username AS direct_target,coalesce(c.recipient_id=v.profile_id,0) AS incoming,
        e.profile_id IS NOT NULL AS joined,assigned.username AS assigned,e.story_id,e.release_at AS entry_release_at
        FROM writing_challenges c CROSS JOIN (${actorSql}) v JOIN profiles p ON p.id=c.owner_id
        LEFT JOIN profiles target ON target.id=c.recipient_id
        LEFT JOIN writing_challenge_entries e ON e.challenge_id=c.id AND e.profile_id=v.profile_id
        LEFT JOIN profiles assigned ON assigned.id=e.assigned_id
        WHERE ${see} AND (?2 IS NULL OR c.id=?2)
        ORDER BY c.created_at DESC,c.id DESC LIMIT 75`).bind(ctx.hash,id).all<Omit<Challenge,'submissions'>>(),
      ctx.db.prepare(organizerSql).bind(ctx.hash).first(),
    ]);
    if (!rows.success) throw Error('Cannot read challenges');
    const submissions = id && rows.results.length ? await ctx.db.prepare(`SELECT s.id,s.title,p.username
      FROM writing_challenge_entries e JOIN writing_challenges c ON c.id=e.challenge_id
      CROSS JOIN (${actorSql}) v JOIN released_stories s ON s.id=e.story_id AND s.author_id=e.profile_id
      JOIN profiles p ON p.id=e.profile_id JOIN auth_accounts a ON a.id=p.user_id
      WHERE c.id=?2 AND ${see} AND e.release_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND a.account_status='active'
        AND p.moderation_hidden_at IS NULL AND (p.is_private=0 OR p.id=v.profile_id
          OR EXISTS(SELECT 1 FROM follows WHERE follower_id=v.profile_id AND following_id=p.id))
        AND NOT EXISTS(SELECT 1 FROM chat_blocks WHERE
          (blocker_id=v.profile_id AND blocked_id=p.id) OR (blocked_id=v.profile_id AND blocker_id=p.id))
      ORDER BY e.release_at,e.profile_id LIMIT 150`).bind(ctx.hash,id).all<Challenge['submissions'][number]>() : null;
    if (submissions && !submissions.success) throw Error('Cannot read challenge submissions');
    return reply({ organize:Boolean(organize),challenges:rows.results.map(row => ({...row,submissions:submissions?.results ?? []})) });
  } catch {
    return reply({ error:'Não foi possível carregar os desafios.' },503);
  }
}

export async function POST(request:Request) {
  if (!sameOrigin(request)) return reply({ error:'Origem não permitida.' },403);
  try {
    const ctx = await actor();
    if (!ctx) return reply({ error:'Entre na sua conta para participar.' },401);
    const body = await request.json().catch(() => null);
    const { action, id, kind, genre } = body ?? {};
    if (action==='create' || action==='invite') {
      const title = typeof body.title==='string' ? body.title.trim() : '';
      const prompt = typeof body.prompt==='string' ? body.prompt.trim() : '';
      const due = date(body.due);
      const now = new Date().toISOString();
      if (!title || title.length>120 || !prompt || prompt.length>5000 || !due || due<=now ||
        typeof genre!=='string' || !Object.hasOwn(challengeGenres,genre)) return reply({ error:'Confira o gênero, a proposta e o prazo.' },400);
      const key = crypto.randomUUID();
      if (action==='invite') {
        const username = typeof body.username==='string' ? body.username.trim().toLowerCase().replace(/^@/,'') : '';
        const month = monthlyWindow(null)?.key;
        if (!month || genre==='free' || !/^[a-z0-9_]{3,30}$/.test(username)) return reply({ error:'Escolha o @ e um dos gêneros curtos.' },400);
        const added = await ctx.db.prepare(`INSERT INTO writing_challenges(id,owner_id,kind,title,prompt,genre,registration_until,due_at,recipient_id,invite_month)
          SELECT ?2,v.profile_id,'direct',?3,?4,?5,?6,?6,p.id,?7
          FROM (${actorSql}) v CROSS JOIN profiles p JOIN auth_accounts a ON a.id=p.user_id
          WHERE p.username=?8 AND a.account_status='active' AND p.moderation_hidden_at IS NULL AND p.id<>v.profile_id
            AND NOT EXISTS(SELECT 1 FROM chat_blocks WHERE (blocker_id=v.profile_id AND blocked_id=p.id)
              OR (blocked_id=v.profile_id AND blocker_id=p.id))
          ON CONFLICT DO NOTHING RETURNING id`).bind(ctx.hash,key,title,prompt,genre,due,month,username).first();
        if (!added) return reply({ error:'Você já enviou um desafio este mês ou a conta está indisponível.' },409);
      } else {
        const registration = date(body.registration);
        const mode = body.mode==='simultaneous' ? 'simultaneous' : 'individual';
        const release = mode==='simultaneous' ? date(body.release) : null;
        if (typeof kind!=='string' || !Object.hasOwn(challengeKinds,kind) || !registration || registration<=now ||
          registration>=due || (mode==='simultaneous' && (!release || release<due))) {
          return reply({ error:'O encerramento das inscrições deve vir antes da entrega. A liberação conjunta deve ocorrer na data da entrega ou depois.' },400);
        }
        const added = await ctx.db.prepare(`INSERT INTO writing_challenges(id,owner_id,kind,title,prompt,genre,registration_until,due_at,release_mode,release_at)
          SELECT ?2,profile_id,?3,?4,?5,?6,?7,?8,?9,?10 FROM (${organizerSql}) RETURNING id`)
          .bind(ctx.hash,key,kind,title,prompt,genre,registration,due,mode,release).first();
        if (!added) return reply({ error:'A publicação de desafios exige acesso à equipe responsável.' },403);
      }
      return reply({ id:key },201);
    }
    if (typeof id!=='string' || !uuid.test(id)) return reply({ error:'Desafio inválido.' },400);
    const now = new Date().toISOString();
    let changed;
    if (action==='join') {
      changed = await ctx.db.prepare(`INSERT INTO writing_challenge_entries(challenge_id,profile_id)
        SELECT c.id,v.profile_id FROM writing_challenges c CROSS JOIN (${actorSql}) v
        WHERE c.id=?2 AND c.registration_until>?3 AND ${see}
          AND (c.kind<>'direct' OR (c.recipient_id=v.profile_id AND c.declined=0))
          AND (c.kind<>'secret_santa' OR (SELECT count(*) FROM writing_challenge_entries e WHERE e.challenge_id=c.id)<1000)
        ON CONFLICT DO NOTHING RETURNING profile_id`).bind(ctx.hash,id,now).first();
    } else if (action==='decline') {
      changed = await ctx.db.prepare(`UPDATE writing_challenges SET declined=1
        WHERE id=?2 AND kind='direct' AND recipient_id=(${actorSql}) AND due_at>?3
          AND NOT EXISTS(SELECT 1 FROM writing_challenge_entries WHERE challenge_id=?2) RETURNING id`).bind(ctx.hash,id,now).first();
    } else if (action==='leave') {
      changed = await ctx.db.prepare(`DELETE FROM writing_challenge_entries WHERE profile_id=(${actorSql})
        AND challenge_id IN (SELECT id FROM writing_challenges WHERE id=?2 AND kind<>'direct' AND registration_until>?3)
        RETURNING profile_id`).bind(ctx.hash,id,now).first();
    } else if (action==='submit') {
      const story = typeof body.story==='string' ? body.story.trim() : '';
      const release = body.release ? date(body.release) : now;
      if (!uuid.test(story) || !release || (body.release && release<now)) return reply({ error:'Confira o ID da história e a data de liberação.' },400);
      changed = await ctx.db.prepare(`UPDATE writing_challenge_entries AS e SET story_id=?4,
        release_at=(SELECT CASE WHEN c.release_mode='simultaneous' THEN c.release_at ELSE ?5 END FROM writing_challenges c WHERE c.id=?2)
        WHERE e.challenge_id=?2 AND e.profile_id=(${actorSql}) AND (e.release_at IS NULL OR e.release_at>?3)
          AND EXISTS(SELECT 1 FROM stories s JOIN writing_challenges c ON c.id=?2
            WHERE s.id=?4 AND s.author_id=e.profile_id AND s.moderation_hidden_at IS NULL AND c.due_at>?3
              AND (c.kind<>'secret_santa' OR (e.assigned_id IS NOT NULL AND (e.story_id IS NULL OR e.story_id=s.id)
                AND (s.release_at='infinity' OR s.release_at>?3)
                AND EXISTS (SELECT 1 FROM chapters ch LEFT JOIN scheduled_chapters sc ON sc.chapter_id=ch.id
                  WHERE ch.story_id=s.id AND (ch.published=1 OR (ch.publication_status='scheduled'
                    AND sc.scheduled_for<=CASE WHEN c.release_mode='simultaneous' THEN c.release_at ELSE ?5 END))))))
        RETURNING profile_id`).bind(ctx.hash,id,now,story,release).first();
      if (!changed) return reply({ error:'Confira o prazo e se a história é sua. Para o amigo secreto, escolha uma obra inédita com um capítulo pronto para a data de liberação.' },409);
    } else return reply({ error:'Ação inválida.' },400);
    return changed ? reply({ ok:true }) : reply({ error:'Prazo encerrado ou ação indisponível para este desafio.' },409);
  } catch {
    return reply({ error:'Não foi possível atualizar o desafio.' },503);
  }
}
