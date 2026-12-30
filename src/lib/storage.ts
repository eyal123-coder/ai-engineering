import { isDay } from './date';

/** ההתקדמות שנשמרת בדפדפן. שינוי מבנה דורש גרסה חדשה והמרה, בלי למחוק נתונים קיימים. */
export interface Saved {
  version: 1;
  /** הקוד שנכתב בכל משימה, לפי המזהה שלה. */
  code: Record<string, string>;
  /** הסעיפים שסומנו בכל מחוון. חסר אצל מי ששמר לפני שהמחוון נוסף. */
  rubric?: Record<string, string[]>;
  /** משימות שעברו בתרגול. כולל סימונים ישנים, מלפני שראיון נשמר בנפרד. */
  passed?: string[];
  /** משימות שעברו במצב ראיון. */
  passedInterview?: string[];
  /** ההתקדמות בכל פרק, לפי מספר הפרק. */
  chapters?: Record<string, ChapterProgress>;
  /** הפרק האחרון שלמדו בו. */
  current?: number;
  /** התפקיד שנבחר בתוכן העניינים. */
  track?: string;
  /** החזרות, לפי ה-id של השאלה. נשארות גם אחרי "ביטול הסיום". */
  review?: Record<string, Review>;
}

/** החזרה הבאה של שאלה. */
export interface Review {
  /** כמה ימים מחכים לה. */
  days: number;
  /** היום שבו היא חוזרת, למשל 2026-12-30. */
  due: string;
}

export interface ChapterProgress {
  /** ה-id של הצעדים שהושלמו. */
  done: string[];
  /** ה-id של הצעד שבו עצרו. */
  step?: string;
  /** היום שבו סיימו את הפרק, למשל 2026-12-30. */
  finished?: string;
}

/** המפתח היחיד של האתר. אתרים אחרים באותו דומיין חולקים את האחסון, ולכן אין שימוש ב-clear(). */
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

function readChapter({ chapters = {} }: Saved, number: number): ChapterProgress {
  if (!isObject(chapters)) throw new Error('unknown format');
  const progress: unknown = chapters[number] ?? { done: [] };
  if (!isObject(progress) || !Array.isArray(progress.done)) throw new Error('unknown format');
  return progress as unknown as ChapterProgress;
}

/** ההתקדמות בפרק. */
export function loadChapter(
  number: number,
  store: () => Store = () => localStorage,
): { ok: boolean; progress: ChapterProgress } {
  try {
    return { ok: true, progress: readChapter(read(store()), number) };
  } catch {
    return { ok: false, progress: { done: [] } };
  }
}

/** מעדכן את ההתקדמות בפרק, ומסמן אותו כפרק האחרון. change מקבלת את מה ששמור עכשיו, גם אם השתנה בלשונית אחרת. */
export function saveChapter(
  number: number,
  change: (progress: ChapterProgress) => ChapterProgress,
  store: () => Store = () => localStorage,
): boolean {
  return update(
    (saved) => ({ chapters: { ...saved.chapters, [number]: change(readChapter(saved, number)) }, current: number }),
    store,
  );
}

/** התפקיד שנבחר בתוכן העניינים. */
export function loadTrack(store: () => Store = () => localStorage): { ok: boolean; track?: string } {
  try {
    const { track } = read(store());
    return { ok: true, track: typeof track === 'string' ? track : undefined };
  } catch {
    return { ok: false };
  }
}

export function saveTrack(track: string, store: () => Store = () => localStorage): boolean {
  return update(() => ({ track }), store);
}

/** המשימות שכל הבדיקות שלהן עברו, לפי המקום שבו זה קרה. */
export interface Passed {
  practice: string[];
  interview: string[];
}

function readPassed({ passed = [], passedInterview = [] }: Saved): Passed {
  if (!Array.isArray(passed) || !Array.isArray(passedInterview)) throw new Error('unknown format');
  return { practice: passed, interview: passedInterview };
}

export function loadPassed(store: () => Store = () => localStorage): { ok: boolean } & Passed {
  try {
    return { ok: true, ...readPassed(read(store())) };
  } catch {
    return { ok: false, practice: [], interview: [] };
  }
}

export function savePassed(task: string, mode: keyof Passed, store: () => Store = () => localStorage): boolean {
  const field = mode === 'interview' ? 'passedInterview' : 'passed';
  return update((saved) => ({ [field]: [...new Set([...readPassed(saved)[mode], task])] }), store);
}

/** הפרק האחרון שלמדו בו. */
export function loadCurrent(store: () => Store = () => localStorage): { ok: boolean; current?: number } {
  try {
    const { current } = read(store());
    return { ok: true, current: typeof current === 'number' ? current : undefined };
  } catch {
    return { ok: false };
  }
}

function readReviews({ review = {} }: Saved): Record<string, Review> {
  if (!isObject(review)) throw new Error('unknown format');
  return review;
}

/** רשומה פגומה נחשבת כשאלה שטרם ענו עליה. */
const isReview = (value: unknown): value is Review =>
  isObject(value) && typeof value.days === 'number' && isDay(String(value.due));

/** החזרות של כל השאלות שענו עליהן. */
export function loadReviews(store: () => Store = () => localStorage): { ok: boolean; reviews: Record<string, Review> } {
  try {
    const entries = Object.entries(readReviews(read(store())));
    return { ok: true, reviews: Object.fromEntries(entries.filter(([, value]) => isReview(value))) };
  } catch {
    return { ok: false, reviews: {} };
  }
}

export function saveReview(id: string, review: Review, store: () => Store = () => localStorage): boolean {
  return update((saved) => ({ review: { ...readReviews(saved), [id]: review } }), store);
}

/** מה ששמור, כטקסט ובלי בדיקה. לגיבוי, שצריך לעבוד גם כשהנתונים פגומים. */
export function loadText(store: () => Store = () => localStorage): { ok: boolean; text: string | null } {
  try {
    return { ok: true, text: store().getItem(STORAGE_KEY) };
  } catch {
    return { ok: false, text: null };
  }
}

/**
 * מחליף את כל ההתקדמות, גם אם מה ששמור פגום. רק אחרי שהקובץ נבדק והלומד אישר.
 * הכול נכתב ב-setItem אחד, ולכן כישלון משאיר את המצב הקודם.
 */
export function replaceAll(saved: Saved, store: () => Store = () => localStorage): boolean {
  try {
    store().setItem(STORAGE_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

/**
 * שומר צעד לפני ש-saveChapter נטען מהרשת, כדי שלחיצה מהירה בחיבור איטי לא תאבד.
 * הפונקציה נכתבת לתוך ה-HTML כטקסט, ולכן היא לא משתמשת בשום דבר שמוגדר מחוצה לה, והמפתח מגיע כפרמטר.
 */
export function saveStepEarly(STORAGE_KEY: string, number: number, change: { step?: string; done?: string }): void {
  try {
    const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value);
    const text = localStorage.getItem(STORAGE_KEY);
    const saved = text === null ? { version: 1, code: {} } : JSON.parse(text);
    if (!isObject(saved) || saved.version !== 1 || !isObject(saved.code)) return;
    const chapters = saved.chapters === undefined ? {} : saved.chapters;
    if (!isObject(chapters)) return;
    const progress = chapters[number] || { done: [] };
    if (!isObject(progress) || !Array.isArray(progress.done)) return;
    if (change.step) progress.step = change.step;
    if (change.done && !progress.done.includes(change.done)) progress.done.push(change.done);
    chapters[number] = progress;
    saved.chapters = chapters;
    saved.current = number;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // השמירה חסומה או פגומה. הסקריפט הראשי יציג את ההודעה.
  }
}
