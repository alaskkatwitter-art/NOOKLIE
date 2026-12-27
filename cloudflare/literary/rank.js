export function rank(posts, signals, topics) {
  const terms = topics
    .toLowerCase()
    .split(/[,\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const scores = new Map(),
    small = new Set();
  for (const p of posts) {
    const s = signals.find((s) => s.id === p.id) || {};
    if (s.followers < 30 && !s.followed) small.add(p);
    const content = [p.body, s.genre, s.fandom, s.tags].join(" ").toLowerCase();
    scores.set(
      p,
      (s.followed || 0) * 3 +
        (s.reading || 0) * 6 +
        (s.affinity || 0) * 2 +
        (s.likes || 0) * 2 +
        (s.weight || 0) +
        (terms.some((t) => content.includes(t)) ? 5 : 0),
    );
  }
  const pool = [...posts].sort((a, b) => scores.get(b) - scores.get(a)),
    out = [],
    used = new Set();
  while (pool.length) {
    let i =
      out.length % 5 === 4
        ? pool.findIndex((p) => small.has(p) && !used.has(p.user_id))
        : -1;
    if (i < 0) i = pool.findIndex((p) => !used.has(p.user_id));
    if (i < 0) {
      used.clear();
      i = 0;
    }
    const [p] = pool.splice(i, 1);
    out.push(p);
    used.add(p.user_id);
  }
  return out;
}
