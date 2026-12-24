/** מוסיף את base לנתיב פנימי. '/' הוא דף הבית. */
export function withBase(path: string, base: string): string {
  const prefix = base.replace(/^\/+|\/+$/g, '');
  const rest = path.replace(/^\/+/, '');
  return prefix ? `/${prefix}/${rest}` : `/${rest}`;
}

/** הפונקציה שבה משתמשים לכל קישור פנימי באתר. */
export function url(path: string): string {
  return withBase(path, import.meta.env.BASE_URL);
}
