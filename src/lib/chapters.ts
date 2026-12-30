import { getCollection } from 'astro:content';
import { url } from './url';

/** הקישור לפרק, או undefined אם הפרק טרם נכתב או עדיין draft. */
export async function chapterUrl(number: number): Promise<string | undefined> {
  const [entry] = await getCollection('chapters', ({ data }) => data.number === number && data.status === 'ready');
  return entry && url(`/chapters/${entry.id}/`);
}
