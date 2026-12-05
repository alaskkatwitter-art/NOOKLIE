'use client';

import { useViewportMotion } from '@/components/useViewportMotion';
import { useEffect, useRef, type CSSProperties } from 'react';
import { duration, easing } from '@/lib/motion/system';
import { BookOpen, Moon, Sparkles } from 'lucide-react';
import { decorCatalog, type Decor, type RoomCover, type Slot } from '@/lib/community/nookroom';

import { contentMediaUrl } from '@/lib/security/content-media';

function color(slot: Slot, item: string) {
  return decorCatalog[slot].find(option => option.id === item)?.swatch;
}

function RoomAvatar({ decor }: { decor: Decor }) {
  const { skin, hair, outfit } = decor;
  const colors = {
    '--nr-skin': color('skin', skin),
    '--nr-hair': color('hair', hair),
    '--nr-outfit': color('outfit', outfit),
  } as CSSProperties;
  const overalls = outfit === 'denim' || outfit === 'petal-overalls';

  return <svg className="nr-avatar nr-character" data-outfit={outfit} viewBox="0 0 100 150" style={colors} aria-hidden="true" focusable="false">
    <ellipse cx="50" cy="143" rx="37" ry="6" fill="#462941" opacity=".34" />
    <g className="nr-avatar-hair">
      {hair === 'long' && <path d="M19 46c0-18 12-31 31-31s31 12 31 33v20c0 8 8 12 8 22-12 6-27-1-39-3-12 2-27 9-39 3 0-10 8-14 8-22z" />}
      {hair === 'twin-buns' && <><circle cx="25" cy="22" r="14" /><circle cx="75" cy="22" r="14" /></>}
      {hair === 'braids' && <path d="M22 47q-11 15-7 30l-4 14 8 7 10-6 2-25zm56 0q11 15 7 30l4 14-8 7-10-6-2-25z" />}
    </g>
    <path d="M31 106h38v26H54l-4-12-4 12H31z" className="nr-avatar-trousers" />
    <path d="M30 129h17v9c0 3-4 4-8 4H23c-2 0-4-3-2-5zm23 0h17l9 8c2 2 0 5-2 5H61c-4 0-8-1-8-4z" className="nr-avatar-shoes" />
    <path d="M34 75h32c11 3 17 12 19 31l-12 3-5-10 2 17H30l2-17-5 10-12-3c2-19 8-28 19-31z" className="nr-avatar-outfit" />
    <path d="M16 103c-5 3-5 11 1 13 4 2 10 0 11-7zm68 0c5 3 5 11-1 13-4 2-10 0-11-7z" className="nr-avatar-skin" />
    {overalls && <path d="M31 77h8v12h22V77h8v38H31z" className="nr-avatar-overalls" />}
    {overalls && <path d="M44 99h12v7c0 4-12 4-12 0zM35 88h2m26 0h2" className="nr-avatar-stitch" />}
    {outfit === 'sage' && <path d="M50 85v29m4-22h1m-1 7h1m-1 7h1" className="nr-avatar-stitch" />}
    {outfit === 'plum-pajamas' && <path d="M38 90h8v6h-8zm12-5 8 6 8-10m-16 8v26" className="nr-avatar-stitch" />}
    {outfit === 'oversized-jacket' && <path d="M37 78l13 12 13-12M50 90v25m-14-17 10 3m18-3-10 3" className="nr-avatar-stitch" />}
    {outfit === 'sport-stripes' && <path d="M30 83l-8 21m12-18-8 23m44-26 8 21m-12-18 8 23" fill="none" stroke="#f2e8d1" strokeWidth="2" />}
    {outfit === 'coquette-knit' && <path d="M38 85q12-4 12 4-12 6-12-4zm24 0q-12-4-12 4 12 6 12-4zm-12 4-5 10m5-10 5 10m-5 0v15" fill="none" stroke="#fbe3d7" strokeWidth="2" />}
    {outfit === 'stargazer' && <path d="M49 88l2 7 7 2-7 2-2 7-2-7-7-2 7-2zm14 13 1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="#f9e4a7" />}
    <path d="M43 67h14v14c-4 5-10 5-14 0z" className="nr-avatar-skin nr-avatar-neck" />
    <path d="M24 48c-12-6-13 12-1 14m53-14c12-6 13 12 1 14" className="nr-avatar-skin" />
    <path d="M20 44c0-18 12-31 30-31s30 13 30 31v11c0 18-13 28-30 28S20 73 20 55z" className="nr-avatar-skin nr-avatar-face" />
    <g className="nr-avatar-hair">
      {hair === 'crop' && <path d="M19 50V39C19 19 31 11 51 11c15 0 30 9 30 27v14l-6-1-4-18c-14 7-27 6-35 2l-7 11-8 4z" />}
      {hair === 'coils' && <path d="M19 51c-7-4-8-12-3-17-3-7 1-14 8-15 0-8 9-13 16-10 6-7 17-6 22 0 8-2 16 2 17 10 8 2 11 9 7 15 5 7 2 13-6 17l-6-14c-5 3-12 2-16-2-5 4-11 4-16 0-5 5-12 5-17 3z" />}
      {hair === 'long' && <path d="M19 53V42c0-19 11-30 31-30 18 0 31 11 31 30v12l-6-3c-7-4-15-15-18-23-7 8-19 15-30 17l-3 7z" />}
      {hair === 'twin-buns' && <path d="M19 51V40c0-19 13-29 31-29 19 0 31 13 31 29v12l-6-4c-9-4-18-12-25-24-7 12-17 20-25 24z" />}
      {hair === 'braids' && <path d="M19 52V40c0-18 13-28 31-28s31 10 31 28v12l-6-3-6-18-16-8-2 12-12-8-12 8-3 14z" />}
      {hair === 'shaved' && <path d="M21 40c2-17 13-27 29-27s28 10 29 27c-7-11-16-16-29-16s-22 5-29 16z" opacity=".62" />}
    </g>
    {hair === 'braids' && <path d="M15 83l9 3m52 0 9-3" className="nr-avatar-stitch" />}
    <ellipse cx="37" cy="52" rx="2.8" ry="4" fill="#3d293d" />
    <ellipse cx="63" cy="52" rx="2.8" ry="4" fill="#3d293d" />
    <path d="M46 64q4 4 8 0" fill="none" stroke="#522f3a" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M28 60h6m32 0h6" stroke="#e47e8c" strokeWidth="4" strokeLinecap="round" opacity=".55" />
  </svg>;
}

const objectSlots = [
  ['lamp', 'Luminária'],
  ['plant', 'Planta'],
  ['print', 'Quadro'],
  ['rug', 'Tapete'],
] as const;

export default function RoomScene({ decor, cover, onSelect }: {
  decor: Decor;
  cover?: RoomCover;
  onSelect?: (slot: Slot) => void;
}) {
  const { element, playing } = useViewportMotion<HTMLDivElement>();
  const prior = useRef(decor);
  useEffect(() => {
    const previous = prior.current;
    prior.current = decor;
    if (!playing || !element.current) return;
    const changed = objectSlots.find(([slot]) => previous[slot] !== decor[slot]);
    const object = changed && element.current.querySelector('.nr-' + changed[0]);
    if (!object?.animate) return;
    const animation = object.animate([
      { scale: '.92', opacity: .84 }, { scale: '1', opacity: 1 },
    ], { duration: duration.spring, easing: easing.spring });
    return () => animation.cancel();
  }, [decor, element, playing]);

  return <div ref={element} data-nook-playing={playing} className="nr-scene" aria-hidden={onSelect ? undefined : true} data-wall={decor.wall} data-rug={decor.rug} data-lamp={decor.lamp} data-plant={decor.plant}>
    <div className="nr-wall-trim" /><div className="nr-floor" />
    <div className="nr-window"><i /><b /><span /><em /></div>
    <div className="nr-print" data-print={decor.print}>
      {decor.print === 'story-cover' && cover ? <img src={contentMediaUrl(cover.cover_url)} alt="" /> :
        decor.print === 'moon-garden' ? <Moon /> : decor.print === 'reading-club' ? <BookOpen /> : <Sparkles />}
    </div>
    <div className="nr-bookshelf"><i /><i /><i /><i /><b /><b /><b /><b />{cover && <img src={contentMediaUrl(cover.cover_url)} alt="" />}</div>
    <div className="nr-rug" />
    <div className="nr-chair"><i /><b /><span /></div>
    <div className="nr-table"><i /><b /></div>
    <div className="nr-lamp"><i /><b /></div>
    <div className="nr-plant"><i /><i /><i /><i /><i /><b /></div>
    <RoomAvatar decor={decor} />
    {onSelect && objectSlots.map(([slot, label]) => <button key={slot} type="button"
      className="nr-scene-control" data-object={slot} aria-label={'Personalizar ' + label.toLocaleLowerCase('pt-BR')}
      onClick={() => onSelect(slot)} />)}
  </div>;
}
