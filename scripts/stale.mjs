// מציג אילו פרקים לא נבדקו יותר מ-6 חודשים. לא חלק מהבנייה, ותמיד מסתיים בהצלחה.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const months = 6;

/**
 * האם עברו יותר מ-6 חודשים. שני התאריכים בצורה 2026-12-30.
 * @param {string} updated
 * @param {string} today
 */
export function isStale(updated, today) {
  const [year, month, day] = updated.split('-').map(Number);
  // חודש קצר: 6 חודשים אחרי 31 באוגוסט הם היום האחרון של פברואר.
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const limit = new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
  return today > limit.toISOString().slice(0, 10);
}

/** @param {string} folder */
export function readChapters(folder) {
  return readdirSync(folder)
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => {
      const updated = readFileSync(join(folder, file), 'utf8').match(/^updated: *["']?(\d{4}-\d\d-\d\d)/m)?.[1];
      if (!updated) throw new Error(`לא נמצא updated בקובץ ${file}`);
      return { file, updated };
    })
    .sort((a, b) => a.updated.localeCompare(b.updated));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const chapters = readChapters('src/content/chapters');
  const today = new Date().toISOString().slice(0, 10);
  const stale = chapters.filter(({ updated }) => isStale(updated, today));
  for (const { file, updated } of stale) console.log(`${updated}  ${file}`);
  console.log(`פרקים שלא נבדקו יותר מ-${months} חודשים: ${stale.length} מתוך ${chapters.length}.`);
}
