import { config } from '@daydrift/config';
import type { CreateTripInput, Place } from '@daydrift/types';

import { pathDistanceKm } from '../itinerary.js';
import { findCity } from '../seeding/cities.js';
import type { BoundingBox } from '../seeding/overpass.js';

export interface SearchArea extends BoundingBox {
  center?: { lat: number; lng: number };
  radiusKm?: number;
}
export function inSearchArea(place: Pick<Place, 'lat' | 'lng'>, area: SearchArea): boolean {
  if (
    place.lat < area.south ||
    place.lat > area.north ||
    place.lng < area.west ||
    place.lng > area.east
  )
    return false;
  return (
    !area.center ||
    area.radiusKm === undefined ||
    pathDistanceKm([area.center, place]) <= area.radiusKm
  );
}

interface GeocodedPlace {
  lat: string;
  lon: string;
  boundingbox: string[];
  type?: string;
}
const DISTRICT_TYPES = new Set([
  'suburb',
  'neighbourhood',
  'quarter',
  'city_district',
  'borough',
  'residential',
]);

/** Resolve the requested area before retrieval; never silently broaden an unresolved preference. */
export async function resolveSearchArea(input: CreateTripInput): Promise<SearchArea | undefined> {
  const preference = input.locationPreference?.trim();
  if (!preference) return undefined;
  const city = findCity(input.city);
  if (!city) throw new Error('Geographic preferences require a supported city');
  const url = new URL('/search', config.external.nominatimBaseUrl);
  url.search = new URLSearchParams({
    q: preference + ', ' + city.name,
    format: 'jsonv2',
    limit: '5',
    bounded: '1',
    viewbox: [city.bbox.west, city.bbox.north, city.bbox.east, city.bbox.south].join(','),
  }).toString();
  const response = await fetch(url, {
    headers: { 'User-Agent': 'daydrift/0.1 (+https://github.com/TobiOnibudo/daydrift)' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('The location service is unavailable; please retry this area');
  const matches = (await response.json()) as GeocodedPlace[];
  const match = matches.find(
    (m) =>
      Number.isFinite(Number(m.lat)) &&
      Number.isFinite(Number(m.lon)) &&
      inSearchArea({ lat: Number(m.lat), lng: Number(m.lon) }, city.bbox),
  );
  if (!match)
    throw new Error('The requested neighbourhood or landmark could not be found in this city');
  if (DISTRICT_TYPES.has(match.type ?? '') && match.boundingbox?.length === 4) {
    const [south, north, west, east] = match.boundingbox.map(Number);
    if ([south, north, west, east].every(Number.isFinite) && south! <= north! && west! <= east!)
      return {
        south: Math.max(south!, city.bbox.south),
        north: Math.min(north!, city.bbox.north),
        west: Math.max(west!, city.bbox.west),
        east: Math.min(east!, city.bbox.east),
      };
  }
  const center = { lat: Number(match.lat), lng: Number(match.lon) };
  const radiusKm = { walking: 1.5, cycling: 4, driving: 8 }[input.travelMode];
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.cos((center.lat * Math.PI) / 180));
  return {
    center,
    radiusKm,
    south: Math.max(city.bbox.south, center.lat - latDelta),
    north: Math.min(city.bbox.north, center.lat + latDelta),
    west: Math.max(city.bbox.west, center.lng - lngDelta),
    east: Math.min(city.bbox.east, center.lng + lngDelta),
  };
}
