import { getCollection } from 'astro:content';
import * as tasks31 from '../data/tasks-31';
import { url } from './url';

const codes = Object.values(tasks31);

/** כל משימות הקוד: ההוראות מ-MDX, עם קוד ההתחלה, הבדיקות והקישורים. */
export async function getTasks() {
  const [entries, chapters] = await Promise.all([getCollection('tasks'), getCollection('chapters')]);
  return entries.map((entry) => {
    const { id, data } = entry;
    const code = codes.find((task) => task.id === id);
    const chapter = chapters.find(({ data: { number } }) => number === data.chapter);
    if (!code || !chapter) throw new Error(`למשימה ${id} חסר קוד התחלה או פרק`);
    // המזהה בתוך הפרק, למשל task-fuse.
    const anchor = `task-${id.replace(/^\d+-/, '')}`;
    return {
      id,
      entry,
      code,
      anchor,
      count: entries.filter((other) => other.data.chapter === data.chapter).length,
      draft: chapter.data.status === 'draft',
      chapterHref: url(`/chapters/${chapter.id}/#${anchor}`),
      practiceHref: url(`/practice/${id}/`),
    };
  });
}

export type PracticeTask = Awaited<ReturnType<typeof getTasks>>[number];
