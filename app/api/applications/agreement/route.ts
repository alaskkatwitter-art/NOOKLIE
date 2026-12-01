import { NextResponse } from 'next/server';
import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { getApplicationAgreement, respondToApplicationAgreement } from '@/lib/database/d1-application-agreements';
import { agreementText } from '@/lib/team/agreement';

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

export async function GET(request: Request) {
  const actor = await getAuthenticatedUserContext();
  if (!actor) return reply({ error: 'Entre na sua conta.' }, 401);
  const db = getD1PreviewDatabase('auth');
  const id = new URL(request.url).searchParams.get('id');
  if (!db || !id || !uuid.test(id)) return reply({ error: 'Acordo indisponível.' }, 404);
  const agreement = await getApplicationAgreement(db, actor.sessionTokenHash, id.toLowerCase());
  if (!agreement) return reply({ error: 'Acordo indisponível.' }, 404);
  const signature = agreement.accepted_at && agreement.signed_username
    ? { user: agreement.signed_username, date: agreement.accepted_at } : undefined;
  return new Response(agreementText(agreement.document, signature), {
    headers: { ...privateHeaders, 'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="acordo-equipe-nooklie.txt"' },
  });
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origem não permitida.' }, 403);
  }
  try {
    const actor = await getAuthenticatedUserContext();
    if (!actor) return reply({ error: 'Entre na sua conta.' }, 401);
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Acordos indisponíveis.' }, 503);
    const input = await request.json().catch(() => null);
    if (typeof input?.id !== 'string' || !uuid.test(input.id) || typeof input.version !== 'string'
      || input.version.length > 30 || !['accept','decline'].includes(input.action) || input.confirm !== true) {
      return reply({ error: 'Confira o acordo e confirme sua decisão.' }, 400);
    }
    const updated = await respondToApplicationAgreement(db, actor.sessionTokenHash, input.id.toLowerCase(),
      input.version, input.action, input.allowAnnouncement === true);
    if (!updated) return reply({ error: 'Esse acordo já recebeu uma decisão ou está indisponível.' }, 409);
    return reply({ updated });
  } catch (error) {
    console.error('POST /api/applications/agreement:', error);
    return reply({ error: 'Não foi possível registrar sua decisão.' }, 500);
  }
}


export async function PATCH(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origem não permitida.' }, 403);
  }
  try {
    const actor = await getAuthenticatedUserContext();
    if (!actor) return reply({ error: 'Entre na sua conta.' }, 401);
    const db = getD1PreviewDatabase('auth');
    if (!db) return reply({ error: 'Acordos indisponíveis.' }, 503);
    const input = await request.json().catch(() => null);
    if (typeof input?.id !== 'string' || !uuid.test(input.id) || input.action !== 'withdraw_announcement') {
      return reply({ error: 'Confira os dados da autorização.' }, 400);
    }
    const updated = await db.prepare(`UPDATE application_agreements SET allow_announcement=0
      WHERE application_id=?1 AND accepted_at IS NOT NULL
        AND EXISTS(SELECT 1 FROM applications x JOIN d1_social_actors a ON a.user_id=x.user_id WHERE x.id=?1 AND a.token_hash=?2)
      RETURNING application_id`).bind(input.id.toLowerCase(), actor.sessionTokenHash).first();
    return updated ? reply({ updated: true }) : reply({ error: 'Autorização indisponível.' }, 404);
  } catch (error) {
    console.error('PATCH /api/applications/agreement:', error);
    return reply({ error: 'Não foi possível retirar a autorização.' }, 500);
  }
}
