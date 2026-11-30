import { NooklieCloud } from '@/components/NooklieCloud';

export function HolidayLogo({ className }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 70 58">
      <NooklieCloud x={1} y={17} width={67} height={41} />
      <path className="holiday-logo-hat" d="M25 23C26 14 29 5 37 4c8-2 14 4 18 11l-8 4-5-7c1 4 1 8 1 11Z" fill="#c53958" stroke="#951e3e" strokeWidth="1.5" strokeLinejoin="round" />
      <path className="holiday-logo-trim" d="M25 23c5-4 11-5 17-4 3 0 5 3 4 5s-2 3-4 3c-7-1-11 0-15 3-2 1-4 0-5-2s0-4 3-5Z" fill="#fff5ee" />
      <circle className="holiday-logo-trim" cx="55" cy="16" r="4" fill="#fff5ee" />
    </svg>
  );
}

export function HolidaySprig({ className }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 132 94" fill="none">
      <path d="M13 82c40-6 67-30 87-68M35 76l-8-28M50 68l26 3M65 57l-2-28M77 45l25 2M88 32l6-23" stroke="#73b4a0" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M28 56c-11-2-16-10-14-20 11 3 16 10 14 20ZM64 38c-11-4-16-12-12-22 10 4 14 12 12 22ZM71 70c10-8 22-8 29 0-9 7-19 8-29 0ZM98 47c8-9 18-11 26-5-6 9-16 11-26 5ZM95 21c-2-10 3-17 12-20 2 10-3 17-12 20Z" fill="#356f64" stroke="#73b4a0" strokeWidth="1.3" strokeLinejoin="round" />
      <g fill="#ee7792"><circle cx="44" cy="54" r="5"/><circle cx="54" cy="49" r="4"/><circle cx="99" cy="59" r="4"/><circle cx="108" cy="54" r="3.5"/></g>
      <path d="M26 17v14m-7-7h14M116 15v10m-5-5h10M112 74v12m-6-6h12" stroke="#efc58d" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
