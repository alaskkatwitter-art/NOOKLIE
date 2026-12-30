const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; connect-src 'self'; img-src data: blob:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const json = (data, status = 200) => Response.json(data, { status, headers });
const clearPair = (a, b) => `NOT EXISTS(SELECT 1 FROM chat_blocks WHERE
(blocker_id=${a} AND blocked_id=${b}) OR (blocker_id=${b} AND blocked_id=${a}))`;
const source = ` FROM nookcast_calls c JOIN stories s ON s.id=c.id AND s.author_id=c.owner
 JOIN profiles p ON p.id=c.owner JOIN auth_accounts a ON a.id=p.user_id
 WHERE s.moderation_hidden_at IS NULL AND p.moderation_hidden_at IS NULL AND a.account_status='active'
 AND (p.id=?1 OR (p.is_private=0 AND ${clearPair("p.id", "?1")}
 AND ((coalesce(s.work_has_ai,0)=0 AND coalesce(s.cover_has_ai,0)=0)
 OR NOT EXISTS(SELECT 1 FROM reader_ai_filters WHERE user_id=(SELECT user_id FROM profiles WHERE id=?1)))))`;
const clean = (s, n) =>
  typeof s === "string" && s.trim().length <= n ? s.trim() : "";
const bad = (error = "Confira o preenchimento da ficha.", status = 400) =>
  json({ error }, status);
const conflict = () =>
  bad("Esta seleção mudou. Atualize a página e confira as vagas.", 409);
async function serve(req, { DB }) {
  const { pathname, searchParams: q } = new URL(req.url);
  if (req.method === "GET") {
    if (/^\/nookcast\/?$/.test(pathname))
      return new Response(PAGE.replace("</style>",()=>exeStyle(req)+"</style>"), {
        headers: { ...headers, "Content-Type": "text/html;charset=utf-8" },
      });
    if (pathname === "/nookcast/app.js")
      return new Response(APP, {
        headers: {
          ...headers,
          "Content-Type": "application/javascript;charset=utf-8",
        },
      });
  }
  if (pathname !== "/nookcast/api") return bad("Página inexistente.", 404);
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)toriland_session=([^;]+)/)?.[1];
  const login = () => bad("Entre para participar.", 401);
  if (!token) return login();
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const stmt = (sql, ...args) => DB.prepare(sql).bind(...args);
  const rows = async (...args) => (await stmt(...args).all()).results;
  const uid = (
    await stmt(
      "SELECT profile_id FROM d1_social_actors WHERE token_hash=?",
      hash,
    ).first()
  )?.profile_id;
  if (!uid) return login();
  const id = q.get("id"),
    get = req.method === "GET";
  if (
    !get &&
    (req.method !== "POST" ||
      req.headers.get("origin") !== "https://nooklie.app" ||
      req.headers.get("content-type") !== "application/json")
  )
    return bad("Acesso negado.", 403);
  if (!get && Number(req.headers.get("content-length")) > 100000) return bad();
  const b = get ? {} : await req.json().catch(() => null);
  if (!get && b?.viewer !== uid) return bad("Atualize sua sessão.", 403);
  if (!id) {
    if (get) {
      const tab = q.get("tab"),
        offset = Math.max(0, Number(q.get("offset")) | 0);
      if (tab === "create")
        return json({
          viewer: uid,
          stories: await rows(
            `SELECT s.id,s.title FROM stories s JOIN profiles p ON p.id=s.author_id WHERE p.id=? AND p.is_private=0 AND s.moderation_hidden_at IS NULL AND NOT EXISTS(SELECT 1 FROM nookcast_calls c WHERE c.id=s.id) ORDER BY s.created_at DESC`,
            uid,
          ),
        });
      const cond =
        tab === "mine"
          ? "c.owner=?1"
          : tab === "sent"
            ? "EXISTS(SELECT 1 FROM nookcast_entries WHERE story=c.id AND applicant=?1)"
            : "c.opened=1";
      return json({
        calls: await rows(
          `SELECT c.id,c.title,c.pitch,c.opened,c.roles,p.username,s.rating,
    (SELECT count(*) FROM nookcast_entries WHERE story=c.id AND status='yes') filled,
    (SELECT status FROM nookcast_entries WHERE story=c.id AND applicant=?1) state` +
            source +
            " AND " +
            cond +
            " ORDER BY c.created DESC,c.id LIMIT 21 OFFSET ?2",
          uid,
          offset,
        ),
      });
    }
    const { roles, questions } = b;
    if (
      b.action !== "create" ||
      !clean(b.story, 60) ||
      !clean(b.title, 90) ||
      !clean(b.pitch, 1500) ||
      !Array.isArray(roles) ||
      !roles.length ||
      roles.length > 15 ||
      roles.some(
        (r) =>
          !clean(r?.label, 80) || !Number.isInteger(r.n) || r.n < 1 || r.n > 30,
      ) ||
      !Array.isArray(questions) ||
      !questions.length ||
      questions.length > 12 ||
      questions.some((v) => !clean(v, 120))
    )
      return bad();
    const res = await stmt(
      `INSERT INTO nookcast_calls(id,owner,title,pitch,roles,questions,created)
    SELECT s.id,p.id,?,?,?,?,? FROM stories s JOIN profiles p ON p.id=s.author_id
    WHERE s.id=? AND p.id=? AND p.is_private=0 AND s.moderation_hidden_at IS NULL ON CONFLICT DO NOTHING`,
      b.title.trim(),
      b.pitch.trim(),
      JSON.stringify(roles.map(({ label, n }) => ({ label: label.trim(), n }))),
      JSON.stringify(questions.map((x) => x.trim())),
      Date.now(),
      b.story,
      uid,
    ).run();
    return res.meta.changes ? json({ id: b.story }) : conflict();
  }
  const c = await stmt(
    `SELECT c.*,p.username,s.rating,EXISTS(SELECT 1 FROM released_stories WHERE id=c.id) published` +
      source +
      " AND c.id=?2",
    uid,
    id,
  ).first();
  if (!c) return bad("Seleção indisponível.", 404);
  const owner = c.owner === uid,
    roles = JSON.parse(c.roles),
    questions = JSON.parse(c.questions);
  const allowed = ` FROM nookcast_entries e JOIN profiles p ON p.id=e.applicant JOIN auth_accounts a ON a.id=p.user_id
 WHERE e.story=?2 AND p.moderation_hidden_at IS NULL AND a.account_status='active' AND ${clearPair("p.id", "?1")}`;
  if (get) {
    const offset = Math.max(0, Number(q.get("offset")) | 0);
    const cast = await rows(
      "SELECT e.name,e.role" +
        allowed +
        " AND e.status='yes' ORDER BY e.created",
      uid,
      id,
    );
    const counts = await rows(
      "SELECT role,count(*) n FROM nookcast_entries WHERE story=? AND status='yes' GROUP BY role",
      id,
    );
    const entries = owner
      ? await rows(
          "SELECT e.id,e.name,e.role,e.answers,p.username" +
            allowed +
            " AND e.status='pending' ORDER BY e.created LIMIT 11 OFFSET ?3",
          uid,
          id,
          offset,
        )
      : await rows(
          "SELECT name,role,status,answers FROM nookcast_entries WHERE story=? AND applicant=?",
          id,
          uid,
        );
    return json({
      viewer: uid,
      owner,
      call: { ...c, roles, questions },
      entries,
      cast,
      counts,
    });
  }
  if (b.action === "apply" && !owner) {
    const r = roles[b.role];
    if (
      !Number.isInteger(b.role) ||
      !r ||
      !clean(b.name, 70) ||
      !Array.isArray(b.answers) ||
      b.answers.length !== questions.length ||
      b.answers.some((v) => !clean(v, 1500))
    )
      return bad();
    const result = await stmt(
      `INSERT INTO nookcast_entries(id,story,applicant,role,name,answers,created)
   SELECT ?3,c.id,?1,?4,?5,?6,?7` +
        source +
        ` AND c.id=?2 AND c.opened=1
   AND (SELECT count(*) FROM nookcast_entries WHERE story=c.id AND role=?4 AND status='yes')<?8 ON CONFLICT DO NOTHING`,
      uid,
      id,
      crypto.randomUUID(),
      b.role,
      b.name.trim(),
      JSON.stringify(b.answers),
      Date.now(),
      r.n,
    ).run();
    return result.meta.changes ? json({ id }) : conflict();
  }
  if (!owner) return bad("Somente o autor pode gerenciar esta seleção.", 403);
  if (["open", "close"].includes(b.action)) {
    await stmt(
      "UPDATE nookcast_calls SET opened=? WHERE id=? AND owner=?",
      Number(b.action === "open"),
      id,
      uid,
    ).run();
    return json({ id });
  }
  if (!["yes", "no"].includes(b.action) || !clean(b.entry, 40)) return bad();
  const e = await stmt(
    "SELECT e.role,p.user_id" + allowed + " AND e.id=?3 AND e.status='pending'",
    uid,
    id,
    b.entry,
  ).first();
  if (!e) return conflict();
  const accept = b.action === "yes";
  const [updated] = await DB.batch([
    stmt(
      `UPDATE nookcast_entries SET status=? WHERE story=? AND id=? AND status='pending'
   AND (?=0 OR (SELECT count(*) FROM nookcast_entries WHERE story=? AND role=? AND status='yes')<?)`,
      b.action,
      id,
      b.entry,
      +accept,
      id,
      e.role,
      roles[e.role].n,
    ),
    stmt(
      `INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
    SELECT ?,?,'nookcast',?,?,? WHERE changes()=1`,
      crypto.randomUUID(),
      e.user_id,
      accept
        ? "Seu personagem entrou no elenco!"
        : "Resultado da seleção • NookCast",
      accept ? c.title : "Seu personagem não foi selecionado em " + c.title,
      "/nookcast?id=" + id,
    ),
  ]);
  return updated.meta.changes ? json({ id }) : conflict();
}
export default {
  async fetch(req, env) {
    try {
      return await serve(req, env);
    } catch (err) {
      console.error(err.message);
      return bad("Não foi possível carregar o NookCast. Tente novamente.", 503);
    }
  },
};

function exeStyle(req){
 if(!/(?:^|;\s*)nooklie_exe=1(?:;|$)/.test(req.headers.get('cookie')||''))return ''
 return `
:root,body{color-scheme:light;--card:#eee;--line:#888;--accent:#161960;--pink:#161960;--muted:#444456;--up:inset 2px 2px white,inset -2px -2px #222,inset -3px -3px #858585;--in:inset 2px 2px #444,inset -2px -2px white,inset 3px 3px #888}
html{min-height:100%;background:radial-gradient(1px 1px at 23px 15px,white 99%,transparent) 0 0/81px 99px,linear-gradient(#464895,#a497d9 60%,#f9c5e2)}
body{max-width:1060px;margin:auto;font-family:Tahoma,Arial,sans-serif;background:#c4c4c4;color:#17172c;box-shadow:var(--up);min-height:100vh}
body header,.na>.row:first-child{padding:10px;background:#161960;color:white;font:bold 16px 'Courier New',monospace;box-shadow:var(--up)}
body header a:not(.btn),body .na>.row:first-child a{color:white}
body :is(.hero,.book,.edition,.empty,.slot,.answer,.member,article,dialog,.tools){background:#eee;color:#17172c;box-shadow:var(--in);border-radius:0}
body :is(.btn,button,.chip,.na .chip){background:#c4c4c4;color:#161960;box-shadow:var(--up);border:0;border-radius:0}
body :is(.primary,.active,button[aria-pressed=true]){background:#161960;color:white}
body :is(input,textarea,select){background:white;color:#17172c;box-shadow:var(--in);border-radius:0}
body :is(label,small,.intro,.meta,.eyebrow,.na p,.na small){color:#444456}
body .na :is(.link,h1,h2,h3,.edition a),body main a:not(.btn,.chip){color:#161960}
body .na>.row:first-child a.link{color:white}
`
}
