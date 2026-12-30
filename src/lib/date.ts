/** היום לפי השעון של הלומד, למשל 2026-12-30. לא toISOString, כי הוא לפי UTC ואחרי חצות בישראל עדיין מחזיר את אתמול. */
export function localDay(date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** למשל 30 בדצמבר 2026. */
export function hebrewDay(day: string): string {
  return new Date(`${day}T00:00`).toLocaleDateString('he', { day: 'numeric', month: 'long', year: 'numeric' });
}
