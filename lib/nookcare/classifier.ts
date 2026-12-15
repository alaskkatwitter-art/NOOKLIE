export const surfaces = ['feed', 'comments', 'replies', 'quotes', 'edits'] as const;
export type Surface = typeof surfaces[number];
export type Level = 0 | 1 | 2 | 3;
export type Sensitivity = 'low' | 'balanced' | 'high';
export const reasons = {
  vulgarity: 'Linguagem vulgar ou repetitiva',
  insult: 'Insulto ou humilhação direcionada',
  harassment: 'Possível assédio',
  threat: 'Possível ameaça direcionada',
  discrimination: 'Possível discriminação',
  explicit: 'Linguagem sexual explícita',
  custom: 'Expressão monitorada pela equipe',
} as const;
export type Reason = keyof typeof reasons;
export type Classification = { level: Level; reasons: Reason[] };

const leet: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
function normalize(value: string) {
  return value.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase()
    .replace(/[013457@$]/g, (character, offset: number, full: string) =>
      (/[a-z]/.test(full[offset - 1] ?? '') || /[a-z]/.test(full[offset + 1] ?? '')) ? leet[character] : character)
    .replace(/([a-z])\1{2,}/g, '$1$1');
}
const vulgar = new Set(['merda', 'porra', 'caralho', 'puta', 'puto', 'foda', 'fodase', 'buceta', 'cu', 'cacete']);
const insults = new Set(['idiota', 'imbecil', 'burra', 'burro', 'retardado', 'retardada', 'inutil', 'lixo', 'vadia', 'otaria', 'otario', 'verme', 'desgracada', 'desgracado']);
const monitored = new Set([...vulgar, ...insults, 'viado', 'sapatona', 'matar', 'bater', 'socar', 'estuprar', 'estupro', 'transar', 'gozar', 'chupa', 'pau', 'piroca', 'pinto', 'voce', 'voces', 'vou', 'seu', 'sua', 'ameaca']);
const monitoredPrefixes = new Set([...monitored].flatMap(word => [...word].map((_, index) => word.slice(0,index + 1))));

function words(value: string) {
  // Preserve ordinary word boundaries; join runs of isolated characters and
  // join punctuation-separated fragments only when they form a monitored word.
  const join = (match: string) => match.replace(/[^a-z0-9@$]/g, '')
    .replace(/[013457@$]/g, character => leet[character] ?? character);
  return value.replace(/(?<![a-z0-9@$])(?:[a-z0-9@$][._*+!/-]+){2,}[a-z0-9@$](?![a-z0-9@$])/g, join)
    .replace(/\b(?:[a-z0-9@$] +){2,}[a-z0-9@$]\b/g, match => {
      const letters = match.split(/ +/);
      const result: string[] = [];
      for (let start = 0; start < letters.length; start++) {
        let word = '';
        let lastMatch = start;
        let matched = '';
        for (let next = start; next < letters.length; next++) {
          word += leet[letters[next]] ?? letters[next];
          if (!monitoredPrefixes.has(word)) break;
          if (next >= start + 2 && monitored.has(word)) {
            lastMatch = next;
            matched = word;
          }
        }
        result.push(matched || letters[start]);
        start = lastMatch;
      }
      return result.join(' ');
    })
    .replace(/\b[a-z0-9@$]+(?:[._*+!/-]+[a-z0-9@$]+)+\b/g, match => {
      const joined = join(match);
      return monitored.has(joined) ? joined : match;
    })
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function classify(text: string, sensitivity: Sensitivity = 'balanced', expressions: string[] = []): Classification {
  let level: Level = 0;
  const matches = new Set<Reason>();
  const mark = (rank: Level, reason: Reason) => {
    if (rank > level) level = rank;
    matches.add(reason);
  };
  const original = normalize(text);
  const context = /\b(no (livro|capitulo|trecho)|personagem|citacao|autor (escreveu|diz)|significa|termo|discriminacao|racismo|homofobia|denuncia|ameacou|aula|estudo|reportagem|discussao|exemplo)\b/;
  const educational = context.test(words(original));
  const quotation = /[“"«][^”"»]{1,1000}[”"»]/g;
  const outsideQuotes = educational ? original.replace(quotation, ' ') : original;
  const cleaned = words(outsideQuotes.replace(/https?:\/\/\S+/g, ' '));
  const tokens = cleaned.split(' ');
  const directed = /\b(voce|voces|vc|vcs|tu|teu|tua|seu|sua|te|contigo)\b/.test(cleaned)
    || /(?:^|\s)@[\w]+/.test(text);
  const insultCount = tokens.filter(word => insults.has(word)).length;
  const swearCount = tokens.filter(word => vulgar.has(word)).length;
  const excess = sensitivity === 'low' ? 5 : sensitivity === 'high' ? 2 : 3;
  const insultNearTarget = [...cleaned.matchAll(/\b(?:voce|vc|tu|voces|vcs|seu|sua|teu|tua)\s+((?:[a-z]+\s*){1,5})/g)]
    .some(match => match[1].trim().split(' ').some(word => insults.has(word)));
  if ((insultNearTarget && !educational) || (directed && insultCount && /\b(cala|some|ninguem gosta|nao presta|da nojo)\b/.test(cleaned))
      || /\b(vai|vao) (se foder|tomar no cu)\b/.test(cleaned)) mark(2, 'insult');
  else if (insultCount >= excess || (!educational && directed && insultCount)) mark(1, 'insult');
  if (swearCount >= excess || /\b(filho|filha) da puta\b/.test(cleaned)) mark(directed && swearCount >= excess + 2 ? 2 : 1, 'vulgarity');

  const directThreat = /\b(?:vou|vamos|irei) (?:te (?:matar|bater|socar|estuprar|machucar)|(?:matar|socar|estuprar|machucar) (?:voce|vc|todos|voces))\b/
    .test(cleaned.replace(/\b(?:nao|nunca) (?:vou|vamos|irei)\b/g, '')
      .replace(/\bte matar de (rir|saudade|susto)\b/g, ''));
  if (directThreat) mark(3, 'threat');
  else if (!educational && directed && /\b(sei onde (voce|vc) mora|vou atras de voce|voce vai (pagar|se arrepender))\b/.test(cleaned)) mark(2, 'harassment');

  if (/\b(matem|exterminem|expulsem|morte aos?|mataria todos os) (?:todos os |todas as )?(gays|judeus|negros|indigenas|imigrantes|trans|mulheres|muculmanos)\b/.test(cleaned)) mark(3, 'discrimination');
  else if (!educational && directed && /\b(?:seu|sua|(?:voce|vc) e (?:um|uma)) (?:viado|sapatona)\b/.test(cleaned)) mark(2, 'discrimination');

  if (!educational && /\b(chupa (meu|minha) (pau|piroca|buceta)|vou gozar em voce|manda nudes agora|quero te comer)\b/.test(cleaned)) mark(directed ? 2 : 1, 'explicit');
  const padded = ' ' + cleaned + ' ';
  if (!educational && expressions.some(expression => {
    const phrase = words(normalize(expression));
    return phrase && padded.includes(' ' + phrase + ' ');
  })) mark(directed ? 2 : 1, 'custom');
  return { level, reasons: [...matches] };
}
