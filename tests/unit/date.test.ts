import { expect, it } from 'vitest';
import { hebrewDay, localDay } from '../../src/lib/date';

it('היום הוא לפי השעון המקומי, גם דקה אחרי חצות ודקה לפניה', () => {
  expect(localDay(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
});

it('תאריך בעברית', () => {
  expect(hebrewDay('2026-12-30')).toBe('30 בדצמבר 2026');
});
