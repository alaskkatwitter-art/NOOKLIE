import { getSessionTokenHash } from '@/lib/auth/session';
import { sameOrigin } from '@/lib/chat/server';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { notifyApprovedFeedMentions } from '@/lib/database/d1-mentions';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { removeFeedAttachments } from '@/lib/social/upload-attachments';
import { surfaces } from '@/lib/nookcare/classifier';
import { careHeaders, careResponse, getCareSettings, type Draft } from '@/lib/nookcare/server';
import { decideCase, decisions, ownedMedia, staffAccess, type Decision } from '@/lib/nookcare/moderation';

const caseId = /^[a-f0-9]{64}$/;
const statuses = ['flagged','pending','forwarded','approved','confirmed','dismissed','false_positive'];
const fail = (error: string, status: number) => careResponse({ error }, status);

async function context() {
  const hash = await getSessionTokenHash();
  if (!hash) return fail('Entre na sua conta.', 401);
  const db = getD1PreviewDatabase('auth');
  if (!db) return fail('NookCare indisponível.', 503);
  const access = await staffAccess(db, hash);
  if (!access) return fail('Você não tem acesso ao NookCare.', 403);
  return { db, hash, access };
}

function preview(payload: string | null, level: number) {
  if (!payload) return { text: null, attachments: 0 };
  if (level === 2) {
    const { text } = JSON.parse(payload);
    return { text: Array.isArray(text) ? text.join('\n\n') : text, attachments: 0 };
  }
  const draft = JSON.parse(payload) as Draft;
  const text = draft.kind === 'post' ? draft.input.parts?.map(part => part.body).join('\n\n') ?? [draft.input.body,draft.input.designCredit].filter(Boolean).join('\n\n')
    : draft.kind === 'editPost' ? draft.updates.body : draft.text;
  return { text, attachments: ownedMedia(draft).length };
}

export async function GET(request: Request) {
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    const { db, hash, access } = ctx;
    const params = new URL(request.url).searchParams;
    const filter = params.get('status') || null;
    const mediaId = params.get('case');
    const attachment = params.get('attachment');
    if (mediaId && attachment !== null) {
      if (!caseId.test(mediaId) || !/^[0-3]$/.test(attachment)) return fail('Anexo indisponível.', 404);
      const row = await db.prepare(`SELECT c.payload FROM nookcare_cases c CROSS JOIN d1_nookcare_staff s
        WHERE c.id=? AND s.token_hash=? AND c.status IN ('pending','forwarded')
          AND (c.status<>'forwarded' OR s.can_escalated=1)`).bind(mediaId,hash).first<{payload:string|null}>();
      const path = row?.payload ? ownedMedia(JSON.parse(row.payload) as Draft)[Number(attachment)] : null;
      const stored = path ? await getMediaBucket()?.get('nook-media/' + path) : null;
      if (!stored) return fail('Anexo indisponível.', 404);
      const mime = stored.httpMetadata?.contentType || '';
      if (!['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'].includes(mime)) return fail('Anexo indisponível.', 404);
      return new Response(stored.body, { headers: { ...careHeaders, 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" } });
    }
    const page = Number(params.get('page') || '1');
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || (filter && !statuses.includes(filter))) return fail('Filtro inválido.', 400);
    const [cases, metrics, settings] = await Promise.all([
      db.prepare(`SELECT c.id,c.surface,c.level,c.reasons,c.status,c.content_id,c.content_type,c.payload,c.created_at,p.username,
        (SELECT count(*) FROM nookcare_cases prev WHERE prev.author_id=c.author_id AND prev.id<>c.id
          AND prev.created_at<date(c.created_at,'+1 day') AND prev.created_at>=date(c.created_at,'-90 days')
          AND (prev.created_at<c.created_at OR (prev.created_at=c.created_at AND prev.id<c.id))
          AND prev.status='confirmed') AS prior_confirmed,
        (SELECT json_extract(details,'$.reason') FROM admin_audit_log WHERE subject_type='nookcare_case'
         AND subject_id=c.id ORDER BY created_at DESC,id DESC LIMIT 1) AS justification
        FROM nookcare_cases c JOIN profiles p ON p.id=c.author_id CROSS JOIN d1_nookcare_staff s
        WHERE s.token_hash=?1 AND (c.status<>'forwarded' OR s.can_escalated=1)
          AND (?2 IS NULL OR c.status=?2) ORDER BY c.created_at DESC,c.id DESC LIMIT 31 OFFSET ?3`)
        .bind(hash,filter,(page-1)*30).all<{ payload: string | null; level: number; reasons: string }>(),
      db.prepare(`SELECT event,sum(total) AS total FROM nookcare_metrics WHERE day>=date('now','-29 days')
        AND EXISTS(SELECT 1 FROM d1_nookcare_staff WHERE token_hash=?) GROUP BY event`).bind(hash).all(),
      access.can_configure ? getCareSettings(db) : null,
    ]);
    if (!cases.success || !metrics.success) throw Error('NookCare queue unavailable');
    return careResponse({
      cases: cases.results.slice(0,30).map(({ payload, reasons, ...row }) => ({
        ...row, ...preview(payload,row.level), reasons: JSON.parse(reasons),
      })),
      hasMore: cases.results.length > 30, metrics: metrics.results, access,
      settings: settings && { ...settings, surfaces: JSON.parse(settings.surfaces), expressions: JSON.parse(settings.expressions),
        runtime: process.env.NOOKLIE_NOOKCARE === '1' },
    });
  } catch {
    return fail('Não foi possível carregar o NookCare.', 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') return fail('Origem não permitida.', 403);
  try {
    const ctx = await context();
    if (ctx instanceof Response) return ctx;
    const { db, hash, access } = ctx;
    const raw = await request.text();
    if (raw.length > 12000) return fail('Dados muito longos.', 413);
    const body = JSON.parse(raw);
    if (body?.type === 'settings') {
      if (!access.can_configure) return fail('A configuração exige acesso administrativo.', 403);
      const { enabled, sensitivity, expressions, spaces, revision } = body;
      if (typeof enabled !== 'boolean' || !['low','balanced','high'].includes(sensitivity) ||
          !Array.isArray(spaces) || !spaces.every(space => surfaces.includes(space)) || new Set(spaces).size !== spaces.length ||
          !Array.isArray(expressions) || expressions.length > 40 || !expressions.every(expression =>
            typeof expression === 'string' && expression.trim().length >= 3 && expression.length <= 80 && /\p{L}/u.test(expression)) ||
          !Number.isSafeInteger(revision) || revision < 0) return fail('Confira os espaços, a sensibilidade e as expressões.', 400);
      const audit = JSON.stringify({ enabled, sensitivity, spaces, expressionCount: expressions.length });
      const results = await db.batch([
        db.prepare(`UPDATE nookcare_settings SET enabled=?,surfaces=?,sensitivity=?,expressions=?,revision=revision+1
          WHERE id=1 AND revision=? AND EXISTS(SELECT 1 FROM d1_nookcare_staff WHERE token_hash=? AND can_configure=1)`)
          .bind(Number(enabled),JSON.stringify(spaces),sensitivity,JSON.stringify([...new Set(expressions.map(value => value.trim()))]),revision,hash),
        db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
          SELECT ?,user_id,'nookcare.settings','nookcare_settings','1',? FROM d1_nookcare_staff WHERE token_hash=? AND changes()>0`)
          .bind(crypto.randomUUID(),audit,hash),
      ]);
      return results[0].meta.changes ? careResponse({ ok: true }) : fail('A configuração mudou. Recarregue para editar.', 409);
    }
    if (!access.can_decide) return fail('Você não tem permissão para decidir ocorrências.', 403);
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!body || typeof body.id !== 'string' || !caseId.test(body.id) ||
        !decisions.includes(body.decision) || reason.length < 10 || reason.length > 1000) return fail('Informe a ação e uma justificativa de 10 a 1.000 caracteres.', 400);
    const result = await decideCase(db,hash,body.id,body.decision as Decision,reason);
    if (!result) return fail('A ocorrência mudou ou o conteúdo ficou indisponível. Recarregue para continuar.', 409);
    if (result.removed.length) await removeFeedAttachments(result.removed,true).catch(() => undefined);
    if (result.released?.kind === 'post' && !result.released.input.parts) {
      await notifyApprovedFeedMentions(db,result.item.author_id,result.released.input.body,result.item.content_id);
    } else if (result.released?.kind === 'comment') {
      await notifyApprovedFeedMentions(db,result.item.author_id,result.released.text,result.released.post,result.item.content_id);
    }
    return careResponse({ ok: true });
  } catch {
    return fail('Não foi possível concluir a ação.', 503);
  }
}
