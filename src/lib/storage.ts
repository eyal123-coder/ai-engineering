/** ההתקדמות שנשמרת בדפדפן. שינוי מבנה דורש גרסה חדשה והמרה, בלי למחוק נתונים קיימים. */
interface Saved {
  version: 1;
  /** הקוד שנכתב בכל משימה, לפי המזהה שלה. */
  code: Record<string, string>;
  /** הסעיפים שסומנו בכל מחוון. חסר אצל מי ששמר לפני שהמחוון נוסף. */
  rubric?: Record<string, string[]>;
}

export const STORAGE_KEY = 'ai-engineering';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** זורק שגיאה אם השמירה חסומה, או אם הנתונים פגומים או מגרסה אחרת. */
function read(store: Store): Saved {
  const text = store.getItem(STORAGE_KEY);
  if (text === null) return { version: 1, code: {} };
  const saved: unknown = JSON.parse(text);
  if (!isObject(saved) || saved.version !== 1 || !isObject(saved.code)) throw new Error('unknown format');
  return saved as unknown as Saved;
}

/** מעדכן שדה אחד ושומר. מחזיר false אם אי אפשר לשמור, ולא דורס נתונים שאי אפשר לקרוא. */
function update(change: (saved: Saved) => Partial<Saved>, store: () => Store): boolean {
  try {
    const target = store();
    const saved = read(target);
    // JSON.stringify משמיט ערכים שהם undefined.
    target.setItem(STORAGE_KEY, JSON.stringify({ ...saved, ...change(saved) }));
    return true;
  } catch {
    return false;
  }
}

/** הקוד השמור. ok הוא false כשאי אפשר לשמור, ואז ממשיכים לעבוד בלי שמירה. */
export function loadCode(task: string, store: () => Store = () => localStorage): { ok: boolean; code?: string } {
  try {
    const code = read(store()).code[task];
    return { ok: true, code: typeof code === 'string' ? code : undefined };
  } catch {
    return { ok: false };
  }
}

/** שומר קוד, או מוחק אותו כשהוא undefined. */
export function saveCode(task: string, code: string | undefined, store: () => Store = () => localStorage): boolean {
  return update((saved) => ({ code: { ...saved.code, [task]: code } as Saved['code'] }), store);
}

function readRubric({ rubric = {} }: Saved): Record<string, string[]> {
  if (!isObject(rubric)) throw new Error('unknown format');
  return rubric;
}

/** הסעיפים שסומנו במחוון. */
export function loadRubric(id: string, store: () => Store = () => localStorage): { ok: boolean; checked: string[] } {
  try {
    const checked: unknown = readRubric(read(store()))[id];
    return { ok: true, checked: Array.isArray(checked) ? checked : [] };
  } catch {
    return { ok: false, checked: [] };
  }
}

export function saveRubric(id: string, checked: string[], store: () => Store = () => localStorage): boolean {
  return update((saved) => ({ rubric: { ...readRubric(saved), [id]: checked } }), store);
}
