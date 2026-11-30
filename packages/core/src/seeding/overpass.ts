export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface OverpassPlace {
  id: number;
  lat: number;
  lon: number;
  tags: Record<string, string>;
  type: 'node' | 'way' | 'relation';
}

interface OverpassResponse {
  remark?: string;
  elements: Array<{
    type: 'node' | 'way' | 'relation';
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
  }>;
}

export type SeedProgress = (message: string) => void;

/** Named points of interest only; the category mapping decides what is kept. */
export function buildOverpassQuery(bbox: BoundingBox): string {
  const box = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  return `[out:json][timeout:90];
(
  nwr["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|artwork)$"]["name"](${box});
  nwr["amenity"~"^(restaurant|cafe|pub|bar|theatre|cinema|arts_centre|marketplace|library|music_venue)$"]["name"](${box});
  nwr["leisure"~"^(park|garden|nature_reserve)$"]["name"](${box});
  nwr["shop"~"^(books|bakery)$"]["name"](${box});
  nwr["historic"]["name"](${box});
);
out center tags;`;
}

export function parseOverpassResponse(data: OverpassResponse): OverpassPlace[] {
  if (data.remark) throw new Error(`Overpass returned incomplete data: ${data.remark}`);
  return data.elements.flatMap((el) => {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined || !el.tags) return [];
    return [{ id: el.id, lat, lon, tags: el.tags, type: el.type }];
  });
}

export async function fetchPlacesFromOverpass(
  bbox: BoundingBox,
  progress: SeedProgress = () => undefined,
): Promise<OverpassPlace[]> {
  const body = `data=${encodeURIComponent(buildOverpassQuery(bbox))}`;
  let lastError: unknown;

  const endpoints = [
    ...new Set([config.external.overpassBaseUrl, 'https://overpass.kumi.systems/api/interpreter']),
  ];
  for (const [index, endpoint] of endpoints.entries()) {
    const started = Date.now();
    const label = new URL(endpoint).hostname;
    progress(
      `Fetching places from ${label} (attempt ${index + 1}/${endpoints.length}; up to 120s).`,
    );
    const heartbeat = setInterval(
      () =>
        progress(
          `Still waiting for ${label}: ${Math.round((Date.now() - started) / 1000)}s elapsed (120s limit).`,
        ),
      10_000,
    );
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'daydrift-seeder/0.1 (+https://github.com/TobiOnibudo)',
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) throw new Error(`Overpass ${endpoint}: ${res.status} ${res.statusText}`);
      const places = parseOverpassResponse((await res.json()) as OverpassResponse);
      progress(
        `Received ${places.length} mapped records from ${label} in ${Math.round((Date.now() - started) / 1000)}s.`,
      );
      return places;
    } catch (err) {
      lastError = err;
      progress(
        `${label} failed after ${Math.round((Date.now() - started) / 1000)}s.${index + 1 < endpoints.length ? ' Trying the next endpoint.' : ' No endpoints remain.'}`,
      );
    } finally {
      clearInterval(heartbeat);
    }
  }

  throw new Error(`All Overpass endpoints failed: ${String(lastError)}`);
}
import { config } from '@daydrift/config';
