ALTER TABLE public.nook_posts ADD COLUMN quote_post_id uuid;
CREATE INDEX nook_posts_quotes_by_author ON public.nook_posts(user_id, created_at DESC) WHERE quote_post_id IS NOT NULL;

INSERT INTO public.nook_posts(id, user_id, body, created_at, updated_at, quote_post_id)
SELECT id, user_id, comment, created_at, created_at, post_id
FROM public.nook_reposts WHERE comment IS NOT NULL
ON CONFLICT(id) DO NOTHING;
