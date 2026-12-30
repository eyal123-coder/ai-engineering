import { describe, expect, it } from 'vitest';
import { loadCode, loadRubric, saveCode, saveRubric, STORAGE_KEY } from '../../src/lib/storage';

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
