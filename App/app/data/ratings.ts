// app/data/ratings.ts
//
// Voto del mister per giocatore e partita: da 1 a 10, anche con mezzo voto (7, 7.5, 8...).
// Modulo PURO (si prova con `node scripts/test-match-stats.js`).
export const RATING_MIN = 1;
export const RATING_MAX = 10;
export const RATING_STEP = 0.5;

export function isValidRating(v: number): boolean {
  if (!Number.isFinite(v)) return false;
  if (v < RATING_MIN || v > RATING_MAX) return false;
  return Number.isInteger(v / RATING_STEP);
}

/**
 * Legge il voto digitato in un campo di testo. Accetta la virgola ("7,5") come sulla tastiera
 * italiana. Vuoto -> null (nessun voto); non valido -> 'invalid'.
 */
export function parseRatingInput(text: string): number | null | 'invalid' {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return 'invalid';
  const v = Number(t.replace(',', '.'));
  return isValidRating(v) ? v : 'invalid';
}

/** 7 -> "7", 7.5 -> "7,5", null -> "–". */
export function formatRating(v: number | null): string {
  if (v == null) return '–';
  return String(v).replace('.', ',');
}
