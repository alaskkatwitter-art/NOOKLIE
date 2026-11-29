import type { SupabaseClient } from '@supabase/supabase-js';
import { isLoadedProfileVisible } from '@/lib/moderation/content-visibility';

export async function canShareLegacyStory(db: SupabaseClient, id: string, viewer: string) {
  const story = await db.from('released_stories').select('author_id').eq('id', id)
    .is('moderation_hidden_at', null).maybeSingle();
  if (story.error) throw story.error;
  if (!story.data) return false;
  if (story.data.author_id === viewer) return true;

  const profile = await db.from('profiles').select('id,user_id,is_private,moderation_hidden_at')
    .eq('id', story.data.author_id).maybeSingle();
  if (profile.error) throw profile.error;
  return Boolean(profile.data && !profile.data.is_private && await isLoadedProfileVisible(db, profile.data, viewer));
}
