import { privateHeaders, sameOrigin } from '@/lib/chat/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { configuredDonationTotal, currentDonationMonth, donationTotal } from '@/lib/database/d1-donation-month';
import { getD1PreviewDatabase } from '@/lib/database/preview';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
const owner = 'be272a49-1f7b-49ca-998f-d265029f4b34';
const authorized = `SELECT a.user_id FROM d1_social_actors a JOIN platform_admins p ON p.user_id=a.user_id
  WHERE a.token_hash=?1 AND a.user_id=?2`;

async function access() {
  const db = getD1PreviewDatabase('auth');
  const hash = await getSessionTokenHash();
  if (!db || !hash || !await db.prepare(authorized).bind(hash,owner).first()) return null;
  return { db, hash };
}

export async function GET() {
  try {
    const ctx = await access();
    if (!ctx) return reply({ error: 'Área restrita à administração responsável pelas doações.' },403);
    const month = currentDonationMonth();
    return reply({ month, total: await donationTotal(ctx.db,month) });
  } catch {
    return reply({ error: 'Não foi possível consultar o total.' },503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' },403);
  try {
    const ctx = await access();
    if (!ctx) return reply({ error: 'Área restrita à administração responsável pelas doações.' },403);
    const month = currentDonationMonth();
    const body = await request.json().catch(() => null);
    if (body?.month !== month) return reply({ error: 'O mês mudou. Atualize a página antes de registrar.' },409);
    if (typeof body.amount !== 'string' || !/^\d{1,6}(?:[,.]\d{1,2})?$/.test(body.amount) ||
      (body.mode !== 'add' && body.mode !== 'replace')) return reply({ error: 'Informe um valor válido em reais.' },400);
    const amount = Math.round(Number(body.amount.replace(',','.')) * 100);
    if (body.mode === 'add' && !amount) return reply({ error: 'O valor da doação deve ser maior que zero.' },400);
    if (body.mode === 'replace' && body.expected !== null &&
      (!Number.isSafeInteger(body.expected) || body.expected < 0)) return reply({ error: 'O total anterior é inválido.' },400);
    const fallback = configuredDonationTotal(month);
    const saved = await ctx.db.prepare(`INSERT INTO donation_months(month,total_cents,updated_by)
      SELECT ?3,?4 + CASE WHEN ?5='add' THEN coalesce(?6,0) ELSE 0 END,user_id FROM (${authorized})
      WHERE ?5='add' OR coalesce((SELECT total_cents FROM donation_months WHERE month=?3),?6) IS ?7
      ON CONFLICT(month) DO UPDATE SET total_cents=CASE WHEN ?5='add' THEN donation_months.total_cents+?4 ELSE ?4 END,
        updated_by=excluded.updated_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      RETURNING total_cents`).bind(ctx.hash,owner,month,amount,body.mode,fallback,body.expected ?? null).first<{ total_cents: number }>();
    return saved ? reply({ month, total:saved.total_cents }) : reply({ error: 'O total mudou em outra aba. Atualize a página antes de corrigir.' },409);
  } catch {
    return reply({ error: 'Não foi possível registrar o valor.' },503);
  }
}
