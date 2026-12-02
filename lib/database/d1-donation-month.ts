import type { NooklieD1 } from './d1';

const monthFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' });
export const currentDonationMonth = () => monthFormatter.format(new Date());

export function configuredDonationTotal(month: string) {
  const raw = process.env.NOOKLIE_DONATION_TOTAL_CENTS ?? '';
  const total = Number(raw);
  return month === process.env.NOOKLIE_DONATION_MONTH && /^\d+$/.test(raw) && Number.isSafeInteger(total) ? total : null;
}

export async function donationTotal(db: NooklieD1 | undefined, month: string) {
  const recorded = await db?.prepare('SELECT total_cents FROM donation_months WHERE month=?')
    .bind(month).first<{ total_cents: number }>();
  return recorded?.total_cents ?? configuredDonationTotal(month);
}
