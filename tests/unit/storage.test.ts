import { describe, expect, it } from 'vitest';
import {
  loadChapter,
  loadCode,
  loadPassed,
  loadRubric,
  loadTrack,
  saveChapter,
  saveCode,
  savePassed,
  saveRubric,
  saveTrack,
  STORAGE_KEY,
} from '../../src/lib/storage';

function memory(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
  return { store: () => store, raw: () => data.get(STORAGE_KEY) };
}

describe('שמירת קוד', () => {
  it('שומרת, קוראת ומוחקת כל משימה בנפרד', () => {
    const { store, raw } = memory();
    expect(loadCode('a', store)).toEqual({ ok: true, code: undefined });
    expect(saveCode('a', 'x = 1', store)).toBe(true);
    expect(saveCode('b', '', store)).toBe(true);
    expect(loadCode('a', store).code).toBe('x = 1');
    expect(loadCode('b', store).code).toBe('');
    expect(saveCode('a', undefined, store)).toBe(true);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { b: '' } });
  });

  it('שומרת על שדות אחרים שכבר קיימים', () => {
    const { store, raw } = memory('{"version":1,"code":{},"other":5}');
    saveCode('a', 'x', store);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { a: 'x' }, other: 5 });
  });

  it.each(['garbage', '', 'null', '[]', '{"version":2,"code":{}}', '{"version":1}', '{"version":1,"code":[]}'])(
    'נתונים שאי אפשר לקרוא (%j) לא נדרסים',
    (broken) => {
      const { store, raw } = memory(broken);
      expect(loadCode('a', store)).toEqual({ ok: false });
      expect(saveCode('a', 'x', store)).toBe(false);
      expect(raw()).toBe(broken);
    },
  );

  it('ממשיכה בלי שמירה כשהגישה חסומה או כשאין מקום', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    const full = () => ({ getItem: () => null, setItem: blocked });
    expect(loadCode('a', blocked)).toEqual({ ok: false });
    expect(saveCode('a', 'x', blocked)).toBe(false);
    expect(saveCode('a', 'x', full)).toBe(false);
  });
});

describe('שמירת המחוון', () => {
  it('נוספת לנתונים שנשמרו לפני שהיה מחוון, בלי לפגוע בקוד', () => {
    const { store, raw } = memory('{"version":1,"code":{"a":"x"}}');
    expect(loadRubric('design', store)).toEqual({ ok: true, checked: [] });
    expect(saveRubric('design', ['speed', 'cost'], store)).toBe(true);
    expect(loadRubric('design', store).checked).toEqual(['speed', 'cost']);
    saveCode('a', 'y', store);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { a: 'y' }, rubric: { design: ['speed', 'cost'] } });
  });

  it('מחוון פגום לא נדרס, והקוד ממשיך להישמר', () => {
    const { store, raw } = memory('{"version":1,"code":{},"rubric":5}');
    expect(loadRubric('design', store)).toEqual({ ok: false, checked: [] });
    expect(saveRubric('design', ['speed'], store)).toBe(false);
    expect(saveCode('a', 'x', store)).toBe(true);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { a: 'x' }, rubric: 5 });
  });

  it('ממשיכה בלי שמירה כשהנתונים פגומים או חסומים', () => {
    const { store, raw } = memory('garbage');
    const blocked = () => {
      throw new Error('SecurityError');
    };
    for (const source of [store, blocked]) {
      expect(loadRubric('design', source)).toEqual({ ok: false, checked: [] });
      expect(saveRubric('design', ['speed'], source)).toBe(false);
    }
    expect(raw()).toBe('garbage');
  });
});

describe('שמירת ההתקדמות', () => {
  const old = '{"version":1,"code":{"a":"x"},"rubric":{"design":["speed"]}}';

  it('נוספת לנתונים קיימים, בלי לפגוע בקוד ובמחוון', () => {
    const { store, raw } = memory(old);
    expect(loadChapter(31, store)).toEqual({ ok: true, progress: { done: [] } });
    expect(loadTrack(store)).toEqual({ ok: true, track: undefined });
    expect(saveChapter(31, () => ({ done: ['why'], step: 'bm25', finished: '2026-12-30' }), store)).toBe(true);
    expect(saveTrack('ai-engineer', store)).toBe(true);
    expect(loadTrack(store).track).toBe('ai-engineer');
    expect(JSON.parse(raw()!)).toEqual({
      ...JSON.parse(old),
      chapters: { 31: { done: ['why'], step: 'bm25', finished: '2026-12-30' } },
      current: 31,
      track: 'ai-engineer',
    });
  });

  it('כל פרק נפרד, והעדכון מקבל את מה ששמור עכשיו', () => {
    const { store } = memory();
    const add = (id: string) => ({ done, ...rest }: { done: string[] }) => ({ ...rest, done: [...done, id] });
    saveChapter(31, add('why'), store);
    saveChapter(31, add('bm25'), store);
    saveChapter(30, add('intro'), store);
    expect(loadChapter(31, store).progress.done).toEqual(['why', 'bm25']);
    expect(loadChapter(30, store).progress.done).toEqual(['intro']);
  });

  it.each(['5', '[]', '{"31":5}', '{"31":{"done":"why"}}'])('התקדמות פגומה (%s) לא נדרסת, והקוד נשמר', (broken) => {
    const { store, raw } = memory(`{"version":1,"code":{},"chapters":${broken}}`);
    expect(loadChapter(31, store)).toEqual({ ok: false, progress: { done: [] } });
    expect(saveChapter(31, () => ({ done: ['why'] }), store)).toBe(false);
    expect(saveCode('a', 'x', store)).toBe(true);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { a: 'x' }, chapters: JSON.parse(broken) });
  });

  it('ממשיכה בלי שמירה כשהנתונים פגומים או חסומים', () => {
    const { store, raw } = memory('garbage');
    const blocked = () => {
      throw new Error('SecurityError');
    };
    for (const source of [store, blocked]) {
      expect(loadChapter(31, source).ok).toBe(false);
      expect(saveChapter(31, (progress) => progress, source)).toBe(false);
      expect(loadTrack(source)).toEqual({ ok: false });
      expect(saveTrack('core', source)).toBe(false);
    }
    expect(raw()).toBe('garbage');
  });
});

describe('משימות שעברו', () => {
  it('נשמרות פעם אחת, ונשארות גם כשהקוד נמחק', () => {
    const { store, raw } = memory('{"version":1,"code":{"a":"x"}}');
    expect(loadPassed(store)).toEqual({ ok: true, passed: [] });
    expect(savePassed('a', store)).toBe(true);
    savePassed('b', store);
    savePassed('a', store);
    saveCode('a', undefined, store);
    expect(loadPassed(store).passed).toEqual(['a', 'b']);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: {}, passed: ['a', 'b'] });
  });

  it('נתון פגום לא נדרס', () => {
    const { store, raw } = memory('{"version":1,"code":{},"passed":5}');
    expect(loadPassed(store)).toEqual({ ok: false, passed: [] });
    expect(savePassed('a', store)).toBe(false);
    expect(JSON.parse(raw()!).passed).toBe(5);
  });
});
