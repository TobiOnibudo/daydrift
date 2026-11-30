import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchRoute, routingEndpoint } from '../osrm.js';

const coords = [
  { lat: 43.6532, lng: -79.3832 },
  { lat: 43.6426, lng: -79.3871 },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('fetchRoute', () => {
  it('requests lng,lat pairs on the mode-specific profile and parses the result', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 'Ok',
        routes: [
          {
            distance: 1701.6,
            geometry: {
              type: 'LineString',
              coordinates: [
                [-79.38, 43.65],
                [-79.39, 43.66],
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const route = await fetchRoute(coords, 'cycling');

    const url = fetchMock.mock.calls[0]?.[0] as string;
    expect(url).toContain('/routed-bike/route/v1/driving/-79.3832,43.6532;-79.3871,43.6426');
    expect(route.totalDistanceKm).toBeCloseTo(1.7016, 4);
    expect(route.geojson?.type).toBe('LineString');
  });

  it('returns an empty route without calling the network for <2 points', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchRoute(coords.slice(0, 1))).toEqual({ geojson: null, totalDistanceKm: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws on HTTP errors and on non-Ok OSRM codes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: 'boom' }),
    );
    await expect(fetchRoute(coords)).rejects.toThrow('OSRM request failed');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ code: 'NoRoute' }) }),
    );
    await expect(fetchRoute(coords)).rejects.toThrow('no route');
  });
  it('rejects malformed geometry and impossible coordinates', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 'Ok',
        routes: [{ distance: -1, geometry: { type: 'LineString', coordinates: [] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchRoute(coords)).rejects.toThrow('invalid route geometry');
    await expect(fetchRoute([{ lat: NaN, lng: 1 }, coords[0]!])).rejects.toThrow(
      'Invalid routing coordinates',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('uses each dedicated endpoint without injecting a public-service prefix', async () => {
    vi.stubEnv('OSRM_WALKING_URL', 'https://routes.example/foot/route/v1/foot/');
    vi.stubEnv('OSRM_CYCLING_URL', 'http://127.0.0.1:5002/route/v1/bike');
    vi.stubEnv('OSRM_DRIVING_URL', 'https://routes.example/car/route/v1/driving');
    const routing = await import('../osrm.js');
    expect(routing.routingEndpoint('walking')).toBe('https://routes.example/foot/route/v1/foot');
    expect(routing.routingEndpoint('cycling')).toBe('http://127.0.0.1:5002/route/v1/bike');
    expect(routing.routingEndpoint('driving')).toBe('https://routes.example/car/route/v1/driving');
  });
  it('requires a configured production endpoint instead of a public router', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@127.0.0.1:5432/test');
    vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:6379');
    vi.stubEnv('LLM_PROVIDER', 'openai');
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    vi.stubEnv('OSRM_WALKING_URL', '');
    const routing = await import('../osrm.js');
    expect(() => routing.routingEndpoint('walking')).toThrow('OSRM_WALKING_URL');
  });
  it('keeps mode-aware public endpoints in development', () => {
    expect(routingEndpoint('walking')).toContain('/routed-foot/route/v1/driving');
  });
});
