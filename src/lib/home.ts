import type { ChapterProgress, Passed } from './storage';

/** פרק מוכן, עם מה שדף הבית צריך כדי להמשיך בו. */
export interface ReadyChapter {
  number: number;
  title: string;
  href: string;
  steps: { id: string; name: string }[];
}

export interface Resume {
  heading: string;
  text: string;
  bar: ('done' | 'now' | '')[];
  link: { label: string; href: string };
}

/** ראש הדף למי שכבר התחיל פרק. */
export function resume({ number, title, href, steps }: ReadyChapter, progress: ChapterProgress): Resume {
  if (progress.finished) {
    return {
      heading: `סיימתם את פרק ${number}`,
      text: `${title}. אפשר לתרגל קוד או לחזור על הפרק.`,
      bar: steps.map(() => 'done'),
      link: { label: 'לחזור על הפרק', href },
    };
  }
  // צעד שכבר לא קיים בפרק מחזיר להתחלה.
  const now = Math.max(0, steps.findIndex(({ id }) => id === progress.step));
  const step = steps[now]!;
  return {
    heading: `ממשיכים בפרק ${number}`,
    text: `${title}. עצרתם בצעד ${now + 1} מתוך ${steps.length}: ${step.name}.`,
    bar: steps.map(({ id }, i) => (i === now ? 'now' : progress.done.includes(id) ? 'done' : '')),
    link: { label: 'להמשיך ללמוד', href: `${href}#${step.id}` },
  };
}

export type TaskState = 'new' | 'practice' | 'done';

/** משימה גמורה רק אחרי ראיון. */
export function taskState(id: string, { practice, interview }: Passed): TaskState {
  if (interview.includes(id)) return 'done';
  return practice.includes(id) ? 'practice' : 'new';
}

/** המשימה ש"לתרגל קוד" מוביל אליה: קודם מה שלא עבר בכלל, אחר כך מה שחסר בו ראיון. */
export function nextTask(ids: string[], passed: Passed): string | undefined {
  const first = (state: TaskState) => ids.find((id) => taskState(id, passed) === state);
  return first('new') ?? first('practice') ?? ids[0];
}
