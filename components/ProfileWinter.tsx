import type { CSSProperties } from 'react';

const arms = [0, 60, 120, 180, 240, 300];
const flakes = [
  [4, 5, 27, 3, 15], [11, 11, 35, 18, -26], [17, 5, 24, 8, 20],
  [23, 8, 31, 14, -18], [29, 12, 39, 3, 25], [35, 5, 25, 16, 16],
  [41, 8, 31, 10, -20], [46, 4, 28, 21, 27], [52, 12, 39, 14, -26],
  [58, 5, 26, 4, 17], [63, 8, 35, 20, -14], [68, 5, 29, 14, 22],
  [73, 12, 43, 5, -27], [78, 5, 27, 15, -20], [83, 8, 35, 10, 15],
  [88, 5, 25, 19, -18], [93, 11, 38, 5, 16], [97, 5, 27, 12, -19],
];

function Crystal() {
  return arms.map(angle => (
    <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 12V2m-3 2 3 3 3-3m-5 4 2 2 2-2" />
  ));
}

function FrostBranch() {
  return (
    <>
      <path d="M0 6C20 19 27 35 42 48S68 65 83 68M13 0c16 7 22 14 35 17s24 3 36 11M0 43c15 6 21 15 24 29M8 101c4-10 4-19-8-28" />
      <path d="M20 25 18 11m12 26 3-15m7 24-20-4m29 12 5-19m9 27 12-9M18 54 34 57M18 54 17 45m35-27-8-10m16 12 8-7m-2 9 13 14" opacity=".65" />
      <svg x="34" y="30" width="27" height="27" viewBox="0 0 24 24"><Crystal /></svg>
      <svg x="65" y="54" width="17" height="17" viewBox="0 0 24 24"><Crystal /></svg>
      <circle cx="30" cy="71" r="2" fill="currentColor" stroke="none" />
      <circle cx="89" cy="33" r="1.6" fill="currentColor" stroke="none" />
    </>
  );
}

export function ProfileWinterSnow() {
  return (
    <div className="profile-winter-scene" aria-hidden="true">
      <div className="profile-winter-snow">
        {flakes.map(([left, size, duration, elapsed, drift]) => (
          <span key={left} className="profile-winter-track" style={{
            left: `${left}%`,
            '--flake-size': `${size}px`,
            '--flake-duration': `${duration}s`,
            '--flake-delay': `-${elapsed}s`,
            '--flake-drift': `${drift}px`,
          } as CSSProperties}>
            {size > 5
              ? <svg viewBox="0 0 24 24" className="profile-winter-flake"><Crystal /></svg>
              : <span className="profile-winter-dot" />}
          </span>
        ))}
      </div>
      <svg className="profile-winter-frost profile-winter-frost-left" viewBox="0 0 96 105" width="96" height="105"><FrostBranch /></svg>
      <svg className="profile-winter-frost profile-winter-frost-right" viewBox="0 0 96 105" width="96" height="105"><FrostBranch /></svg>
    </div>
  );
}

export function ProfileWinterFrame() {
  return (
    <span className="profile-winter-frame" aria-hidden="true">
      <svg viewBox="0 0 128 128">
        <circle cx="64" cy="64" r="55" stroke="#9cddff" strokeWidth="4" opacity=".7" />
        <circle cx="64" cy="64" r="56.5" stroke="#f6fdff" strokeWidth="1.6" />
        <path d="M11 50C16 25 37 9 61 8l-6 4 13-2 7 2 8-2c19 7 31 21 35 36l-7-7-2 4-6-9-4 4-5-12-6 4-6-11-5 4-7-8-9 4-7-3-12 9-4-3-8 11-4-2-8 13-4-2Z" fill="#d7f3ff" stroke="#eefaff" strokeWidth="1" />
        <path d="M24 99c14 19 52 28 78 4m-69 6 10 1-1 6 12-2 2 5 9-3 5 3 11-6 6 1 13-10" stroke="#e1f6ff" strokeWidth="2.2" />
        <g strokeWidth="1.15">
          <svg x="11" y="14" width="26" height="26" viewBox="0 0 24 24"><Crystal /></svg>
          <svg x="99" y="30" width="22" height="22" viewBox="0 0 24 24"><Crystal /></svg>
          <svg x="89" y="89" width="25" height="25" viewBox="0 0 24 24"><Crystal /></svg>
          <svg x="8" y="78" width="16" height="16" viewBox="0 0 24 24"><Crystal /></svg>
        </g>
      </svg>
    </span>
  );
}
