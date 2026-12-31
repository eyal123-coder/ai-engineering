import { isDay } from './date';
import type { Saved } from './storage';

/** הגודל המרבי של קובץ, בבתים. גדול מזה גם לא ייכנס לאחסון של הדפדפן. */
export const maxSize = 5_000_000;

export type Parsed = { ok: true; saved: Saved; exported: string } | { ok: false; message: string };

type Check = (value: unknown) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText: Check = (value) => typeof value === 'string';
/** מזהה של פרק, צעד, משימה או תפקיד. בלי רווחים, בלי תגיות ובלי שמות מיוחדים כמו __proto__. */
const isId: Check = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9:-]{0,99}$/i.test(value);
const isIds: Check = (value) => Array.isArray(value) && value.every(isId);
const isNumber: Check = (value) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 1000;
const isDate: Check = (value) => typeof value === 'string' && isDay(value);

const record =
  (key: Check, value: Check): Check =>
  (input) =>
    isObject(input) && Object.entries(input).every(([k, v]) => key(k) && value(v));

/** שדה שלא מופיע ברשימה פוסל את הקובץ, כדי שלא ייטען מידע שלא נבדק. */
const shape =
  (required: Record<string, Check>, optional: Record<string, Check> = {}): Check =>
  (input) =>
    isObject(input) &&
    Object.keys(required).every((key) => Object.hasOwn(input, key)) &&
    Object.entries(input).every(([key, value]) => {
      const fields = Object.hasOwn(required, key) ? required : optional;
      return Object.hasOwn(fields, key) && fields[key]!(value);
    });

const isSaved = shape(
  { version: (value) => value === 1, code: record(isId, isText) },
  {
    rubric: record(isId, isIds),
    passed: isIds,
    passedInterview: isIds,
    chapters: record((key) => /^\d{1,3}$/.test(String(key)), shape({ done: isIds }, { step: isId, finished: isDate })),
    current: isNumber,
    track: isId,
    theme: (value) => value === 'light' || value === 'dark',
    review: record(isId, shape({ days: (value) => isNumber(value) && value !== 0, due: isDate })),
  },
);

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** מה ששמור בדפדפן, או undefined אם הוא פגום. null הוא דפדפן שעוד לא נשמר בו כלום. */
export function parseSaved(text: string | null): Saved | undefined {
  const saved = text === null ? { version: 1, code: {} } : parse(text);
  return isSaved(saved) ? (saved as Saved) : undefined;
}

/** תוכן קובץ הגיבוי. נתונים פגומים נשמרים כמו שהם, כדי שלא יאבדו. */
export function backupText(text: string | null, today: string): string {
  const saved = parseSaved(text);
  return saved ? JSON.stringify({ app: 'ai-engineering', exported: today, saved }, null, 2) : text!;
}

/** בודק קובץ שנבחר. התוכן לא מהימן, ולכן כל שדה נבדק וההודעות לא מצטטות אותו. */
export function parseBackup(text: string): Parsed {
  const file = parse(text);
  if (!isObject(file) || file.app !== 'ai-engineering' || !isObject(file.saved)) {
    return { ok: false, message: 'זה לא קובץ גיבוי של האתר.' };
  }
  if (typeof file.saved.version === 'number' && file.saved.version !== 1) {
    return { ok: false, message: 'הקובץ נשמר בגרסה אחרת של האתר. רעננו את הדף ונסו שוב.' };
  }
  if (!shape({ app: isText, exported: isDate, saved: isSaved })(file)) {
    return { ok: false, message: 'חלק מהנתונים בקובץ לא תקינים.' };
  }
  return { ok: true, saved: file.saved as unknown as Saved, exported: file.exported as string };
}

/** השורות של טבלת ההשוואה. trackName מחזירה שם מהאתר, ולא טקסט מהקובץ. */
export function summary(saved: Saved, trackName: (id?: string) => string): string[] {
  const chapters = Object.values(saved.chapters ?? {});
  const interview = new Set(saved.passedInterview);
  const passed = new Set([...(saved.passed ?? []), ...interview]);
  const code = new Set(Object.keys(saved.code).map((id) => id.replace(/:interview$/, '')));
  return [
    `${chapters.length}`,
    `${chapters.filter(({ finished }) => finished).length}`,
    interview.size ? `${passed.size}, מהן ${interview.size} בראיון` : `${passed.size}`,
    `${code.size}`,
    `${Object.keys(saved.review ?? {}).length}`,
    trackName(saved.track),
  ];
}

export const summaryRows = [
  'פרקים שהתחלתם',
  'פרקים שסיימתם',
  'משימות קוד שעברו',
  'משימות עם קוד שמור',
  'שאלות שעניתם עליהן בחזרה',
  'תפקיד',
];
