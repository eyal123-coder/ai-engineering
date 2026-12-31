import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { docs, queries } from '../../src/data/lab-31';
import { bm25Scores, evaluate, rrfDuel, rrfScore, search, stages, tokenize } from '../../src/lib/search';

describe('rrfScore', () => {
  it.each([
    [[1, 4], '0.0320'],
    [[1], '0.0164'],
    [[10, 10], '0.0286'],
    [[], '0.0000'],
  ])('ranks %j with k = 60 give %s, as in the chapter', (ranks, expected) => {
    expect(rrfScore(ranks, 60).toFixed(4)).toBe(expected);
  });
});

describe('rrfDuel', () => {
  it('matches the algebra for every slider position: b wins only when k < rank - 2', () => {
    for (let rank = 1; rank <= 10; rank++) {
      for (let k = 1; k <= 60; k++) {
        const expected = k === rank - 2 ? 'tie' : k < rank - 2 ? 'single' : 'both';
        expect(rrfDuel(rank, k).winner, `rank ${rank}, k ${k}`).toBe(expected);
      }
    }
  });
});

describe('מעבדת פרק 31', () => {
  const defaults = { weight: 0.5, k: 60, candidates: 5, strip: false };
  const title = (doc: number) => docs[doc]!.title;
  /** המקום של המסמך הנכון בכל שלב, או 0 אם לא נמצא. */
  const places = (options = defaults) =>
    queries.map((query) => {
      const result = search(query, docs, options);
      return stages.map((stage) => result[stage].indexOf(query.relevant) + 1);
    });
  const rounded = (options = defaults) =>
    Object.values(evaluate(queries, docs, options)).map(({ recall, mrr }) => [recall.toFixed(2), mrr.toFixed(2)]);

  it('ציוני BM25 מהדוגמה המספרית, עם 2 ו-4 חזרות', () => {
    const tokens = docs.map((doc) => tokenize(`${doc.title} ${doc.text}`));
    expect(tokens[0]).toHaveLength(12);
    expect(tokens.flat().length / tokens.length).toBeCloseTo(12.14, 2);
    expect(bm25Scores(['e-4012'], tokens)[0]!.toFixed(2)).toBe('3.18');
    const four = tokens.map((doc, i) => (i ? doc : doc.map((token, j) => (j >= 10 ? 'e-4012' : token))));
    expect(four[0]!.filter((token) => token === 'e-4012')).toHaveLength(4);
    expect(bm25Scores(['e-4012'], four)[0]!.toFixed(2)).toBe('3.90');
  });

  it('המקומות שמופיעים בטבלאות של הפרק', () => {
    expect(places()).toEqual([
      [1, 4, 1, 1],
      [0, 1, 2, 1],
      [0, 1, 1, 1],
      [0, 2, 3, 1],
      [2, 1, 1, 1],
      [1, 1, 1, 1],
    ]);
    expect(title(search(queries[0]!, docs, defaults).vector[0]!)).toBe('קוד E-4120');
  });

  it('המדדים מצעד 6', () => {
    expect(rounded()).toEqual([['0.50', '0.42'], ['0.83', '0.79'], ['1.00', '0.81'], ['1.00', '1.00']]);
  });

  it('צעד 3: "מחיקה לצמיתות" בשתי הרשימות, ולכן ראשון אחרי RRF', () => {
    const { bm25, vector, rrf } = search(queries[1]!, docs, defaults);
    expect(bm25.map(title)).toContain('מחיקה לצמיתות');
    expect(vector.map(title)).toContain('מחיקה לצמיתות');
    expect(title(rrf[0]!)).toBe('מחיקה לצמיתות');
  });

  it('צעד 4: עם מועמד אחד ה-Reranker לא משנה דבר', () => {
    const options = { ...defaults, candidates: 1 };
    for (const query of queries) {
      const { rrf, rerank } = search(query, docs, options);
      expect(rerank).toEqual(rrf);
    }
    expect(rounded(options)[3]).toEqual(['1.00', '0.81']);
    // שלושה מועמדים הם המספר הקטן ביותר שמחזיר MRR של 1.00.
    const mrr = [2, 3, 4, 8].map((candidates) => rounded({ ...defaults, candidates })[3]![1]);
    expect(mrr).toEqual(['0.89', '1.00', '1.00', '1.00']);
  });

  it('צעד 5: הורדת תחיליות מוסיפה מסמכי שגיאה, והמדדים לא משתפרים', () => {
    const options = { ...defaults, strip: true };
    expect(search(queries[0]!, docs, defaults).bm25.map(title)).toEqual(['קוד E-4012']);
    const errors = ['קוד E-4012', 'קוד E-4021', 'קוד E-4090', 'קוד E-4120'];
    expect(search(queries[0]!, docs, options).bm25.map(title).sort()).toEqual(errors);
    expect(rounded(options)).toEqual(rounded());
    expect(places(options)[2]![0]).toBe(0);
  });

  it('משקל בקצה: רק הרשימה עם המשקל קובעת', () => {
    for (const query of queries) {
      const onlyBm25 = search(query, docs, { ...defaults, weight: 0 });
      const onlyVector = search(query, docs, { ...defaults, weight: 1 });
      expect(onlyBm25.rrf).toEqual(onlyBm25.bm25);
      expect(onlyVector.rrf).toEqual(onlyVector.vector);
    }
  });
});

it('המספרים בניחושים ובהסברים של פרק 31 מחושבים', () => {
  const chapter = readFileSync('src/content/chapters/31-hybrid-search.mdx', 'utf8');
  const options = { weight: 0.5, k: 60, candidates: 5, strip: false };
  // הפתיחה: החיפוש הווקטורי מחזיר ראשון את E-4120.
  expect(docs[search(queries[0]!, docs, options).vector[0]!]!.title).toBe('קוד E-4120');
  // idf במסמך אחד ובארבעה מתוך 14.
  const idf = (n: number) => Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)).toFixed(2);
  expect(chapter).toContain(`במסמך אחד מתוך ${docs.length} מקבל ${idf(1)}, ומונח שנמצא בארבעה מקבל ${idf(4)}`);
  // Reranking: 50 מסמכים ב-0.2 שניות.
  const seconds = (count: number) => (0.2 / 50) * count;
  expect(seconds(1000)).toBeCloseTo(4);
  expect(seconds(100_000) / 60).toBeCloseTo(7, 0);
  expect(chapter).toContain(`כ־${Math.round(seconds(1_000_000) / 60)} דקות, לשאלה אחת`);
  // RRF: שוויון במקום 62.
  expect(rrfDuel(62, 60).winner).toBe('tie');
  // עברית: הממוצעים לא משתנים. מדידה: תמיד בין השלושה, לא תמיד ראשון.
  const before = evaluate(queries, docs, options);
  expect(evaluate(queries, docs, { ...options, strip: true })).toEqual(before);
  expect(before.rrf.recall).toBe(1);
  expect(before.rrf.mrr).toBeLessThan(1);
});
