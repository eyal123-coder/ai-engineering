import type { PythonTest } from '../lib/python';

export interface Task {
  /** המזהה שלפיו הקוד נשמר בדפדפן. לא משנים אותו אחרי הפרסום. */
  id: string;
  starter: string;
  tests: PythonTest[];
}

export const fuse: Task = {
  id: '31-fuse',
  starter: `def fuse_scores(bm25, dense, alpha=0.5):
    # {"a": 7.1, "b": 2.0, "d": 1.0}, {"b": 0.8, "c": 0.3} -> ["b", "a", "c", "d"]
    pass
`,
  tests: [
    {
      name: 'הדוגמה מהקוד',
      call: 'fuse_scores({"a": 7.1, "b": 2.0, "d": 1.0}, {"b": 0.8, "c": 0.3})',
      expected: '["b", "a", "c", "d"]',
    },
    {
      name: 'רק BM25 כש־alpha הוא 0',
      call: 'fuse_scores({"a": 1, "b": 9, "c": 5}, {"a": 1.0, "c": 0.2}, 0)',
      expected: '["b", "c", "a"]',
    },
    {
      name: 'ציונים שווים מקבלים 1',
      call: 'fuse_scores({"b": 3, "c": 3}, {"a": 0.9, "b": 0.1, "c": 0.5}, 0.6)',
      expected: '["c", "a", "b"]',
    },
    { name: 'מסמך יחיד בכל מילון', call: 'fuse_scores({"x": 4}, {"y": 0.7}, 0.7)', expected: '["y", "x"]' },
    { name: 'מילון ריק', call: 'fuse_scores({}, {"b": 0.2, "a": 0.9})', expected: '["a", "b"]' },
  ],
};

export const debug: Task = {
  id: '31-debug',
  starter: `def hybrid_search(bm25, dense, allowed, top_k=3, k=60):
    scores = {}
    for ranking in (bm25[:top_k], dense[:top_k]):
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] = 1 / (k + rank)
    order = sorted(scores, key=scores.get)
    return [d for d in order[:top_k] if d in allowed]
`,
  tests: [
    {
      name: 'הסכמה בין הרשימות מנצחת',
      call: 'hybrid_search(["a", "b", "c"], ["b", "d", "e"], set("abcde"))',
      expected: '["b", "a", "d"]',
    },
    {
      name: 'מסמך שנמצא עמוק בשתי הרשימות',
      call: 'hybrid_search(["a", "b", "x"], ["c", "d", "x"], set("abcdx"), top_k=2)',
      expected: '["x", "a"]',
    },
    {
      name: 'מסמכים אסורים לא תופסים מקום',
      call: 'hybrid_search(["s1", "s2", "a", "b"], ["s1", "b", "a"], {"a", "b"}, top_k=2)',
      expected: '["a", "b"]',
    },
    { name: 'מותר רק מסמך אחד', call: 'hybrid_search(["s", "a"], ["s"], {"a"}, top_k=1)', expected: '["a"]' },
    { name: 'אין הרשאות בכלל', call: 'hybrid_search(["a"], ["b"], set())', expected: '[]' },
  ],
};

export const ndcg: Task = {
  id: '31-ndcg',
  starter: `import math

def ndcg_at_k(results, relevance, k):
    # ["a", "b"], {"a": 1, "b": 3}, 2 -> 0.797
    pass
`,
  tests: [
    { name: 'הדוגמה מהקוד', call: 'round(ndcg_at_k(["a", "b"], {"a": 1, "b": 3}, 2), 3)', expected: '0.797' },
    { name: 'סדר מושלם', call: 'round(ndcg_at_k(["b", "a"], {"a": 1, "b": 3}, 2), 3)', expected: '1.0' },
    { name: 'מסמך רלוונטי שלא הוחזר', call: 'round(ndcg_at_k(["a"], {"a": 1, "b": 1}, 2), 3)', expected: '0.613' },
    { name: 'חיתוך ב־k', call: 'round(ndcg_at_k(["x", "a"], {"a": 2}, 1), 3)', expected: '0.0' },
    { name: 'אין מסמך רלוונטי', call: 'ndcg_at_k(["x"], {}, 3)', expected: '0' },
  ],
};
