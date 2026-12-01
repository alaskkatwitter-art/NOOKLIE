ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS feedback_preference text NOT NULL DEFAULT ''
  CHECK (feedback_preference IN ('','welcome','declined'));

CREATE TABLE public.nook_post_revisions (
  revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES public.nook_posts(id) ON DELETE CASCADE,
  body text, image_url text, story_id uuid, news_slug text,
  replaced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nook_post_revisions_post ON public.nook_post_revisions(post_id, revision DESC);
ALTER TABLE public.nook_post_revisions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.record_nook_post_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.nook_post_revisions(post_id,body,image_url,story_id,news_slug)
  VALUES(OLD.id,OLD.body,OLD.image_url,OLD.story_id,OLD.news_slug);
  RETURN NEW;
END;
$$;
CREATE TRIGGER record_nook_post_revision
AFTER UPDATE OF body,image_url,story_id,news_slug ON public.nook_posts
FOR EACH ROW WHEN ((OLD.body,OLD.image_url,OLD.story_id,OLD.news_slug)
  IS DISTINCT FROM (NEW.body,NEW.image_url,NEW.story_id,NEW.news_slug))
EXECUTE FUNCTION public.record_nook_post_revision();

DROP TRIGGER IF EXISTS notify_author_mural_post ON public.nook_posts;
