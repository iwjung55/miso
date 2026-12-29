import { defineConfig } from '@playwright/test';

const port = 4297;
const baseURL = 'http://localhost:' + port + (process.env.BASE_PATH ?? '/');
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  webServer: {
    env: { CIRCLE_DB: ':memory:' },
    command: 'npm run preview -- --port ' + port + ' --strictPort',
    url: baseURL,
  },
  use: { baseURL, timezoneId: 'America/Los_Angeles', locale: 'en-US', channel: process.env.CHROME_CHANNEL },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
    {
      name: 'small',
      use: { viewport: { width: 340, height: 740 }, colorScheme: 'dark', hasTouch: true, isMobile: true },
    },
  ],
});
