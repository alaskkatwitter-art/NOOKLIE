import { NextResponse } from 'next/server';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1Auth } from '@/lib/database/d1-auth';
import { GET as profile } from '@/app/api/auth/me/route';
import { GET as feed } from '@/app/api/feed/route';
const headers = {'Cache-Control':'private, no-store', Vary:'Cookie'};
export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const hash = await getSessionTokenHash();
    if (!db || !hash) return NextResponse.json({error:'Sessão indisponível.'},{status:401,headers});
    const session = await d1Auth(db).session(hash);
    if (!session) return NextResponse.json({error:'Sessão inválida.'},{status:401,headers});
    const allowed = (process.env.NOOKLIE_NATIVE_PILOT_IDS || '').split(',').map(x=>x.trim()).filter(Boolean);
    if (allowed.length !== 4 || new Set(allowed).size !== 4 || !allowed.includes(session.user_id)) return NextResponse.json({error:'Piloto restrito.'},{status:403,headers});
    const admin = await db.prepare('SELECT 1 FROM platform_admins WHERE user_id = ?').bind(session.user_id).first();
    if (!admin) return NextResponse.json({error:'Piloto restrito.'},{status:403,headers});
    const resource = new URL(request.url).searchParams.get('resource');
    if (resource === 'profile') return profile(request);
    if (resource === 'feed') return feed(request);
    return NextResponse.json({error:'Recurso inválido.'},{status:400,headers});
  } catch {
    return NextResponse.json({error:'Piloto indisponível.'},{status:503,headers});
  }
}
