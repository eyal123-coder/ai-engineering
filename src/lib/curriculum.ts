import data from '../data/curriculum.json' with { type: 'json' };

/** recommended הוא המסלול שמוצג למי שעוד לא בחר תפקיד. */
export const { parts, core, tracks, recommended, projects } = data;

export const chapters = parts.flatMap((part) => part.chapters);

export interface Choice {
  id: string;
  title: string;
  /** פרקי ההתמחות, בנוסף לליבה. */
  extra: number[];
  summary: string;
}

/** האפשרויות שמסמנות פרקים. "כל הפרקים" לא מסמנת, ולכן היא לא כאן. */
export const choices: Choice[] = [
  { id: 'core', title: 'הליבה בלבד', extra: [], summary: `${core.length} פרקים שכל תפקיד צריך.` },
  ...tracks.map(({ id, title, chapters: extra }) => ({
    id,
    title,
    extra,
    summary: `${core.length + extra.length} פרקים: ${core.length} בליבה ועוד ${extra.length} בהתמחות.`,
  })),
];

/** מזהי האפשרויות שמסמנות את הפרק. */
export function choicesOf(chapter: number): string[] {
  return choices
    .filter(({ extra }) => core.includes(chapter) || extra.includes(chapter))
    .map(({ id }) => id);
}

/** סימן כיוון נסתר בין שני מונחים באנגלית, כדי שהרשימה תיקרא מימין לשמאל. */
export function rtlOrder(title: string): string {
  return title.replace(/([a-z][,:] )(?=[a-z])/gi, '$1\u200f');
}
