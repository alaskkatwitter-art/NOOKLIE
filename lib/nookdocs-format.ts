export const writingFonts = {
  'Padrão': 'inherit',
  'DM Sans': 'var(--font-nooklie-body), sans-serif',
  'Georgia': 'Georgia, serif',
  'Arial': 'Arial, sans-serif',
  'Times New Roman': '"Times New Roman", serif',
  'Courier New': '"Courier New", monospace',
} as const;

export type WritingFont = keyof typeof writingFonts;

export const nookdocsImage = /^!\[([^\]\n]*)\]\((\/api\/nookdocs\/images\/[0-9a-f-]{36}\/[0-9a-f-]{36})\)$/;
