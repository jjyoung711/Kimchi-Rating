/**
 * Title normalisation used by every search in the app.
 * Handles case, outer/inner spaces, apostrophes, dots, hyphens and "&" vs "and".
 */
export function normalizeTitle(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʼ`´']/g, '') // apostrophes vanish: "don't" -> "dont"
    .replace(/&/g, ' and ')
    .replace(/[.·]/g, '') // "Dr." -> "dr", "D.P." -> "dp"
    .replace(/[‐-―\-_/:;,!?()"“”«»[\]{}+*#~|\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tokens without spaces, used for "contains" matches across word boundaries. */
export function compactTitle(input: string): string {
  return normalizeTitle(input).replace(/ /g, '');
}

/** Small Levenshtein distance with early exit, for typo-tolerant "Other matches". */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
      if (prev[j] < rowMin) rowMin = prev[j];
    }
    if (rowMin > max) return max + 1;
  }
  return prev[b.length];
}

export function slugify(input: string): string {
  return normalizeTitle(input).replace(/[^a-z0-9가-힣 ]/g, '').trim().replace(/ /g, '-').slice(0, 60);
}
