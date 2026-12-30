import { describe, expect, it } from 'vitest';
import { questions } from '../../src/data/questions';
import { answer, intervals, reviewStatus, schedule } from '../../src/lib/review';

describe('השאלות', () => {
  it('המזהים ייחודיים ומתחילים במספר הפרק', () => {
    const ids = questions.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { id, chapter } of questions) expect(id).toMatch(new RegExp(`^${chapter}-[a-z0-9-]+$`));
  });

  it('מזהה שפורסם לא נעלם ולא משתנה, כי החזרות נשמרות לפיו', () => {
    // מוסיפים לכאן מזהים חדשים, ולא משנים קיימים.
    expect(questions.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        '31-bm25-cosine-scale',
        '31-cross-encoder-cost',
        '31-recall-ceiling',
        '31-when-not-hybrid',
        '31-rag-wrong-answer',
        '31-reranker-latency',
      ]),
    );
  });
});

describe('החזרה הבאה', () => {
  it('תשובות נכונות: 1, 3, 7, 14, 30, ואז שוב 30', () => {
    let day = '2026-12-31'; // יום אחד אחרי הסיום
    let review;
    const days = [];
    for (let i = 0; i < 6; i++) {
      review = answer(review, true, day);
      days.push(review.days);
      day = review.due;
    }
    expect([intervals[0], ...days]).toEqual([1, 3, 7, 14, 30, 30, 30]);
    expect(day).toBe('2027-04-24');
  });

  it('טעות מחזירה ליום אחד מכל שלב, ומשם מתקדמים מחדש', () => {
    for (const days of intervals) {
      const missed = answer({ days, due: '2026-12-31' }, false, '2026-12-31');
      expect(missed).toEqual({ days: 1, due: '2027-01-01' });
      expect(answer(missed, true, '2027-01-01')).toEqual({ days: 3, due: '2027-01-04' });
    }
    expect(answer(undefined, false, '2026-12-31')).toEqual({ days: 1, due: '2027-01-01' });
  });

  it('באיחור סופרים מהיום שבו ענו', () => {
    expect(answer({ days: 7, due: '2027-01-10' }, true, '2027-02-20')).toEqual({ days: 14, due: '2027-03-06' });
  });
});

describe('מה חוזר היום', () => {
  const list = [
    { id: 'a', chapter: 1 },
    { id: 'b', chapter: 1 },
    { id: 'c', chapter: 2 },
  ];
  const finished = (chapter: number) => ({ 1: '2026-12-30' })[chapter];
  const reviews = { a: { days: 7, due: '2027-01-20' }, c: { days: 3, due: '2026-12-01' } };

  it('רק פרקים שהסתיימו. שאלה חדשה נכנסת יום אחרי הסיום, והמוקדמת ראשונה', () => {
    expect(schedule(list, finished, reviews)).toEqual([
      { id: 'b', chapter: 1, due: '2026-12-31' },
      { id: 'a', chapter: 1, due: '2027-01-20' },
    ]);
    expect(schedule(list, () => undefined, reviews)).toEqual([]);
  });

  it('סדר השאלות לא משנה את החזרות השמורות', () => {
    const due = (all: typeof list) =>
      Object.fromEntries(schedule(all, finished, reviews).map((question) => [question.id, question.due]));
    expect(due([...list].reverse())).toEqual(due(list));
  });
});

it('השורה שמעל השאלה', () => {
  expect(reviewStatus({ answered: 1, knew: 1, left: 2 })).toBe('שאלה 2 מתוך 3');
  expect(reviewStatus({ answered: 3, knew: 2, left: 0 })).toBe('סיימתם להיום. ידעתם 2 מתוך 3. מה שלא ידעתם יחזור מחר.');
  expect(reviewStatus({ answered: 3, knew: 3, left: 0 })).toBe('סיימתם להיום. ידעתם 3 מתוך 3.');
  expect(reviewStatus({ answered: 0, knew: 0, left: 0, next: '2027-01-03' })).toBe(
    'אין שאלות להיום. החזרה הבאה ב־3 בינואר 2027.',
  );
  expect(reviewStatus({ answered: 0, knew: 0, left: 0 })).toContain('החל מהיום שאחרי הסיום');
});
