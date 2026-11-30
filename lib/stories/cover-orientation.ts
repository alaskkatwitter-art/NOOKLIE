export const storyCoverFormats = {
  portrait: {
    label: 'Vertical',
    ratio: '2 / 3',
    pixels: '800 × 1200 px',
    note: 'Aceita capas do Spirit de 400 × 600 px.',
  },
  landscape: {
    label: 'Horizontal',
    ratio: '3 / 2',
    pixels: '600 × 400 px',
    note: 'Proporção horizontal do Spirit.',
  },
} as const;

export type StoryCoverOrientation = keyof typeof storyCoverFormats;

export function storyCoverOrientation(value: unknown): StoryCoverOrientation | null {
  return value === 'portrait' || value === 'landscape' ? value : null;
}
