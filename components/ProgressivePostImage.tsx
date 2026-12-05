'use client';

import { useState } from 'react';
import { contentMediaUrl } from '@/lib/security/content-media';
import { useViewportMotion } from './useViewportMotion';

function AnimatedPostImage({ url, alt }: { url: string; alt: string }) {
  const { element, playing, visible } = useViewportMotion<HTMLDivElement>();
  const [requested, setRequested] = useState(false);
  const active = visible && (playing || requested);
  const [animatedReady, setAnimatedReady] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const [posterError, setPosterError] = useState(false);
  const [ratio, setRatio] = useState<number>();
  const poster = contentMediaUrl(url, 'poster');
  const hasPoster = !posterError && poster?.includes('variant=poster');

  function measure(event: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (naturalHeight) setRatio(naturalWidth / naturalHeight);
  }

  return <div ref={element} className="feed-progressive-media" data-ready={posterReady || active && animatedReady}
    style={ratio ? { aspectRatio: ratio } : undefined}>
    {hasPoster && <img src={poster} loading="lazy" decoding="async" className="nook-post-image"
      alt={active && animatedReady ? '' : alt || 'Prévia do GIF'} hidden={active && animatedReady}
      onLoad={event => { measure(event); setPosterReady(true); }}
      onError={() => { setPosterError(true); setPosterReady(false); }} />}
    {active && <img src={contentMediaUrl(url)} alt={alt || 'GIF anexado'} decoding="async" className="nook-post-image"
      hidden={Boolean(posterReady && !animatedReady)}
      onLoad={event => { measure(event); setAnimatedReady(true); }}
      onError={() => setAnimatedReady(false)} />}
    {visible && !playing && <button type="button" aria-pressed={requested} onClick={() => setRequested(current => !current)}
      className="min-h-11 px-3 text-sm font-semibold text-ui-accent">{requested ? 'Pausar GIF' : 'Reproduzir GIF'}</button>}
  </div>;
}

export default function ProgressivePostImage({ url, animated, expanded, alt = '' }: {
  url: string;
  animated?: boolean;
  expanded?: boolean;
  alt?: string;
}) {
  const preview = contentMediaUrl(url, expanded ? undefined : 'feed');
  const full = contentMediaUrl(url);
  const [loaded, setLoaded] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [failed, setFailed] = useState(false);
  if (animated || /\.gif(?:$|[?&#])/i.test(url)) return <AnimatedPostImage key={url} url={url} alt={alt} />;

  return <div className="feed-progressive-media" data-ready={loaded || failed}>
    {!failed ? <img src={useOriginal ? full : preview} loading="lazy" decoding="async" alt={alt}
      className="nook-post-image" onLoad={() => setLoaded(true)} onError={() => {
        if (!useOriginal && preview !== full) setUseOriginal(true);
        else setFailed(true);
      }} /> : <span className="text-sm">Imagem indisponível</span>}
  </div>;
}
