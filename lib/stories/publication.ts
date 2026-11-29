export type StoryPublication = 'published' | 'draft' | 'scheduled' | 'unpublished';

export function storyPublication(releaseAt: string | null, hasPublishedChapter: boolean): StoryPublication {
  if (releaseAt === 'infinity') return 'unpublished';
  if (releaseAt && Date.parse(releaseAt) > Date.now()) return 'scheduled';
  return hasPublishedChapter ? 'published' : 'draft';
}

export async function changeStoryPublication(
  storyId: string,
  action: 'publish' | 'unpublish' | 'schedule',
  scheduledFor: string | null = null,
): Promise<StoryPublication> {
  const response = await fetch('/api/stories/' + encodeURIComponent(storyId) + '/publication', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, scheduledFor }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.publication) {
    throw new Error(result?.error || 'Não foi possível atualizar a publicação.');
  }
  return result.publication;
}
