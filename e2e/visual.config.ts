import { defineConfig, devices } from '@playwright/test';

// Deterministic presentation checks: no database, worker, or AI service required.
export default defineConfig({
  testDir: './visual',
  workers: 1,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'visual-report' }]],
  use: { baseURL: 'http://127.0.0.1:4174', trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm --filter @daydrift/web exec vite preview --host 127.0.0.1 --port 4174',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env.CI,
  },
});
