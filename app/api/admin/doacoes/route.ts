import { getMediaBucket } from '@/lib/media/r2-binding';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

async function donationAdmin() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  const admin = db && hash && await db.prepare(`SELECT a.user_id
    FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id WHERE a.token_hash=?`)
    .bind(hash).first<{user_id:string}>();
  return db && admin ? { db, reviewerId:admin.user_id } : null;
}

export async function GET(request: Request) {
  try {
    const auth = await donationAdmin();
    if (!auth) return reply({ error: 'Acesso restrito à administração.' }, 403);
    const id = new URL(request.url).searchParams.get('receipt');
    if (id !== null) {
      if (!uuid.test(id)) return reply({ error: 'Comprovante inválido.' }, 400);
      const receipt = await auth.db.prepare('SELECT mime_type FROM donation_receipts WHERE id=?')
        .bind(id).first<{mime_type:string}>();
      const stored = receipt && await getMediaBucket()?.get('private-donation-receipts/' + id);
      if (!stored) return reply({ error: 'Comprovante indisponível.' }, 404);
      const extension = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'} as Record<string,string>)[receipt.mime_type];
      return new Response(stored.body, { headers: {
        ...privateHeaders, 'Content-Type': receipt.mime_type, 'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `attachment; filename="comprovante.${extension}"`,
      } });
    }
    const rows = await auth.db.prepare(`SELECT r.id,r.created_at,p.username
      FROM donation_receipts r LEFT JOIN profiles p ON p.user_id=r.user_id
      WHERE r.status='pending' ORDER BY r.created_at,r.id LIMIT 50`).all();
    if (!rows.success) throw Error('Donation queue unavailable');
    return reply({ receipts: rows.results });
  } catch (error) {
    console.error('Consulta de comprovantes:', error);
    return reply({ error: 'Não foi possível consultar os comprovantes.' }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const auth = await donationAdmin();
    if (!auth) return reply({ error: 'Acesso restrito à administração.' }, 403);
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== 'string' || !uuid.test(body.id) || !['approved','rejected'].includes(body.status)) {
      return reply({ error: 'Confira o comprovante e a decisão.' }, 400);
    }
    const review = auth.db.prepare(`UPDATE donation_receipts SET status=?2,reviewer_id=?3,
      reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=?1 AND status='pending'
        AND (?2='rejected' OR EXISTS (SELECT 1 FROM profiles p JOIN auth_accounts a ON a.id=p.user_id
          WHERE p.user_id=donation_receipts.user_id AND a.account_status='active' AND p.moderation_hidden_at IS NULL))`)
      .bind(body.id,body.status,auth.reviewerId);
    const award = auth.db.prepare(`INSERT INTO donation_supporters(user_id)
      SELECT user_id FROM donation_receipts WHERE id=?1 AND status='approved'
      ON CONFLICT(user_id) DO NOTHING`).bind(body.id);
    const result = await auth.db.batch(body.status === 'approved' ? [review,award] : [review]);
    if (result.some(row => !row.success)) throw Error('Donation review failed');
    if (!result[0].meta.changes) return reply({ error: 'Comprovante já analisado ou conta indisponível.' }, 409);
    return reply({ updated:true });
  } catch (error) {
    console.error('Análise de comprovante:', error);
    return reply({ error: 'Não foi possível salvar a decisão.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  try {
    const db = getD1PreviewDatabase('auth');
    const hash = await getSessionTokenHash();
    const admin = db && hash && await db.prepare(`SELECT 1
      FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id WHERE a.token_hash=?`).bind(hash).first();
    if (!db || !hash || !admin) return reply({ error: 'Acesso restrito à administração.' }, 403);
    const body = await request.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim().replace(/^@/, '').toLowerCase() : '';
    if (!/^[a-z0-9_]{3,30}$/.test(username)) return reply({ error: 'Informe o @ da pessoa que doou.' }, 400);

    const target = await db.prepare(`SELECT p.user_id,p.username FROM profiles p JOIN auth_accounts a ON a.id=p.user_id
      WHERE p.username=? AND a.account_status='active' AND p.moderation_hidden_at IS NULL`)
      .bind(username).first<{ user_id: string; username: string }>();
    if (!target) return reply({ error: 'Perfil ativo não encontrado.' }, 404);
    const saved = await db.prepare(`INSERT INTO donation_supporters(user_id)
      SELECT ?2 FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id WHERE a.token_hash=?1
      ON CONFLICT(user_id) DO NOTHING RETURNING user_id`).bind(hash, target.user_id).first();
    return reply({ username: target.username, awarded: Boolean(saved) });
  } catch (error) {
    console.error('Confirmar doação:', error);
    return reply({ error: 'Não foi possível confirmar a doação. Tente novamente.' }, 503);
  }
}
