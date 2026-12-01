import { config } from '@daydrift/config';
import type { TravelMode } from '@daydrift/types';
import { z } from 'zod';

// OSRM routing: mode-aware route geometry + distance for the itinerary legs (docs/03 §7).

export interface Coord {
  lat: number;
  lng: number;
}

export interface RouteResult {
  geojson: GeoJSON.LineString | null;
  totalDistanceKm: number;
}

// routing.openstreetmap.de serves one OSRM instance per profile under these prefixes.
const MODE_PATH: Record<TravelMode, string> = {
  walking: 'routed-foot',
  cycling: 'routed-bike',
  driving: 'routed-car',
};

const responseSchema = z.object({
  code: z.literal('Ok'),
  routes: z
    .array(
      z.object({
        distance: z.number().finite().nonnegative(),
        geometry: z.object({
          type: z.literal('LineString'),
          coordinates: z
            .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
            .min(2),
        }),
      }),
    )
    .min(1),
});

/** Each URL includes /route/v1/<profile>; a self-managed instance needs no public-service prefix. */
export function routingEndpoint(mode: TravelMode): string {
  const dedicated = config.external.routingUrls[mode];
  if (dedicated) return dedicated.replace(/\/+$/, '');
  if (config.nodeEnv === 'production') {
    throw new Error(`Configure OSRM_${mode.toUpperCase()}_URL for reliable ${mode} routing.`);
  }
  return `${config.external.osrmBaseUrl.replace(/\/+$/, '')}/${MODE_PATH[mode]}/route/v1/driving`;
}

/** Fetch a route over the ordered coordinates. Returns an empty route for fewer than 2 points. */
export async function fetchRoute(
  coords: Coord[],
  mode: TravelMode = 'walking',
): Promise<RouteResult> {
  if (coords.length < 2) return { geojson: null, totalDistanceKm: 0 };
  if (
    coords.some(
      ({ lat, lng }) =>
        !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180,
    )
  ) {
    throw new Error('Invalid routing coordinates');
  }

  const path = coords.map((c) => `${c.lng},${c.lat}`).join(';');
  const url = `${routingEndpoint(mode)}/${path}?overview=full&geometries=geojson`;

  const res = await fetch(url, { signal: AbortSignal.timeout(config.external.routingTimeoutMs) });
  if (!res.ok) throw new Error(`OSRM request failed: ${res.status} ${res.statusText}`);

  const parsed = responseSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('OSRM returned no route or invalid route geometry');
  const route = parsed.data.routes[0]!;

  return { geojson: route.geometry, totalDistanceKm: route.distance / 1000 };
}
