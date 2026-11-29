import { reprimandId } from './reprimands';

export const evidenceLimit = 2 * 1024 * 1024;
const evidenceFilename = /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/;

export function evidenceKey(caseId: string, name: string) {
  return reprimandId.test(caseId) && evidenceFilename.test(name)
    ? 'moderation-evidence/' + caseId + '/' + name
    : null;
}

export function evidenceType(name: string) {
  return name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp';
}

export async function prepareEvidence(file: File) {
  if (file.size < 12 || file.size > evidenceLimit) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder('ascii').decode(bytes.subarray(0,12));
  const extension = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'jpg'
    : bytes[0] === 0x89 && header.slice(1,8) === 'PNG\r\n\x1a\n' ? 'png'
    : header.startsWith('RIFF') && header.endsWith('WEBP') ? 'webp' : null;
  return extension ? { bytes, name: crypto.randomUUID() + '.' + extension } : null;
}

export function evidenceLinks(value: string) {
  const entries = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (entries.length > 5) throw Error('Anexe até cinco links.');
  return [...new Set(entries.map(entry => {
    try {
      const url = new URL(entry, entry.startsWith('/') && !entry.startsWith('//') ? 'https://nooklie.app' : undefined);
      if (entry.length > 500 || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw Error();
      }
      return url.href;
    } catch {
      throw Error('Confira os links de evidência.');
    }
  }))];
}
