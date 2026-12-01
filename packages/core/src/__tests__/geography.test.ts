import { afterEach, describe, expect, it, vi } from 'vitest';

import { inSearchArea, resolveSearchArea } from '../retrieval/geography.js';
const input = {
  city: 'toronto',
  interests: ['coffee'],
  duration: 'half-day' as const,
  travelMode: 'walking' as const,
  locationPreference: 'CN Tower',
};
afterEach(() => vi.unstubAllGlobals());
describe('geographic constraints', () => {
  it('skips geocoding when no preference is supplied', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await resolveSearchArea({ ...input, locationPreference: '' })).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('bounds a landmark by travel mode and rejects distant places', async () => {
    const fetch = vi.fn(async (_url: unknown) => ({
      ok: true,
      json: async () => [{ lat: '43.6426', lon: '-79.3871', type: 'tower' }],
    }));
    vi.stubGlobal('fetch', fetch);
    const area = (await resolveSearchArea(input))!;
    expect(area.radiusKm).toBe(1.5);
    expect(inSearchArea({ lat: 43.643, lng: -79.388 }, area)).toBe(true);
    expect(inSearchArea({ lat: 43.69, lng: -79.4 }, area)).toBe(false);
    expect(String(fetch.mock.calls[0]?.[0])).toContain('bounded=1');
  });
  it('uses neighbourhood boundaries', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            lat: '43.65',
            lon: '-79.39',
            type: 'neighbourhood',
            boundingbox: ['43.64', '43.66', '-79.4', '-79.38'],
          },
        ],
      })),
    );
    const area = (await resolveSearchArea(input))!;
    expect(area.south).toBe(43.64);
    expect(inSearchArea({ lat: 43.67, lng: -79.39 }, area)).toBe(false);
  });
  it('rejects unresolved preferences instead of recommending across the city', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => [] })),
    );
    await expect(resolveSearchArea(input)).rejects.toThrow('could not be found');
  });
  it('uses distance as well as a box for landmark corners', () => {
    expect(
      inSearchArea(
        { lat: 0.01, lng: 0.01 },
        { south: -1, north: 1, west: -1, east: 1, center: { lat: 0, lng: 0 }, radiusKm: 1.5 },
      ),
    ).toBe(false);
  });
});
