import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installEarly,
  loadChapter,
  loadCode,
  loadCurrent,
  loadPassed,
  loadReviews,
  loadRubric,
  loadTrack,
  saveChapter,
  saveCode,
  savePassed,
  saveReview,
  saveRubric,
  saveTrack,
  STORAGE_KEY,
  takeOver,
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
  it('תרגול וראיון נשמרים בנפרד, פעם אחת, ונשארים גם כשהקוד נמחק', () => {
    const { store, raw } = memory('{"version":1,"code":{"a":"x"}}');
    expect(loadPassed(store)).toEqual({ ok: true, practice: [], interview: [] });
    expect(savePassed('a', 'practice', store)).toBe(true);
    savePassed('b', 'interview', store);
    savePassed('b', 'interview', store);
    savePassed('a', 'practice', store);
    saveCode('a', undefined, store);
    expect(loadPassed(store)).toEqual({ ok: true, practice: ['a'], interview: ['b'] });
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: {}, passed: ['a'], passedInterview: ['b'] });
  });

  it('סימון ישן, שלא ידוע מאיפה הגיע, נחשב כתרגול ולא נמחק', () => {
    const { store, raw } = memory('{"version":1,"code":{},"passed":["old"]}');
    expect(loadPassed(store)).toEqual({ ok: true, practice: ['old'], interview: [] });
    savePassed('new', 'interview', store);
    savePassed('old', 'interview', store);
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: {}, passed: ['old'], passedInterview: ['new', 'old'] });
  });

  it.each(['passed', 'passedInterview'])('נתון פגום ב-%s לא נדרס', (field) => {
    const { store, raw } = memory(`{"version":1,"code":{},"${field}":5}`);
    expect(loadPassed(store)).toEqual({ ok: false, practice: [], interview: [] });
    expect(savePassed('a', 'practice', store)).toBe(false);
    expect(savePassed('a', 'interview', store)).toBe(false);
    expect(JSON.parse(raw()!)[field]).toBe(5);
  });
});

it('הפרק האחרון', () => {
  const { store } = memory();
  expect(loadCurrent(store)).toEqual({ ok: true, current: undefined });
  saveChapter(31, (progress) => progress, store);
  expect(loadCurrent(store)).toEqual({ ok: true, current: 31 });
  expect(loadCurrent(memory('garbage').store)).toEqual({ ok: false });
  expect(loadCurrent(memory('{"version":1,"code":{},"current":"x"}').store).current).toBeUndefined();
});

describe('האחסון משותף עם אתרים אחרים באותו דומיין', () => {
  const files = (folder: string) =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(ts|astro|mdx|js|mjs)$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name));
  const code = files('src').map((file) => ({ file, text: readFileSync(file, 'utf8') }));

  it('רק storage.ts נוגע באחסון, והמפתח היחיד מתחיל בשם הפרויקט', () => {
    expect(STORAGE_KEY).toMatch(/^ai-engineering/);
    const used = code.filter(({ text }) => /\b(localStorage|sessionStorage|indexedDB)\b/.test(text));
    expect(used.map(({ file }) => file)).toEqual([join('src', 'lib', 'storage.ts')]);
    const keys = [...used[0]!.text.matchAll(/\.(?:getItem|setItem|removeItem)\((\w+|'[^']*')/g)].map(([, key]) => key);
    expect(keys.length).toBeGreaterThan(0);
    expect(new Set(keys)).toEqual(new Set(['STORAGE_KEY']));
  });

  it('אין clear() על האחסון, לא באתר ולא בבדיקות הדפדפן', () => {
    const tests = files(join('tests', 'e2e')).map((file) => ({ file, text: readFileSync(file, 'utf8') }));
    const clearing = [...code, ...tests].filter(({ text }) => /[sS]torage\s*\.\s*clear\s*\(/.test(text));
    expect(clearing.map(({ file }) => file)).toEqual([]);
  });
});

describe('חזרות', () => {
  const review = { days: 3, due: '2027-01-03' };

  it('נשמרות לפי id, בלי לשנות שדות אחרים', () => {
    const { store, raw } = memory('{"version":1,"code":{"a":"x"},"track":"core"}');
    expect(loadReviews(store)).toEqual({ ok: true, reviews: {} });
    expect(saveReview('q', review, store)).toBe(true);
    expect(loadReviews(store).reviews).toEqual({ q: review });
    expect(JSON.parse(raw()!)).toEqual({ version: 1, code: { a: 'x' }, track: 'core', review: { q: review } });
  });

  it('ביטול הסיום לא מוחק אותן', () => {
    const { store } = memory();
    saveChapter(31, (stored) => ({ ...stored, finished: '2026-12-30' }), store);
    saveReview('q', review, store);
    saveChapter(31, (stored) => ({ ...stored, finished: undefined }), store);
    expect(loadReviews(store).reviews).toEqual({ q: review });
  });

  it('רשומה פגומה לא מוצגת, ושדה פגום לא נדרס', () => {
    const broken = memory('{"version":1,"code":{},"review":{"q":{"days":1},"r":{"days":3,"due":"2027-01-03"}}}');
    expect(loadReviews(broken.store)).toEqual({ ok: true, reviews: { r: review } });
    const text = '{"version":1,"code":{},"review":[]}';
    const { store, raw } = memory(text);
    expect(loadReviews(store).ok).toBe(false);
    expect(saveReview('q', review, store)).toBe(false);
    expect(raw()).toBe(text);
  });
});

describe('שמירה מוקדמת, לפני שהסקריפט של הרכיב נטען', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** מריץ מתוך טקסט, כמו בדף. שימוש במשהו שמוגדר מחוץ לפונקציה ייכשל כאן. */
  function install(store: () => object) {
    const window = {} as Window;
    vi.stubGlobal('window', window);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: store });
    new Function(`(${installEarly})('${STORAGE_KEY}')`)();
    return window.early;
  }

  /** רכיב מינימלי: השדות שהמנגנון קורא, ואירוע אחד. */
  function component(dataset: Record<string, string>, fields: { value: string; checked?: boolean }[]) {
    let listener = (_event: object) => {};
    const root = {
      dataset,
      querySelector: () => fields[0],
      querySelectorAll: () => fields,
      addEventListener: (_type: string, added: typeof listener) => (listener = added),
    };
    return { root: root as unknown as HTMLElement, fire: (matches = true) => listener({ target: { matches: () => matches } }) };
  }

  const states = [
    undefined,
    '{"version":1,"code":{"t":"old","b":"y"},"track":"core","rubric":{"r":["a"],"q":["z"]},"current":25}',
    '{"version":1,"code":{},"chapters":{"31":{"done":["a"],"step":"a","finished":"2026-12-30"},"25":{"done":[]}},"current":25}',
    '{broken',
    '[]',
    '{"version":2,"code":{}}',
    '{"version":1}',
    '{"version":1,"code":{},"chapters":[],"rubric":[]}',
    '{"version":1,"code":{},"chapters":{"31":{"done":"a"}},"rubric":{"r":5}}',
  ];
  const parse = (text?: string) => (text?.startsWith('{broken') ? text : text && JSON.parse(text));
  const withDone = (done: string[], id: string) => [...new Set([...done, id])];

  it.each(states)('כותבת בדיוק מה שהשמירה הרגילה כותבת: %s', (initial) => {
    const expected = memory(initial);
    const actual = memory(initial);
    const early = install(actual.store);

    const editor = { value: 'start' };
    const code = component({ task: 't' }, [editor]);
    early.code(code.root);
    expect(editor.value).toBe(loadCode('t', expected.store).code ?? 'start');
    editor.value = 'new';
    code.fire();
    expect(!code.root.dataset.unsaved).toBe(saveCode('t', 'new', expected.store));

    const radios = ['core', 'all'].map((value) => ({ value, checked: value === 'all' }));
    const track = component({}, radios);
    early.track(track.root);
    expect(radios[0]!.checked).toBe(loadTrack(expected.store).track === 'core');
    radios.forEach((radio) => (radio.checked = radio.value === 'all'));
    track.fire();
    expect(!track.root.dataset.unsaved).toBe(saveTrack('all', expected.store));

    const boxes = ['a', 'b'].map((value) => ({ value, checked: false }));
    const rubric = component({ rubric: 'r' }, boxes);
    early.rubric(rubric.root);
    expect(boxes.filter(({ checked }) => checked).map(({ value }) => value)).toEqual(
      loadRubric('r', expected.store).checked,
    );
    boxes[1]!.checked = true;
    rubric.fire();
    const marked = boxes.filter(({ checked }) => checked).map(({ value }) => value);
    expect(!rubric.root.dataset.unsaved).toBe(saveRubric('r', marked, expected.store));

    const { root: chapter } = component({ chapter: '31' }, []);
    for (const id of ['a', 'b']) {
      const ok = saveChapter(31, (stored) => ({ ...stored, done: withDone(stored.done, id) }), expected.store);
      early.step(chapter, { done: id });
      expect(!chapter.dataset.unsaved).toBe(ok);
      saveChapter(31, (stored) => ({ ...stored, step: id }), expected.store);
      early.step(chapter, { step: id });
    }
    expect(parse(actual.raw())).toEqual(parse(expected.raw()));
  });

  it('מפסיקה לשמור אחרי takeOver, ומתעלמת מלחיצה שלא על השדה עצמו', () => {
    const { store, raw } = memory();
    const editor = { value: 'x' };
    const { root, fire } = component({ task: 't' }, [editor]);
    install(store).code(root);
    fire(false);
    expect(raw()).toBeUndefined();
    expect(takeOver(root)).toBeUndefined();
    fire();
    expect(raw()).toBeUndefined();
  });

  it('אחסון חסום: לא זורקת, לא משנה את השדה, ומסמנת מה לא נשמר', () => {
    const early = install(() => {
      throw new Error('blocked');
    });
    const editor = { value: 'typed' };
    const { root, fire } = component({ task: 't' }, [editor]);
    early.code(root);
    fire();
    expect(editor.value).toBe('typed');
    expect(takeOver(root)).toBe('true');
    const { root: chapter } = component({ chapter: '31' }, []);
    early.step(chapter, { done: 'a' });
    early.step(chapter, { step: 'b' });
    early.step(chapter, { done: 'b' });
    expect(takeOver(chapter)).toBe('a b');
  });
});
