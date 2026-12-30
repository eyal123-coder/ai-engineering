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

export interface Doc {
  title: string;
  text: string;
  vector: number[];
}

export interface Query {
  text: string;
  /** המסמך הנכון. */
  relevant: number;
  vector: number[];
  /** ציון ה-Reranker לכל מסמך. מסמך שלא מופיע מקבל ציון נמוך קבוע. */
  rerank: Record<number, number>;
}

export interface Options {
  /** משקל החיפוש הווקטורי, מ-0 עד 1. השאר ל-BM25. */
  weight: number;
  k: number;
  /** כמה מסמכים עוברים ל-Reranker. */
  candidates: number;
  /** להוסיף לכל מילה גם צורה בלי תחילית. */
  strip: boolean;
}

/** ארבע הרשימות, מהטוב לחלש. כל מספר הוא מקום של מסמך במערך. */
export type Rankings = Record<Stage, number[]>;
export const stages = ['bm25', 'vector', 'rrf', 'rerank'] as const;
export type Stage = (typeof stages)[number];

const MIN_SIMILARITY = 0.3;
const VECTOR_TOP_K = 8;
const UNKNOWN_SCORE = 0.02;

/** הנחה ולא מדידה: אלפיות שנייה לדירוג מועמד אחד, בלי Batch. זה המספר מצעד 4 בפרק. */
export const RERANK_MS = 4;

export function tokenize(text: string, strip = false): string[] {
  const tokens = text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*|[א-ת]+/g) ?? [];
  if (!strip) return tokens;
  return tokens.flatMap((token) => (/^[והבלמשכ][א-ת]{3,}$/.test(token) ? [token, token.slice(1)] : [token]));
}

export function bm25Scores(query: string[], docs: string[][], k1 = 1.2, b = 0.75): number[] {
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length;
  const terms = [...new Set(query)].map((term) => {
    const n = docs.filter((doc) => doc.includes(term)).length;
    return { term, idf: Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)) };
  });
  return docs.map((doc) => {
    const norm = k1 * (1 - b + (b * doc.length) / average);
    return terms.reduce((sum, { term, idf }) => {
      const tf = doc.filter((token) => token === term).length;
      return sum + (idf * tf * (k1 + 1)) / (tf + norm);
    }, 0);
  });
}

function cosine(a: number[], b: number[]): number {
  const dot = (x: number[], y: number[]) => x.reduce((sum, value, i) => sum + value * y[i]!, 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
}

/** המסמכים שהציון שלהם גבוה מ-min, מהגבוה לנמוך. בשוויון, לפי הסדר המקורי. */
function rank(scores: number[], min: number): number[] {
  return scores
    .map((score, doc) => ({ score, doc }))
    .filter(({ score }) => score > min)
    .sort((a, b) => b.score - a.score || a.doc - b.doc)
    .map(({ doc }) => doc);
}

/** מיזוג רשימות. רשימה עם משקל 0 לא מוסיפה מסמכים. */
export function rrf(rankings: number[][], k: number, weights: number[]): number[] {
  const scores = new Map<number, number>();
  rankings.forEach((ranking, i) => {
    const weight = weights[i]!;
    if (weight === 0) return;
    ranking.forEach((doc, j) => scores.set(doc, (scores.get(doc) ?? 0) + weight * rrfScore([j + 1], k)));
  });
  return [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([doc]) => doc);
}

export function search(query: Query, docs: Doc[], { weight, k, candidates, strip }: Options): Rankings {
  const tokens = docs.map(({ title, text }) => tokenize(`${title} ${text}`, strip));
  const bm25 = rank(bm25Scores(tokenize(query.text, strip), tokens), 0);
  const similarity = docs.map((doc) => cosine(query.vector, doc.vector));
  const vector = rank(similarity, MIN_SIMILARITY).slice(0, VECTOR_TOP_K);
  const fused = rrf([bm25, vector], k, [1 - weight, weight]);
  const score = (doc: number) => query.rerank[doc] ?? UNKNOWN_SCORE;
  // sort יציב: מסמכים עם אותו ציון נשארים בסדר של RRF.
  const top = fused.slice(0, candidates).sort((a, b) => score(b) - score(a));
  return { bm25, vector, rrf: fused, rerank: [...top, ...fused.slice(candidates)] };
}

export interface Metrics {
  recall: number;
  mrr: number;
}

/** Recall@3 ו-MRR לכל שלב, בממוצע על כל השאלות. */
export function evaluate(queries: Query[], docs: Doc[], options: Options): Record<Stage, Metrics> {
  const results = queries.map((query) => ({ query, rankings: search(query, docs, options) }));
  const average = (stage: Stage, value: (position: number) => number) =>
    results.reduce((sum, { query, rankings }) => sum + value(rankings[stage].indexOf(query.relevant)), 0) /
    results.length;
  const metrics = (stage: Stage): Metrics => ({
    recall: average(stage, (i) => (i >= 0 && i < 3 ? 1 : 0)),
    mrr: average(stage, (i) => (i >= 0 ? 1 / (i + 1) : 0)),
  });
  return { bm25: metrics('bm25'), vector: metrics('vector'), rrf: metrics('rrf'), rerank: metrics('rerank') };
}
