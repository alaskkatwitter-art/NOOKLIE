const posts = new Set([
  '/api/chat',
  '/api/comments',
  '/api/entre-nooks',
  '/api/news/comments',
  '/api/nook-comments',
  '/api/nook-posts',
  '/api/nook-posts/attachments',
  '/api/nook-posts/comments',
  '/api/nook-posts/media',
  '/api/nook-posts/reposts',
  '/api/profile/mural',
]);

export async function reprimandGate(request, db) {
  if (request.method !== 'POST') return null;
  const path = new URL(request.url).pathname.replace(/\/$/, '').toLowerCase();
  if (!posts.has(path)) return null;
  const cookie = /(?:^|;\s*)toriland_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('cookie') ?? '');
  if (!cookie) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cookie[1]));
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const restriction = await db.prepare(`SELECT r.expires_at FROM auth_sessions s
    JOIN d1_active_reprimand_restrictions r ON r.target_user_id=s.user_id AND r.level=3
    WHERE s.token_hash=? AND julianday(s.expires_at)>julianday('now')
    ORDER BY r.expires_at DESC LIMIT 1`).bind(hash).first();
  return restriction ? Response.json({
    error: 'Seu strike disciplinar restringe comentários, publicações e mensagens temporariamente.',
    expiresAt: restriction.expires_at,
  }, { status: 403, headers: { 'Cache-Control': 'private, no-store' } }) : null;
}
