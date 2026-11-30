import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1FollowActor, d1FollowState } from '@/lib/database/d1-follow-http';
import { NextResponse } from "next/server";
import { chatActor, chatDb, uuid, privateHeaders } from "@/lib/chat/server";
import { isPublicProfileVisible } from "@/lib/moderation/content-visibility";
export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const actor=await d1FollowActor(db);
      if (!actor) return new NextResponse(null,{status:401});
      const params=new URL(request.url).searchParams;
      const target=params.get('user_id') ?? '';
      const kind=params.get('kind');
      if (!uuid.test(target)||(kind!=='followers'&&kind!=='following')) return new NextResponse(null,{status:400});
      if (!(await d1FollowState(db,actor.hash,target))?.allowed) return new NextResponse(null,{status:404});
      const offset=Math.trunc(Math.max(0,Math.min(100000,Number(params.get('offset'))||0)));
      const result=await db.prepare(`WITH page AS (
        SELECT CASE WHEN ?1=1 THEN follower_id ELSE following_id END AS id FROM follows
        WHERE CASE WHEN ?1=1 THEN following_id ELSE follower_id END=?2 ORDER BY id LIMIT 50 OFFSET ?3
      ) SELECT page.id,p.username,p.display_name,p.avatar_url,p.display_verified AS verified,p.is_official,
        p.id=?4 AS self,
        EXISTS(SELECT 1 FROM follows WHERE follower_id=?4 AND following_id=p.id) AS following,
        EXISTS(SELECT 1 FROM follows WHERE follower_id=p.id AND following_id=?4) AS follows_you,
        EXISTS(SELECT 1 FROM follow_requests WHERE requester_id=?4 AND target_id=p.id) AS requested,
        p.moderation_hidden_at IS NULL AND a.account_status='active' AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE
          (b.blocker_id=?4 AND b.blocked_id=p.id) OR (b.blocker_id=p.id AND b.blocked_id=?4)) AS visible
        FROM page JOIN d1_profiles_with_badges p ON p.id=page.id JOIN auth_accounts a ON a.id=p.user_id ORDER BY page.id`)
        .bind(Number(kind==='followers'),target,offset,actor.id).all<{visible:number;verified:number;is_official:number; self:number; following:number; follows_you:number; requested:number}>();
      if (!result.success) throw Error('Unable to list follows');
      return NextResponse.json({people:result.results.filter(person=>person.visible).map(({visible,verified,is_official,self,following,follows_you,requested,...person})=>({
        ...person,verified:Boolean(verified),is_official:Boolean(is_official),self:Boolean(self),following:Boolean(following),follows_you:Boolean(follows_you),requested:Boolean(requested),
      })),next:result.results.length===50?offset+50:null},{headers:privateHeaders});
    }
    const actor = await chatActor();
    if (!actor) return new NextResponse(null, { status: 401 });
    const params = new URL(request.url).searchParams,
      target = params.get("user_id") || "",
      kind = params.get("kind");
    if (!uuid.test(target) || !["followers", "following"].includes(kind || ""))
      return new NextResponse(null, { status: 400 });
    if (!(await isPublicProfileVisible(chatDb, target, actor.profileId)))
      return new NextResponse(null, { status: 404 });
    const offset = Math.max(
      0,
      Math.min(100000, Number(params.get("offset")) || 0),
    );
    const followers = kind === "followers";
    const { data, error } = await chatDb
      .from("follows")
      .select("follower_id,following_id")
      .eq(followers ? "following_id" : "follower_id", target)
      .order(followers ? "follower_id" : "following_id")
      .range(offset, offset + 49);
    if (error) throw error;
    const ids = (data || []).map((r) =>
      followers ? r.follower_id : r.following_id,
    );
    if (!ids.length)
      return NextResponse.json(
        { people: [], next: null },
        { headers: privateHeaders },
      );
    // A private account's basic identity is public; its content remains protected.
    const profiles = await chatDb
      .from("profiles")
      .select("id,user_id,username,display_name,avatar_url, verified, is_official")
      .in("id", ids)
      .is("moderation_hidden_at", null);
    if (profiles.error) throw profiles.error;
    const [accounts, blocks, outgoing, incoming, pending] = await Promise.all([
      chatDb
        .from("auth_accounts")
        .select("id,account_status")
        .in(
          "id",
          (profiles.data || []).map((p) => p.user_id),
        ),
      chatDb
        .from("chat_blocks")
        .select("blocker_id,blocked_id")
        .or(
          `blocker_id.eq.${actor.profileId},blocked_id.eq.${actor.profileId}`,
        ),
      chatDb.from('follows').select('following_id').eq('follower_id', actor.profileId).in('following_id', ids),
      chatDb.from('follows').select('follower_id').eq('following_id', actor.profileId).in('follower_id', ids),
      chatDb.from('follow_requests').select('target_id').eq('requester_id', actor.profileId).in('target_id', ids),
    ]);
    if (outgoing.error || incoming.error || pending.error) throw Error('Unable to load follow state');
    if (accounts.error || blocks.error) throw accounts.error || blocks.error;
    const suspended = new Set(
      (accounts.data || [])
        .filter((a) => a.account_status === "suspended")
        .map((a) => a.id),
    );
    const blocked = new Set(
      (blocks.data || []).map((b) =>
        b.blocker_id === actor.profileId ? b.blocked_id : b.blocker_id,
      ),
    );
    const people = (profiles.data || [])
      .filter((p) => !suspended.has(p.user_id) && !blocked.has(p.id))
      .map(({ user_id: _accountId, ...p }) => ({
        ...p,
        self: p.id === actor.profileId,
        following: outgoing.data?.some(row => row.following_id === p.id),
        follows_you: incoming.data?.some(row => row.follower_id === p.id),
        requested: pending.data?.some(row => row.target_id === p.id),
      }));
    return NextResponse.json(
      { people, next: data?.length === 50 ? offset + 50 : null },
      { headers: privateHeaders },
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar a lista." },
      { status: 503, headers: privateHeaders },
    );
  }
}
