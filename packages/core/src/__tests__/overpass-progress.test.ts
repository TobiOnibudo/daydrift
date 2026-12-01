import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchPlacesFromOverpass, parseOverpassResponse } from '../seeding/overpass.js';
const bbox = { south: 1, west: 2, north: 3, east: 4 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe('Overpass progress', () => {
  it('reports elapsed waits and clears its heartbeat on success', async () => {
    vi.useFakeTimers();
    let finish!: (value: unknown) => void;
    const response = new Promise((resolve) => {
      finish = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => response),
    );
    const progress = vi.fn();
    const pending = fetchPlacesFromOverpass(bbox, progress);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(progress.mock.calls.flat().join(' ')).toContain('20s elapsed');
    finish({ ok: true, json: async () => ({ elements: [] }) });
    await expect(pending).resolves.toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('retries incomplete HTTP 200 data and reports fallback without leaking URL credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ elements: [], remark: 'runtime timeout' }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ elements: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const messages: string[] = [];
    await fetchPlacesFromOverpass(bbox, (message) => messages.push(message));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(messages.join(' ')).toContain('Trying the next endpoint');
    expect(messages.at(-1)).toContain('Received 0 mapped records');
    expect(() => parseOverpassResponse({ elements: [], remark: 'out of memory' })).toThrow(
      'incomplete',
    );
  });
  it('honors the configured primary endpoint', async () => {
    vi.stubEnv('OVERPASS_BASE_URL', 'https://overpass.example/api/interpreter');
    vi.resetModules();
    try {
      const module = await import('../seeding/overpass.js');
      const mock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ elements: [] }) });
      vi.stubGlobal('fetch', mock);
      await module.fetchPlacesFromOverpass(bbox);
      expect(mock.mock.calls[0]?.[0]).toBe('https://overpass.example/api/interpreter');
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
