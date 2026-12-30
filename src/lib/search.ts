/** ציון RRF של מסמך, לפי המקומות שלו ברשימות שבהן הוא נמצא. */
export function rrfScore(ranks: number[], k: number): number {
  return ranks.reduce((sum, rank) => sum + 1 / (k + rank), 0);
}

export interface Duel {
  /** מסמך א׳: אותו מקום בשתי הרשימות. */
  both: number;
  /** מסמך ב׳: מקום 1 ברשימה אחת. */
  single: number;
  winner: 'both' | 'single' | 'tie';
}

export function rrfDuel(rank: number, k: number): Duel {
  const both = rrfScore([rank, rank], k);
  const single = rrfScore([1], k);
  // 2/(k+3) ו-1/(k+1) יכולים לצאת שונים בספרה האחרונה גם כשהם שווים.
  const tie = Math.abs(both - single) < 1e-9;
  return { both, single, winner: tie ? 'tie' : both > single ? 'both' : 'single' };
}
