/** ההתקדמות שנשמרת בדפדפן. שינוי מבנה דורש גרסה חדשה והמרה, בלי למחוק נתונים קיימים. */
interface Saved {
  version: 1;
  /** הקוד שנכתב בכל משימה, לפי המזהה שלה. */
  code: Record<string, string>;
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

/** הקוד השמור. ok הוא false כשאי אפשר לשמור, ואז ממשיכים לעבוד בלי שמירה. */
export function loadCode(task: string, store: () => Store = () => localStorage): { ok: boolean; code?: string } {
  try {
    const code = read(store()).code[task];
    return { ok: true, code: typeof code === 'string' ? code : undefined };
  } catch {
    return { ok: false };
  }
}

/** שומר קוד, או מוחק אותו כשהוא undefined. לא דורס נתונים שאי אפשר לקרוא. */
export function saveCode(task: string, code: string | undefined, store: () => Store = () => localStorage): boolean {
  try {
    const target = store();
    const saved = read(target);
    // JSON.stringify משמיט ערכים שהם undefined.
    const next = { ...saved, code: { ...saved.code, [task]: code } };
    target.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
