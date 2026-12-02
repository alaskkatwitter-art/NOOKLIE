export const challengeKinds = {
  weekly: 'Semanal', monthly: 'Mensal', special: 'Especial', secret_santa: 'Amigo secreto de Natal',
} as const;
export const challengeGenres = {
  free: 'Gênero livre', opinion: 'Artigo de opinião', short_story: 'Miniconto', chronicle: 'Crônica',
} as const;
export type Challenge = {
  id:string; title:string; prompt:string; genre:keyof typeof challengeGenres;
  kind:keyof typeof challengeKinds|'direct'; registration_until:string; due_at:string;
  release_mode:'individual'|'simultaneous'; release_at:string|null; assigned:string|null;
  joined:number; draw_status:'pending'|'drawn'|'insufficient'; author:string; direct_target:string|null;
  incoming:number; declined:number; story_id:string|null; entry_release_at:string|null;
  submissions:{ id:string; title:string; username:string }[];
};
