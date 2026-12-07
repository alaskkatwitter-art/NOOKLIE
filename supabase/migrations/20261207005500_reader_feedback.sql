alter table public.profiles add column if not exists full_height_cover boolean not null default false;
alter table public.comments add column if not exists chapter_media_id uuid references public.chapter_media(id) on delete set null;
