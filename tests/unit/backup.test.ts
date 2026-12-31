import { describe, expect, it } from 'vitest';
import { backupText, parseBackup, parseSaved, summary, summaryRows } from '../../src/lib/backup';
import { replaceAll, STORAGE_KEY, type Saved } from '../../src/lib/storage';

const full: Saved = {
  version: 1,
  code: { '31-fuse': 'def f():\n    return "<b>"', '31-fuse:interview': '', '31-debug': 'x' },
  rubric: { '31-design': ['cost', 'latency'] },
  passed: ['31-fuse', '31-debug'],
  passedInterview: ['31-debug'],
  chapters: { 31: { done: ['why'], step: 'rrf', finished: '2026-12-30' }, 25: { done: [] } },
  current: 31,
  track: 'ai-engineer',
  theme: 'dark',
  review: { '31-recall-ceiling': { days: 3, due: '2027-01-03' } },
};
const file = (saved: unknown, more: object = {}) =>
  JSON.stringify({ app: 'ai-engineering', exported: '2026-12-30', saved, ...more });

describe('קובץ תקין', () => {
  it('ייצוא ואז ייבוא מחזירים בדיוק את אותם נתונים', () => {
    expect(parseBackup(backupText(JSON.stringify(full), '2026-12-30'))).toEqual({
      ok: true,
      saved: full,
      exported: '2026-12-30',
    });
    expect(parseBackup(backupText(null, '2026-12-30'))).toMatchObject({ ok: true, saved: { version: 1, code: {} } });
  });

  it('נתונים פגומים מגובים כמו שהם', () => {
    expect(parseSaved('{broken')).toBeUndefined();
    expect(backupText('{broken', '2026-12-30')).toBe('{broken');
  });

  it('סיכום', () => {
    const name = (id?: string) => (id === 'ai-engineer' ? 'AI Engineer' : 'לא נבחר');
    expect(summary(full, name)).toEqual(['2', '1', '2, מהן 1 בראיון', '2', '1', 'AI Engineer']);
    expect(summary({ version: 1, code: {} }, name)).toEqual(['0', '0', '0', '0', '0', 'לא נבחר']);
    expect(summary(full, name)).toHaveLength(summaryRows.length);
  });
});

describe('קובץ לא תקין', () => {
  it('לא קובץ של האתר, או גרסה אחרת', () => {
    for (const text of ['', '{', 'null', '[]', '"x"', '{}', '{"version":1,"code":{}}', file([]), file(full, { app: 'x' })]) {
      expect(parseBackup(text)).toEqual({ ok: false, message: 'זה לא קובץ גיבוי של האתר.' });
    }
    expect(parseBackup(file({ ...full, version: 2 }))).toMatchObject({ message: expect.stringContaining('גרסה אחרת') });
  });

  const script = '<script>alert(1)</script>';
  const cases: Record<string, unknown> = {
    'בלי גרסה': { code: {} },
    'גרסה כטקסט': { ...full, version: '1' },
    'בלי code': { version: 1 },
    'שדה לא מוכר': { ...full, extra: 1 },
    'קוד שאינו טקסט': { ...full, code: { a: 1 } },
    'תגית במזהה משימה': { ...full, code: { [script]: 'x' } },
    'rubric כרשימה': { ...full, rubric: [] },
    'תגית בסעיף': { ...full, rubric: { a: [script] } },
    'passed כטקסט': { ...full, passed: '31-fuse' },
    'תגית ב-passed': { ...full, passed: [script] },
    'מספר ב-passedInterview': { ...full, passedInterview: [1] },
    'מספר פרק לא תקין': { ...full, chapters: { x: { done: [] } } },
    'פרק בלי done': { ...full, chapters: { 31: {} } },
    'תגית בצעד': { ...full, chapters: { 31: { done: [], step: script } } },
    'תאריך סיום לא קיים': { ...full, chapters: { 31: { done: [], finished: '2026-02-30' } } },
    'שדה לא מוכר בפרק': { ...full, chapters: { 31: { done: [], html: script } } },
    'current כטקסט': { ...full, current: '31' },
    'current שלילי': { ...full, current: -1 },
    'תגית בתפקיד': { ...full, track: script },
    'null בתפקיד': { ...full, track: null },
    'מצב תצוגה לא מוכר': { ...full, theme: 'blue' },
    'תגית במצב תצוגה': { ...full, theme: script },
    'null במצב תצוגה': { ...full, theme: null },
    'חזרה בלי תאריך': { ...full, review: { a: { days: 1 } } },
    'חזרה עם 0 ימים': { ...full, review: { a: { days: 0, due: '2027-01-01' } } },
    'חזרה עם תגית בתאריך': { ...full, review: { a: { days: 1, due: script } } },
  };
  for (const [name, saved] of Object.entries(cases)) {
    it(name, () => {
      const parsed = parseBackup(file(saved));
      expect(parsed).toEqual({ ok: false, message: 'חלק מהנתונים בקובץ לא תקינים.' });
    });
  }

  it('תגית בתאריך הייצוא, שדה נוסף בקובץ ו-__proto__', () => {
    expect(parseBackup(file(full, { exported: script })).ok).toBe(false);
    expect(parseBackup(file(full, { extra: 1 })).ok).toBe(false);
    const proto = '{"app":"ai-engineering","exported":"2026-12-30","saved":{"version":1,"code":{},"__proto__":{"x":1}}}';
    expect(parseBackup(proto).ok).toBe(false);
    expect(parseBackup(proto.replace('"code":{},"__proto__"', '"code":{"__proto__":"x"},"rubric"')).ok).toBe(false);
  });
});

describe('החלפה', () => {
  it('מחליפה הכול, ולא ממזגת', () => {
    const data = new Map([[STORAGE_KEY, JSON.stringify(full)], ['other', 'x']]);
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(replaceAll({ version: 1, code: { a: 'b' } }, () => store)).toBe(true);
    expect(JSON.parse(data.get(STORAGE_KEY)!)).toEqual({ version: 1, code: { a: 'b' } });
    expect(data.get('other')).toBe('x');
  });

  it('כתיבה אחת בלבד, וכישלון מחזיר false', () => {
    let writes = 0;
    const store = {
      getItem: () => null,
      setItem: () => {
        writes++;
        throw new Error('full');
      },
    };
    expect(replaceAll(full, () => store)).toBe(false);
    expect(writes).toBe(1);
    expect(replaceAll(full, () => { throw new Error('blocked'); })).toBe(false);
  });
});
