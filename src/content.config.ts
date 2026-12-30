import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { parts } from './lib/curriculum';

const chapters = defineCollection({
  loader: glob({ pattern: '*.mdx', base: './src/content/chapters' }),
  schema: z
    .strictObject({
      number: z.number().int(),
      title: z.string(),
      part: z.number().int(),
      level: z.enum(['refresher', 'junior', 'advanced']),
      prerequisites: z.array(z.number().int()),
      readMinutes: z.number().int().positive(),
      practiceMinutes: z.number().int().positive(),
      updated: z.coerce.date(),
      status: z.enum(['draft', 'ready']),
      // השמות הקצרים לרשימת הצד. ה-id זהה ל-id של <Step>.
      steps: z.array(z.strictObject({ id: z.string(), name: z.string() })).min(5).max(7),
    })
    .superRefine((chapter, ctx) => {
      const part = parts.find(({ chapters }) => chapters.some(({ number }) => number === chapter.number));
      const source = part?.chapters.find(({ number }) => number === chapter.number);
      const expected = { title: source?.title, part: part?.number, level: source?.level };
      for (const key of ['title', 'part', 'level'] as const) {
        if (chapter[key] !== expected[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `ב-curriculum.json כתוב ${expected[key]}, ובפרק כתוב ${chapter[key]}`,
          });
        }
      }
    }),
});

export const collections = { chapters };
