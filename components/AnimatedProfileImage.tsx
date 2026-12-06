'use client';

import { useState } from 'react';
import type { ProfileAnimation, ProfileImageKind } from '@/lib/profile/animation';
import { useViewportMotion } from './useViewportMotion';
import { contentMediaUrl } from '@/lib/security/content-media';

export default function AnimatedProfileImage({ poster, animation, kind, alt, className, loading }: {
  poster?: string | null;
  animation: ProfileAnimation;
  kind: ProfileImageKind;
  alt?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}) {
  const { element, playing } = useViewportMotion<HTMLDivElement>();
  const [loaded, setLoaded] = useState<string | null>(null);
  const position = `${animation.x}% ${animation.y}%`;
  return (
    <div ref={element} className={`profile-animated-image ${className || ''}`} data-animation-ready={playing && loaded === animation.url} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
      {poster && <img src={contentMediaUrl(poster)} className="profile-animation-poster" alt="" loading={loading} decoding="async" />}
      {playing && <picture className="profile-animation-frame" data-kind={kind}>
        <img src={animation.url} alt="" loading={loading} decoding="async" onLoad={() => setLoaded(animation.url)} onError={() => setLoaded(null)} style={{ objectPosition: position, transformOrigin: position, transform: `scale(${animation.zoom})` }} />
      </picture>}
    </div>
  );
}
