import type { NooklieD1 } from './d1';

export async function readerHidesAiFanfiction(db: NooklieD1, hash: string | null) {
  return hash !== null && Boolean(await db.prepare(`SELECT 1
    FROM d1_social_actors a JOIN reader_ai_filters f ON f.user_id=a.user_id
    WHERE a.token_hash=?`).bind(hash).first());
}

// Readers use this scoped adapter on catalog and detail reads. Editing and moderation
// continue using the unfiltered database.
export function withoutAiFanfiction(db: NooklieD1, includeUnreleased = false): NooklieD1 {
  const relations = includeUnreleased ? /\b(FROM|JOIN)\s+(released_stories|stories)\b/gi : /\b(FROM|JOIN)\s+(released_stories)\b/gi;
  return {
    prepare(sql) {
      return db.prepare(sql.replace(relations, (_, clause: string, table: string) =>
        `${clause} (SELECT * FROM ${table} WHERE COALESCE(work_has_ai,0)=0 AND COALESCE(cover_has_ai,0)=0)`));
    },
    batch: db.batch.bind(db),
  };
}

export async function readerStoryDatabase(db: NooklieD1, hash: string | null, includeUnreleased = false) {
  return await readerHidesAiFanfiction(db, hash) ? withoutAiFanfiction(db, includeUnreleased) : db;
}
