import { expect, it } from 'vitest';
import { addDays, hebrewDay, isDay, localDay } from '../../src/lib/date';

it('היום הוא לפי השעון המקומי, גם דקה אחרי חצות ודקה לפניה', () => {
  expect(localDay(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
});

it('תאריך בעברית', () => {
  expect(hebrewDay('2026-12-30')).toBe('30 בדצמבר 2026');
});

it('הוספת ימים: סוף חודש, סוף שנה, שנה מעוברת ומעבר לשעון קיץ', () => {
  expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(addDays('2027-03-25', 3)).toBe('2027-03-28');
  expect(addDays('2027-10-30', 3)).toBe('2027-11-02');
});

it('תאריך אמיתי בלבד', () => {
  expect(['2026-12-30', '2028-02-29'].every(isDay)).toBe(true);
  expect(['2026-02-30', '2026-13-01', '2027-02-29', '2026-1-1', '', 'x', '2026-12-30T00:00'].some(isDay)).toBe(false);
});
