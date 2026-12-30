import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

export default defineConfig({
  site: 'https://eyal123-coder.github.io',
  base: '/ai-engineering',
  integrations: [mdx()],
  // ברירת המחדל ('jsx') מוחקת רווחים בין שורות, ומצמידה מילים ל-<bdi>.
  compressHTML: true,
  // הקוד בצבע אחד על --panel, לפי העיצוב. ברירת המחדל היא צביעה על רקע כהה.
  markdown: { syntaxHighlight: false },
});
