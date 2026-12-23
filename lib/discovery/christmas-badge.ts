export const christmasEventId = 'cf992c4c-8872-4e6f-870e-c9c2f35cf9cd';
export const secretSantaEventId = 'c0393210-ef65-4872-939f-b6cc06bafae2';

export type StoryBadges = {
  christmas: 'top' | 'bottom' | 'default' | null;
  secretSanta: boolean;
};

export function storyBadgesSql(storyId: 's.id' | '?2') {
  return `json_object('christmas', (
    SELECT coalesce(p.position,'default') FROM story_event_entries x
    LEFT JOIN christmas_badge_positions p ON p.story_id=x.story_id
    WHERE x.event_id='${christmasEventId}' AND x.story_id=${storyId}
  ), 'secretSanta', json(CASE WHEN EXISTS (
    SELECT 1 FROM story_event_entries x WHERE x.event_id='${secretSantaEventId}' AND x.story_id=${storyId}
  ) THEN 'true' ELSE 'false' END))`;
}
