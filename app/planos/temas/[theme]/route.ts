import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { canTestPlans } from '@/lib/plans/pilot-access';

export const dynamic = 'force-dynamic';

const cacheControl = { 'Cache-Control': 'private, no-store' };

function notFound() {
  return new Response(null, { status: 404, headers: cacheControl });
}

export async function GET(request: Request, { params }: { params: Promise<{ theme: string }> }) {
  const db = getD1PreviewDatabase('auth');
  if (!db) return notFound();
  const viewer = await getAuthenticatedUserContext();
  if (!canTestPlans(viewer?.userId)) return notFound();

  const { theme } = await params;
  const asset = await db.prepare('SELECT svg FROM plans_pilot_theme_assets WHERE slug = ?')
    .bind(theme).first<{ svg: string }>();
  if (!asset) return notFound();

  const still = new URL(request.url).searchParams.get('movimento') === '0';
  return new Response(still ? asset.svg.replace(/<style>[\s\S]*?<\/style>/, '') : asset.svg, {
    headers: {
      ...cacheControl,
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
