import { describe, expect, it } from 'vitest';
import { chapters, choices, choicesOf, core, parts, projects, recommended, rtlOrder, tracks } from '../../src/lib/curriculum';

const numbers = chapters.map((chapter) => chapter.number);

describe('curriculum.json', () => {
  it('63 פרקים, 0–62 לפי הסדר ובלי כפילות', () => {
    expect(numbers).toEqual(Array.from({ length: 63 }, (_, i) => i));
  });

  it('החלקים ממוספרים ברצף, ובכל חלק יש פרקים', () => {
    expect(parts.map((part) => part.number)).toEqual(parts.map((_, i) => i + 1));
    expect(parts.filter((part) => part.chapters.length === 0)).toEqual([]);
  });

  it('לכל פרק כותרת ורמה מוכרת', () => {
    for (const { title, level } of chapters) {
      expect(title.trim()).not.toBe('');
      expect(['refresher', 'junior', 'advanced']).toContain(level);
    }
  });

  it('38 פרקי ליבה קיימים, בלי כפילות', () => {
    expect(core).toHaveLength(38);
    expect(new Set(core).size).toBe(38);
    expect(numbers).toEqual(expect.arrayContaining(core));
  });

  it('חמישה מסלולים עם מזהים שונים', () => {
    expect(new Set(tracks.map((track) => track.id)).size).toBe(5);
    expect(tracks).toHaveLength(5);
  });

  it('המסלול המומלץ הוא אחד התפקידים', () => {
    expect(recommended).toBe('ai-engineer');
    expect(tracks.map(({ id }) => id)).toContain(recommended);
  });

  it.each(tracks)('מסלול $id מפנה לפרקים קיימים, בלי כפילות ובלי חפיפה לליבה', (track) => {
    expect(track.chapters.length).toBeGreaterThan(0);
    expect(new Set(track.chapters).size).toBe(track.chapters.length);
    expect(numbers).toEqual(expect.arrayContaining(track.chapters));
    expect(track.chapters.filter((n) => core.includes(n))).toEqual([]);
  });

  it('חמישה פרויקטים עם שם, תיאור וטווח פרקים תקין', () => {
    expect(projects).toHaveLength(5);
    for (const { title, description, fromChapter, toChapter } of projects) {
      expect(title.trim()).not.toBe('');
      expect(description.trim()).not.toBe('');
      expect(numbers).toContain(fromChapter);
      expect(numbers).toContain(toChapter);
      expect(fromChapter).toBeLessThan(toChapter);
    }
  });
});

describe('בחירת תפקיד', () => {
  it('פרק ליבה שייך לכל אפשרות, ופרק התמחות רק למסלולים שלו', () => {
    expect(choicesOf(31)).toEqual(choices.map((choice) => choice.id));
    expect(choicesOf(32)).toEqual(['ai-engineer']);
    expect(choicesOf(56)).toEqual([]);
  });

  it('הסיכום מחושב מהנתונים', () => {
    expect(choices[0]!.summary).toBe('38 פרקים שכל תפקיד צריך.');
    expect(choices[1]!.summary).toBe('43 פרקים: 38 בליבה ועוד 5 בהתמחות.');
  });
});

describe('rtlOrder', () => {
  it('מוסיף סימן רק בין שני מונחים באנגלית', () => {
    expect(rtlOrder('Linux, Git ובדיקות')).toBe('Linux, \u200fGit ובדיקות');
    expect(rtlOrder('פרויקט ML: Baseline, חלוקה')).toBe('פרויקט ML: \u200fBaseline, חלוקה');
    expect(rtlOrder('ניטור, Logging ו־Tracing')).toBe('ניטור, Logging ו־Tracing');
  });

  it('משנה בדיוק שבע כותרות', () => {
    const changed = chapters.filter(({ title }) => rtlOrder(title) !== title);
    expect(changed.map(({ number }) => number)).toEqual([0, 1, 10, 23, 28, 50, 53]);
  });
});
