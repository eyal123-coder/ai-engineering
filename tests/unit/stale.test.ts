import { expect, it } from 'vitest';
import { isStale, readChapters } from '../../scripts/stale.mjs';

it('פרק צריך בדיקה רק אחרי יותר מ-6 חודשים', () => {
  expect(isStale('2026-06-30', '2026-12-30')).toBe(false);
  expect(isStale('2026-06-30', '2026-12-31')).toBe(true);
  expect(isStale('2026-12-30', '2026-12-30')).toBe(false);
  expect(isStale('2026-08-31', '2027-02-28')).toBe(false);
  expect(isStale('2026-08-31', '2027-03-01')).toBe(true);
});

it('לכל פרק יש תאריך שאפשר לקרוא', () => {
  const chapters = readChapters('src/content/chapters');
  expect(chapters.length).toBeGreaterThan(0);
  for (const { updated } of chapters) expect(updated).toMatch(/^\d{4}-\d\d-\d\d$/);
});
