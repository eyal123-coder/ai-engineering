/** היום לפי השעון של הלומד, למשל 2026-12-30. לא toISOString, כי הוא לפי UTC ואחרי חצות בישראל עדיין מחזיר את אתמול. */
export function localDay(date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** למשל 30 בדצמבר 2026. */
export function hebrewDay(day: string): string {
  return new Date(`${day}T00:00`).toLocaleDateString('he', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** היום שאחרי מספר ימים. לפי UTC, כדי שמעבר לשעון קיץ לא יזיז את התאריך. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** האם זה תאריך אמיתי בצורה 2026-12-30. */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const date = new Date(`${text}T00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
