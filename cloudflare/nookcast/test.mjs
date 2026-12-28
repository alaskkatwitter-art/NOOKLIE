import worker from "./dist.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const db = new DatabaseSync(":memory:");
db.exec(
  `create table profiles(id text primary key,user_id,username,moderation_hidden_at,is_private);
create table stories(id text primary key,author_id,title,created_at,rating,moderation_hidden_at,work_has_ai,cover_has_ai);
create view released_stories as select * from stories where 0;
create table user_notifications(id,user_id,notification_type,title,body,href);
create table auth_accounts(id,account_status);
create table reader_ai_filters(user_id);
create table chat_blocks(blocker_id,blocked_id);
create table d1_social_actors(token_hash,profile_id);
insert into stories values('s','author','Livro',0,'Livre',null,0,0);` +
    readFileSync("schema.sql", "utf8"),
);
for (const x of ["author", "first", "second", "other"]) {
  db.prepare("insert into profiles values(?,?,?,null,0)").run(x, x, x);
  db.prepare("insert into auth_accounts values(?,'active')").run(x);
  db.prepare("insert into d1_social_actors values(?,?)").run(
    createHash("sha256").update(x).digest("hex"),
    x,
  );
}
const DB = {
  prepare: (q) => ({
    bind: (...v) => {
      const args = [],
        st = db.prepare(
          q.replace(/\?(\d+)?/g, (_, n) => {
            args.push(v[n ? n - 1 : args.length]);
            return "?";
          }),
        );
      return {
        first: () => st.get(...args),
        all: () => ({ results: st.all(...args) }),
        run: () => ({ meta: st.run(...args) }),
      };
    },
  }),
  batch: (items) => items.map((i) => i.run()),
};
const origin = "https://nooklie.app",
  url = origin + "/nookcast";
const call = (who, body, path = "?id=s") =>
  worker.fetch(
    new Request(url + "/api" + path, {
      headers: {
        origin,
        cookie: "toriland_session=" + who,
        "content-type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify({ ...body, viewer: who }),
    }),
    { DB },
  );
assert.equal((await call("none")).status, 401);
const { chromium } = createRequire(import.meta.url)("playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(3500);
  let who = "author";
  page.on("pageerror", (e) => console.log(e.message));
  page.on("dialog", (d) => d.accept());
  await page.route("**/*", async (route) => {
    const q = route.request();
    const r = await worker.fetch(
      new Request(q.url(), {
        method: q.method(),
        headers: { ...q.headers(), cookie: "toriland_session=" + who },
        body: q.postData(),
      }),
      { DB },
    );
    const body = await r.text();
    if (!r.ok) console.log(body);
    await route.fulfill({
      status: r.status,
      headers: Object.fromEntries(r.headers),
      body,
    });
  });
  await page.goto(url + "?tab=create");
  await page.selectOption("select", "s");
  await page.fill("[name=title]", "Teste");
  await page.fill("[name=pitch]", "História");
  await page.fill("[name=roles]", "Rival");
  await page.click("button[type=submit]");
  await page.waitForSelector("#elenco");
  who = "first";
  await page.goto(url);
  await page.click("article");
  await page.fill("[name=name]", "Ana");
  await page.locator("textarea").first().fill("privado");
  await page.locator("textarea").last().fill("segredo");
  await page.click("button[type=submit]");
  await page.waitForSelector("details");
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    true,
  );
  const entry = { action: "apply", role: 0, name: "Bia", answers: ["a", "b"] };
  assert.equal((await call("first", entry)).status, 409);
  assert.equal((await call("second", entry)).status, 200);
  assert.equal((await call("other", { action: "close" })).status, 403);
  assert.ok(!(await (await call("other")).text()).includes("segredo"));
  who = "author";
  await page.reload();
  await page.locator("[data-action=yes]").first().click();
  await page.waitForSelector("#elenco b");
  const next = (await (await call(who)).json()).entries[0].id;
  assert.equal((await call(who, { action: "yes", entry: next })).status, 409);
  assert.equal((await call(who, { action: "no", entry: next })).status, 200);
  assert.equal(
    db.prepare("select count(*) n from user_notifications").get().n,
    2,
  );
  const data = await (await call("other")).json();
  assert.deepEqual(data.cast, [{ name: "Ana", role: 0 }]);
  assert.equal(data.entries.length, 0);
  assert.equal((await call("other", entry)).status, 409);
  db.exec("insert into chat_blocks values('author','other')");
  assert.equal((await call("other")).status, 404);
  console.log("OK");
} finally {
  await browser.close();
}
