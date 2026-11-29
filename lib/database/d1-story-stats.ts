// The daily engagement table already tracks one view and one reading flag per account and day.
export const storyStatsColumns = `coalesce(sum(viewed),0) AS views_count,
  count(DISTINCT CASE WHEN read=1 THEN reader_id END) AS readers_count`;

export type StoryStats = { views_count: number; readers_count: number };
