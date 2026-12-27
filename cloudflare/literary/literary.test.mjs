import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { rank } from "./rank.js";

test("Classifica o histórico e protege citações e conteúdo sensível no momento da gravação", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE profiles(id TEXT PRIMARY KEY);
 CREATE TABLE stories(id TEXT PRIMARY KEY,rating TEXT);
 CREATE TABLE nook_posts(id TEXT PRIMARY KEY,user_id TEXT,body TEXT,story_id TEXT,news_slug TEXT,quote_post_id TEXT);
 INSERT INTO profiles VALUES('u');
 INSERT INTO stories VALUES('s','18');
 INSERT INTO nook_posts VALUES('1','u','fanfic',NULL,NULL,NULL),('2','u','bom dia',NULL,NULL,NULL),('3','u','obra','s',NULL,NULL);`);
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  db.exec(schema);
  db.exec(`INSERT INTO literary_intent VALUES('u',4,1,'abc',unixepoch()+5);
 INSERT INTO nook_posts VALUES('4','u','novo',NULL,NULL,NULL);
 DELETE FROM literary_intent;
 INSERT INTO nook_posts VALUES('5','u','citação',NULL,NULL,'4');
 UPDATE nook_posts SET body='18+' WHERE id='2';`);
  db.exec(schema);
  assert.deepEqual(
    db
      .prepare("select * from literary_visibility order by id")
      .all()
      .map((r) => [r.category, r.sensitive]),
    [
      [2, 0],
      [7, 1],
      [1, 1],
      [4, 1],
      [7, 1],
    ],
  );
  assert.throws(() =>
    db.exec(
      "insert into literary_settings(profile,adult,enabled) values('u',0,1)",
    ),
  );
  db.close();
});
test("Prioriza interesses e abre espaço para autores menos seguidos sem perder publicações", () => {
  const posts = Array.from({ length: 10 }, (_, id) => ({
    id,
    user_id: id,
    body: id === 6 ? "fantasia" : "",
  }));
  const signals = posts.map(({ id }) => ({
    id,
    followers: id === 9 ? 2 : 100,
  }));
  const ordered = rank(posts, signals, "fantasia");
  assert.equal(ordered[0].id, 6);
  assert.equal(ordered[4].id, 9);
  assert.equal(new Set(ordered).size, posts.length);
});
