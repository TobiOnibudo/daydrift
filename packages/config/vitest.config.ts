import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**'],
    env: {
      BASE_URL: 'http://localhost:3000',
      WEB_URL: 'http://localhost:5173',
      AUTH_TRUSTED_ORIGINS: '',
      VERCEL: '',
      VERCEL_ENV: '',
      VERCEL_URL: '',
      VERCEL_BRANCH_URL: '',
    },
  },
});
