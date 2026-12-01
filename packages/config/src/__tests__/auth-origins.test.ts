import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function configure(extra: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries({
    AUTH_SECRET: 'test-only-secret-not-for-real-use-0123456789',
    EMBEDDING_MODEL: 'nomic-embed-text',
    EMBEDDING_DIM: '',
    BASE_URL: 'https://api.example.com',
    WEB_URL: 'https://app.example.com',
    AUTH_TRUSTED_ORIGINS: '',
    VERCEL: '',
    VERCEL_ENV: '',
    VERCEL_URL: '',
    VERCEL_BRANCH_URL: '',
    ...extra,
  }))
    vi.stubEnv(key, value);
  return import('../index.js');
}

describe('trusted authentication origins', () => {
  it('normalizes and deduplicates all explicit origins', async () => {
    const { config } = await configure({
      AUTH_TRUSTED_ORIGINS: ' https://www.example.com/,https://app.example.com ',
    });
    expect(config.auth.trustedOrigins).toEqual([
      'https://api.example.com',
      'https://app.example.com',
      'https://www.example.com',
    ]);
  });
  it.each([
    'https://example.com/path',
    'https://user:pass@example.com',
    'https://*.example.com',
    'javascript:alert(1)',
  ])('rejects unsafe origin %s', async (origin) => {
    const { parseTrustedOrigins } = await configure();
    expect(() => parseTrustedOrigins([origin])).toThrow();
  });
  it('trusts only hosting-supplied preview hosts and uses its own preview base URL', async () => {
    const { config } = await configure({
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'daydrift-123.vercel.app',
      VERCEL_BRANCH_URL: 'daydrift-git-feature.vercel.app',
    });
    expect(config.auth.baseUrl).toBe('https://daydrift-123.vercel.app');
    expect(config.auth.trustedOrigins).toContain('https://daydrift-git-feature.vercel.app');
    expect(config.auth.trustedOrigins).not.toContain('https://attacker.vercel.app');
  });
});

describe('infrastructure URL validation', () => {
  it.each<Record<string, string>>([
    { DATABASE_URL: 'https://example.com/db' },
    { REDIS_URL: 'https://example.com/cache' },
  ])('rejects an unsupported infrastructure protocol %j', async (extra) => {
    await expect(configure(extra)).rejects.toThrow(/must use/);
  });
});
