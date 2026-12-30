import { addDays, hebrewDay } from './date';
import type { Review } from './storage';

/** כמה ימים מחכים בין חזרה לחזרה. */
export const intervals = [1, 3, 7, 14, 30];

/** החזרה הבאה, מהיום שבו ענו ולא מהיום שבו היו אמורים לענות. */
export function answer(previous: Review | undefined, knew: boolean, today: string): Review {
  // שאלה שטרם ענו עליה כבר חיכתה יום אחד מאז סיום הפרק.
  const waited = previous?.days ?? intervals[0]!;
  const days = knew ? (intervals.find((interval) => interval > waited) ?? intervals.at(-1)!) : intervals[0]!;
  return { days, due: addDays(today, days) };
}

/** מתי חוזרת כל שאלה, מהמוקדמת למאוחרת. רק שאלות מפרקים שהסתיימו. */
export function schedule<T extends { id: string; chapter: number }>(
  questions: T[],
  finished: (chapter: number) => string | undefined,
  reviews: Record<string, Review>,
): (T & { due: string })[] {
  return questions
    .flatMap((question) => {
      const day = finished(question.chapter);
      return day ? [{ ...question, due: reviews[question.id]?.due ?? addDays(day, intervals[0]!) }] : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** השורה שמעל השאלה. left הוא כמה נשארו להיום, ו-next הוא היום של החזרה הבאה. */
export function reviewStatus(today: { answered: number; knew: number; left: number; next?: string }): string {
  const { answered, knew, left, next } = today;
  if (left) return `שאלה ${answered + 1} מתוך ${answered + left}`;
  if (answered) {
    return `סיימתם להיום. ידעתם ${knew} מתוך ${answered}.${knew < answered ? ' מה שלא ידעתם יחזור מחר.' : ''}`;
  }
  if (next) return `אין שאלות להיום. החזרה הבאה ב־${hebrewDay(next)}.`;
  return 'שאלות מפרק שסיימתם יופיעו כאן, החל מהיום שאחרי הסיום.';
}
