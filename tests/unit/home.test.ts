import { describe, expect, it } from 'vitest';
import { nextTask, resume, taskState } from '../../src/lib/home';

const chapter = {
  number: 31,
  title: 'Hybrid Search',
  href: '/x/',
  steps: [
    { id: 'a', name: 'ראשון' },
    { id: 'b', name: 'שני' },
    { id: 'c', name: 'שלישי' },
  ],
};

describe('המשך לימוד', () => {
  it('ממשיך מהצעד שבו עצרו, גם כשצעד מאוחר יותר הושלם', () => {
    expect(resume(chapter, { done: ['a', 'c'], step: 'b' })).toEqual({
      heading: 'ממשיכים בפרק 31',
      text: 'Hybrid Search. עצרתם בצעד 2 מתוך 3: שני.',
      bar: ['done', 'now', 'done'],
      link: { label: 'להמשיך ללמוד', href: '/x/#b' },
    });
  });

  it('צעד שכבר לא קיים מחזיר להתחלה', () => {
    expect(resume(chapter, { done: ['gone'], step: 'gone' })).toMatchObject({
      bar: ['now', '', ''],
      link: { href: '/x/#a' },
    });
  });

  it('פרק שהסתיים', () => {
    expect(resume(chapter, { done: ['a'], step: 'b', finished: '2026-12-30' })).toMatchObject({
      heading: 'סיימתם את פרק 31',
      bar: ['done', 'done', 'done'],
      link: { label: 'לחזור על הפרק', href: '/x/' },
    });
  });
});

describe('משימות', () => {
  const passed = { practice: ['a', 'b'], interview: ['b', 'c'] };

  it('גמורה רק אחרי ראיון, גם אם לא עברה בתרגול', () => {
    expect(['a', 'b', 'c', 'd'].map((id) => taskState(id, passed))).toEqual(['practice', 'done', 'done', 'new']);
  });

  it('המשימה הבאה: קודם חדשה, אחר כך כזו שחסר בה ראיון, ובסוף הראשונה', () => {
    expect(nextTask(['a', 'b', 'd'], passed)).toBe('d');
    expect(nextTask(['b', 'a'], passed)).toBe('a');
    expect(nextTask(['b', 'c'], passed)).toBe('b');
    expect(nextTask([], passed)).toBeUndefined();
  });
});
