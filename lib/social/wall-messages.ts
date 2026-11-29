export const wallMessageLimit = 5000;

export type WallMessage = {
  id: string;
  body: string;
  pinned: boolean;
  created_at: string;
  can_remove: boolean;
  author: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    verified: boolean;
    is_official: boolean;
  };
};
