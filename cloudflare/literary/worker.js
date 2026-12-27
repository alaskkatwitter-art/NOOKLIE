import origin from "./origin.js";
import script from "./client.txt";
import { readD1Feed } from "../../lib/database/d1-feed-read";
import { normalizeHashtag } from "../../lib/social/feed-links";
import { rank } from "./rank";
const headers = { "cache-control": "private,no-store", vary: "Cookie" };
const json = (data, status = 200) => Response.json(data, { headers, status });
const error = (status = 404, msg = "Conteúdo indisponível.") =>
  json({ error: msg }, status);
const valid = /^[a-f0-9-]{36}$/i;
async function actor(req, db) {
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1];
  if (!token) return null;
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  return db
    .prepare(
      `select a.profile_id id,a.token_hash hash,s.adult,s.enabled,s.blur,s.hidden,s.topics,s.declared
 from d1_social_actors a left join literary_settings s on s.profile=a.profile_id where a.token_hash=?`,
    )
    .bind(hash)
    .first();
}
async function preferences(req, db, a) {
  if (req.method === "GET") {
    const { hash, declared, ...prefs } = a;
    return json({
      ...prefs,
      canDeclare:
        a.adult === null ||
        (!a.adult && Date.now() / 1000 - declared >= 2592000),
    });
  }
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== "https://nooklie.app" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error(403);
  const body = await req.text();
  if (body.length > 2000) return error(413);
  const b = JSON.parse(body);
  if (b.action === "reset")
    await db
      .prepare("delete from literary_actions where profile=?")
      .bind(a.id)
      .run();
  else if (
    ["yes", "no", "less", "mute"].includes(b.action) &&
    valid.test(b.post)
  ) {
    const { posts } = await readD1Feed(
      db,
      a.hash,
      false,
      "",
      null,
      1,
      undefined,
      b.post,
      undefined,
      undefined,
      { section: "all", adult: !!a.enabled },
    );
    if (!posts.length) return error();
    await db
      .prepare(
        "insert or replace into literary_actions(profile,post,action) values(?,?,?)",
      )
      .bind(a.id, b.post, b.action)
      .run();
  } else {
    if (
      typeof b.adult !== "boolean" ||
      typeof b.topics !== "string" ||
      b.topics.length > 250
    )
      return error(400);
    const result = await db
      .prepare(
        `insert into literary_settings(profile,adult,enabled,blur,hidden,topics) values(?,?,?,?,?,?)
 on conflict(profile) do update set adult=excluded.adult,enabled=excluded.enabled,blur=excluded.blur,hidden=excluded.hidden,topics=excluded.topics,
 declared=case when adult<>excluded.adult then unixepoch() else declared end
 where adult=excluded.adult or (adult=0 and declared<=unixepoch()-2592000)`,
      )
      .bind(
        a.id,
        +b.adult,
        +(b.adult && !!b.enabled),
        +(b.blur !== false),
        +!!b.hidden,
        b.topics,
      )
      .run();
    if (!result.meta.changes)
      return error(403, "Não é possível alterar a faixa etária agora.");
  }
  return json({ ok: true });
}
async function feed(db, a, q) {
  const club = q.get("club"),
    scope = q.get("scope"),
    following = scope === "following",
    tag = normalizeHashtag(q.get("tag") || "");
  if (
    (q.get("tag") && !tag) ||
    (scope && !["following", "community"].includes(scope))
  )
    return error(400);
  if (
    club &&
    (!valid.test(club) ||
      !(await db
        .prepare(
          "select 1 from writing_club_members where club_id=? and profile_id=? and status='active'",
        )
        .bind(club, a.id)
        .first()))
  )
    return error(403);
  const cursor = q.get("before")?.match(/^(\d{1,15}):(post:[0-9a-f-]{36})$/);
  if (q.get("before") && !cursor) return error(400);
  const section =
    club || following || tag
      ? "all"
      : scope === "community"
        ? "general"
        : "books";
  const data = await readD1Feed(
    db,
    a.hash,
    following,
    tag,
    cursor ? { time: +cursor[1], key: cursor[2] } : null,
    20,
    undefined,
    undefined,
    undefined,
    club || undefined,
    { section, adult: !!a.enabled },
  );
  if (!data.posts.length) return json(data);
  const ids = JSON.stringify(data.posts.map((p) => p.id));
  if (section !== "books") {
    const { results } = await db
      .prepare(
        "select id,category,sensitive from literary_visibility where id in(select value from json_each(?))",
      )
      .bind(ids)
      .all();
    for (const p of data.posts) {
      const m = results.find((x) => x.id === p.id);
      p.category = m?.category;
      p.sensitive = !!m?.sensitive;
    }
    return json(data);
  }
  const { results } = await db
    .prepare(
      `with history as materialized (
 select p.user_id,p.hashtags,m.category,case l.action when 'yes' then 4 when 'less' then -3 when 'no' then -5 else 1 end points
 from (select post,action from (select post,action from literary_actions where profile=?1 order by stamp desc limit 40) union all select post_id,'like' from (select post_id from nook_post_reactions where user_id=?1 order by created_at desc limit 40) union all select post_id,'save' from (select post_id from nook_saved_posts where user_id=?1 order by created_at desc limit 40)) l
 join nook_posts p on p.id=l.post join literary_posts m on m.post=p.id),
 recent as materialized (select s.id,s.primary_genre,s.fandom from reading_progress r join stories s on s.id=r.story_id where r.user_id=?1 order by r.updated_at desc limit 30)
 select p.id,v.category,v.sensitive,s.primary_genre genre,s.fandom,p.hashtags tags,
 exists(select 1 from follows where follower_id=?1 and following_id=p.user_id) followed,
 (select count(*) from (select 1 from follows where following_id=p.user_id limit 30)) followers,
 exists(select 1 from recent where id=p.story_id) reading,
 (exists(select 1 from recent where primary_genre=s.primary_genre or fandom=nullif(s.fandom,'')) or exists(select 1 from discovery_preferences f,json_each(f.favorite_fandoms) j where f.user_id=(select user_id from profiles where id=?1) and j.value=s.fandom)) affinity,
 min(4,(select count(*) from history where points=1 and user_id=p.user_id)) likes,
 coalesce((select sum(points) from history where (points<>1 and category=v.category) or exists(select 1 from json_each(history.hashtags) h join json_each(p.hashtags) t on t.value=h.value)),0) weight
 from nook_posts p join literary_visibility v on v.id=p.id left join stories s on s.id=p.story_id where p.id in(select value from json_each(?2))`,
    )
    .bind(a.id, ids)
    .all();
  for (const p of data.posts) {
    const s = results.find((r) => r.id === p.id);
    p.category = s?.category;
    p.sensitive = !!s?.sensitive;
  }
  if (section === "books")
    data.posts = rank(data.posts, results, a.topics || "");
  return json(data);
}
async function publish(req, db, a) {
  const category = Number(req.headers.get("x-literary-category")),
    sensitive = +(req.headers.get("x-literary-sensitive") === "1");
  if (
    !a ||
    req.headers.get("origin") !== "https://nooklie.app" ||
    !Number.isInteger(category) ||
    category < 1 ||
    category > 7 ||
    (sensitive && !a.enabled)
  )
    return error(403, "Confira a categoria e suas preferências de idade.");
  const nonce = crypto.randomUUID();
  const lock = await db
    .prepare(
      `insert into literary_intent values(?,?,?,?,unixepoch()+180) on conflict(profile) do update set category=excluded.category,sensitive=excluded.sensitive,nonce=excluded.nonce,expires=excluded.expires where expires<unixepoch()`,
    )
    .bind(a.id, category, sensitive, nonce)
    .run();
  if (!lock.meta.changes) return error(409, "Aguarde o envio anterior.");
  try {
    return await fetch(req);
  } finally {
    await db
      .prepare("delete from literary_intent where profile=? and nonce=?")
      .bind(a.id, nonce)
      .run()
      .catch(() => {});
  }
}
async function guardMedia(db, q) {
  const bucket = q.get("bucket"),
    path = q.get("path") || "";
  if (
    !["chapter-media", "nook-media", "stories", "story-covers"].includes(bucket)
  )
    return false;
  const base =
    "https://fwwgoyburkdybbqmvljk.supabase.co/storage/v1/object/public/" +
    bucket +
    "/";
  const keys = [
    "/api/content-media?" + new URLSearchParams({ bucket, path }),
    base + path,
    base + path.split("/").map(encodeURIComponent).join("/"),
  ];
  const sql =
    bucket === "nook-media"
      ? `select 1 from literary_visibility where sensitive and id in(
 select post_id from nook_post_media where media_url in(?1,?2,?3) union select id from nook_posts where image_url in(?1,?2,?3)
 union select post_id from nook_comments where image_url in(?1,?2,?3) union select post_id from nook_post_revisions where image_url in(?1,?2,?3))`
      : bucket === "story-covers"
        ? "select 1 from stories where rating='18' and cover_url in(?1,?2,?3)"
        : `select 1 from chapters c join stories s on s.id=c.story_id where s.rating='18' and (c.banner_url in(?1,?2,?3) or c.id in(select chapter_id from chapter_media where media_url in(?1,?2,?3)))`;
  return db
    .prepare(sql)
    .bind(...keys)
    .first();
}
async function filterResponse(r, db, adult) {
  if (!r.ok || !r.headers.get("content-type")?.includes("application/json"))
    return r;
  const body = await r.json(),
    ids = new Set();
  const keys = [
    "id",
    "story_id",
    "post_id",
    "storyId",
    "postId",
    "quote_post_id",
    "pinned_story_id",
  ];
  function collect(x) {
    if (typeof x === "string" && valid.test(x)) ids.add(x);
    if (x && typeof x === "object") Object.values(x).forEach(collect);
  }
  collect(body);
  const blocked = new Set(),
    marked = new Set();
  for (let i = 0, arr = [...ids]; i < arr.length; i += 1000) {
    const { results } = await db
      .prepare(
        `select id from stories where rating='18' and id in(select value from json_each(?1))
 union all select id from literary_visibility where sensitive and id in(select value from json_each(?1))`,
      )
      .bind(JSON.stringify(arr.slice(i, i + 1000)))
      .all();
    for (const row of results) (adult ? marked : blocked).add(row.id);
  }
  function clean(x) {
    if (Array.isArray(x)) return x.map(clean).filter((v) => v !== null);
    if (!x || typeof x !== "object") return blocked.has(x) ? null : x;
    if (
      !adult &&
      (String(x.rating) === "18" ||
        keys.slice(0, -1).some((k) => blocked.has(x[k])))
    )
      return null;
    if (marked.has(x.id) && "body" in x) x.sensitive = true;
    for (const k in x) x[k] = clean(x[k]);
    return x;
  }
  if (body?.post?.id && blocked.has(body.post.id)) return error();
  const result = clean(body);
  return result ? json(result, r.status) : error();
}
async function route(req, { DB: db }) {
  const url = new URL(req.url),
    p = decodeURIComponent(url.pathname).replace(/\/+$/, ""),
    q = url.searchParams;
  if (p === "/literary.js")
    return new Response(script, {
      headers: {
        "Content-Type": "application/javascript;charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  if (p === "/api/literary") {
    const a = await actor(req, db);
    return a ? preferences(req, db, a) : error(401, "Entre na sua conta.");
  }
  if (
    req.method === "POST" &&
    /^\/api\/nook-posts(\/(reposts|attachments|nookreads))?$/.test(p) &&
    req.headers.has("x-literary-category")
  )
    return publish(req, db, await actor(req, db));
  if (req.method !== "GET") return fetch(req);
  if (p === "/api/feed") {
    const a = await actor(req, db);
    return a ? feed(db, a, q) : error(401, "Não autenticado.");
  }
  const direct = p.match(
    /^\/api\/(chapters|stories|nook-posts)\/([0-9a-f-]{36})(?:\/|$)/i,
  );
  const catalog =
    /^\/api\/(stories|chapters|reading-lists|events|tags|public-profile|public-showcase|upcoming-updates|explore|discovery|library|nook-posts|nook-comments|reading-progress|notifications|comments|reader|story-connections)(\/|$)/.test(
      p,
    );
  if (
    catalog ||
    p === "/api/content-media" ||
    /^\/historia\/[0-9a-f-]{36}/i.test(p)
  ) {
    const a = await actor(req, db);
    if (!a?.enabled) {
      if (p === "/api/content-media" && (await guardMedia(db, q)))
        return error();
      if (direct || p.startsWith("/historia/")) {
        const id = direct?.[2]?.toLowerCase() || p.split("/")[2].toLowerCase();
        const row = await db
          .prepare(
            direct?.[1] === "nook-posts"
              ? "select 1 from literary_visibility where id=? and sensitive"
              : direct?.[1] === "chapters"
                ? "select author_id from chapters c join stories s on c.story_id=s.id where c.id=? and s.rating='18'"
                : "select author_id from stories where id=? and rating='18'",
          )
          .bind(id)
          .first();
        if (
          row &&
          !(
            a &&
            row.author_id === a.id &&
            q.get("editor") === "1" &&
            p === "/api/" + direct?.[1] + "/" + id
          )
        )
          return error(404, "Obra ou publicação indisponível para esta conta.");
        if (row) return fetch(req);
      }
      const post =
        q.get("post_id") ||
        (p === "/api/nook-posts/detail" ? q.get("id") : null);
      if (
        post &&
        (await db
          .prepare("select 1 from literary_visibility where id=? and sensitive")
          .bind(post)
          .first())
      )
        return error();
    }
    if (catalog && (!a?.enabled || p.startsWith("/api/nook-posts")))
      return filterResponse(await fetch(req), db, !!a?.enabled);
  }
  const response = await origin.fetch(req);
  if (
    response.status === 200 &&
    response.headers.get("content-type")?.includes("text/html")
  )
    return new HTMLRewriter()
      .on("head", {
        element(e) {
          e.prepend('<script src="/literary.js"></script>', { html: true });
        },
      })
      .transform(response);
  return response;
}
export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      console.error("literary", e.message?.slice(0, 170));
      return error(503, "Não foi possível carregar o conteúdo agora.");
    }
  },
};
