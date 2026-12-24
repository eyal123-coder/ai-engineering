import { defineConfig, devices } from '@playwright/test';

const origin = 'http://localhost:4329';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: `${origin}/ai-engineering/` },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4329',
    url: `${origin}/ai-engineering/`,
    reuseExistingServer: false,
    // אחרת Astro מעביר את preview לרקע כשסוכן AI מריץ אותו, ו-Playwright נעצר.
    env: { ASTRO_PREVIEW_BACKGROUND: '0' },
  },
});
