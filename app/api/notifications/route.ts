import { chatNotificationColumns, chatNotificationJoin, devicePreview } from '@/lib/notifications/device-preview.mjs';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedUserContext } from '@/lib/auth/session';

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);
const showsNotification = "n.notification_type <> 'nook_mural_post' AND NOT EXISTS (SELECT 1 FROM reader_hidden_notifications hidden WHERE hidden.id=n.id)";

const messageTypes = ['chat_message', 'chat_request'];
const chatTypeSql = "notification_type IN ('chat_message','chat_request')";
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUserContext();
    if (!user) return NextResponse.json({ error: 'Entre na sua conta.' }, { status: 401, headers: noStore });
    const params = new URL(request.url).searchParams;
    const summary = params.get('summary') === '1';
    const section = params.get('section');
    const sectionSql = section === 'messages' ? ` AND n.${chatTypeSql}` : section === 'general' ? ` AND NOT (n.${chatTypeSql})` : '';
    const db = getD1PreviewDatabase('auth');
    if (db) {
      if (params.get('device') === '1') {
        const notices = await db.prepare(`SELECT n.id,n.notification_type,n.title,n.body,n.href,COUNT(*) OVER () AS unread_count,${chatNotificationColumns}
          FROM user_notifications n JOIN d1_social_actors a ON a.user_id=n.user_id
          ${chatNotificationJoin}
          WHERE a.token_hash=? AND n.read_at IS NULL AND ${showsNotification}
            AND n.created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days')
            AND (n.notification_type<>'chat_message' OR message.id IS NOT NULL)
          ORDER BY n.created_at DESC,n.id DESC LIMIT 20`).bind(user.sessionTokenHash)
          .all<Parameters<typeof devicePreview>[0] & {unread_count:number}>();
        if (!notices.success) throw Error('Unable to load device notifications');
        const items = await Promise.all(notices.results.map(item => devicePreview(item, process.env.CHAT_ENCRYPTION_KEY_V2)));
        return NextResponse.json({ account: user.userId, items, unread_count:notices.results[0]?.unread_count ?? 0 }, { headers: noStore });
      }
      if (summary) {
        const count = await db.prepare(`SELECT count(*) AS unread_count FROM (
          SELECT n.read_at FROM user_notifications n JOIN d1_social_actors a ON a.user_id=n.user_id
          WHERE a.token_hash=? AND ${showsNotification}${sectionSql} ORDER BY n.created_at DESC,n.id DESC LIMIT 50
        ) WHERE read_at IS NULL`).bind(user.sessionTokenHash).first<{ unread_count: number }>();
        return NextResponse.json({ unread_count: count?.unread_count ?? 0 }, { headers: noStore });
      }
      const previews = section === 'messages' || params.get('previews') === '1';
      const result = await db.prepare(`SELECT n.id,n.notification_type,n.title,n.body,n.href,n.created_at,n.read_at,n.actor_id,
        ${previews ? chatNotificationColumns + ',' : ''}
        CASE WHEN p.id IS NULL THEN NULL ELSE json_object('id',p.id,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,
          'verified',json(CASE WHEN p.display_verified THEN 'true' ELSE 'false' END),
          'is_official',json(CASE WHEN p.is_official THEN 'true' ELSE 'false' END)) END AS actor
        FROM user_notifications n JOIN d1_social_actors a ON a.user_id=n.user_id
        LEFT JOIN d1_profiles_with_badges p ON p.id=n.actor_id AND p.moderation_hidden_at IS NULL
        ${previews ? chatNotificationJoin : ''}
        WHERE a.token_hash=? AND ${showsNotification}${sectionSql} ORDER BY n.created_at DESC,n.id DESC LIMIT 50`).bind(user.sessionTokenHash)
        .all<Parameters<typeof devicePreview>[0] & {read_at:string|null;actor:string|null}>();
      if (!result.success) throw Error('Unable to read notifications');
      const unread_count = result.results.filter(item => !item.read_at).length;
      const notifications = await Promise.all(result.results.map(async row => {
        const { body_cipher, message_id, thread_id, media_type, is_sticker, author_name, author_username, actor, ...item } = row;
        const preview = item.notification_type === 'chat_message' && message_id
          ? await devicePreview({ ...item, body_cipher, message_id, thread_id, media_type, is_sticker, author_name, author_username }, process.env.CHAT_ENCRYPTION_KEY_V2)
          : null;
        return { ...item, body:preview?.body ?? item.body, actor:actor ? JSON.parse(actor) : null };
      }));
      return NextResponse.json({ unread_count, notifications }, { headers: noStore });
    }
    if (summary) {
      const { data, error } = await supabase.from('user_notifications')
        .select('read_at')
        .eq('user_id', user.userId)
      .neq('notification_type', 'nook_mural_post')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return NextResponse.json({
        unread_count: (data || []).filter(item => !item.read_at).length,
      }, { headers: noStore });
    }
    let itemsQuery = supabase.from('user_notifications')
      .select('id, notification_type, title, body, href, created_at, read_at, actor_id')
      .eq('user_id', user.userId)
      .neq('notification_type', 'nook_mural_post')
      .order('created_at', { ascending: false })
      .limit(50);
    if (section === 'messages') itemsQuery = itemsQuery.in('notification_type', messageTypes);
    if (section === 'general') itemsQuery = itemsQuery.not('notification_type', 'in', '(' + messageTypes.join(',') + ')');
    const { data, error } = await itemsQuery;
    if (error) throw error;
    const ids=[...new Set((data||[]).map(n=>n.actor_id).filter(Boolean))];
    const actors=ids.length?await supabase.from('profiles').select('id,username,display_name,avatar_url').in('id',ids).is('moderation_hidden_at',null):{data:[],error:null};
    if(actors.error)throw actors.error;
    return NextResponse.json({
      notifications: (data||[]).map(n=>({...n,actor:(actors.data||[]).find(a=>a.id===n.actor_id)||null})),
      unread_count: (data || []).filter((item) => !item.read_at).length,
    }, { headers: noStore });
  } catch (error) {
    console.error('GET /api/notifications:', error);
    return NextResponse.json({ error: 'Não foi possível carregar as notificações.' }, { status: 500, headers: noStore });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getAuthenticatedUserContext();
    if (!user) return NextResponse.json({ error: 'Entre na sua conta.' }, { status: 401, headers: noStore });
    const body = await request.json();
    const section = body?.section;
    const sectionSql = section === 'messages' ? ` AND ${chatTypeSql}` : section === 'general' ? ` AND NOT (${chatTypeSql})` : '';
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403, headers: noStore });
      const id = body?.all === true ? null : body?.id ?? undefined;
      if (id !== null && typeof id !== 'string') return NextResponse.json({ error: 'Notificação inválida.' }, { status: 400, headers: noStore });
      const result = await db.prepare(`UPDATE user_notifications SET read_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE user_id=(SELECT user_id FROM d1_social_actors WHERE token_hash=?1)
        AND read_at IS NULL AND (?2 IS NULL OR id=?2)${sectionSql}`).bind(user.sessionTokenHash,id).run();
      if (!result.success) throw Error('Unable to update notifications');
      return NextResponse.json({ updated: true }, { headers: noStore });
    }
    let query = supabase.from('user_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.userId)
      .neq('notification_type', 'nook_mural_post')
      .is('read_at', null);
    if (body?.all !== true) {
      if (typeof body?.id !== 'string') return NextResponse.json({ error: 'Notificação inválida.' }, { status: 400, headers: noStore });
      query = query.eq('id', body.id);
    }
    if (section === 'messages') query = query.in('notification_type', messageTypes);
    if (section === 'general') query = query.not('notification_type', 'in', '(' + messageTypes.join(',') + ')');
    const { error } = await query;
    if (error) throw error;
    return NextResponse.json({ updated: true }, { headers: noStore });
  } catch (error) {
    console.error('PATCH /api/notifications:', error);
    return NextResponse.json({ error: 'Não foi possível atualizar a notificação.' }, { status: 500, headers: noStore });
  }
}
