import type { PlaceCategory } from '@daydrift/types';

import { deduplicateVenues } from '../place-identity.js';

import type { OverpassPlace } from './overpass.js';

export interface PlaceInsert {
  osmId: string;
  name: string;
  city: string;
  category: PlaceCategory;
  description: string | null;
  lat: number;
  lng: number;
  tags: Record<string, string>;
}

function inferCategory(tags: Record<string, string>): PlaceCategory | null {
  switch (tags.amenity) {
    case 'cafe':
      return 'cafe';
    case 'restaurant':
    case 'pub':
    case 'bar':
      return 'restaurant';
    case 'theatre':
    case 'cinema':
    case 'music_venue':
    case 'arts_centre':
      return 'theatre';
    case 'library':
      return 'library';
    case 'marketplace':
      return 'market';
  }
  switch (tags.tourism) {
    case 'museum':
      return 'museum';
    case 'gallery':
      return 'gallery';
    case 'viewpoint':
      return 'viewpoint';
    case 'artwork':
    case 'attraction':
    case 'zoo':
    case 'aquarium':
      return 'landmark';
  }
  if (tags.shop === 'books') return 'bookstore';
  if (tags.shop === 'bakery') return 'bakery';
  if (['park', 'garden', 'nature_reserve'].includes(tags.leisure ?? '')) return 'park';
  if (tags.historic) return 'landmark';
  return null;
}

const humanize = (s: string) => s.replace(/_/g, ' ');

/** Enrich sparse descriptions with recorded OSM facts; never invent amenities or reviews. */
export function describePlace(tags: Record<string, string>): string {
  const explicit = (tags['description:en'] ?? tags.description)?.trim();
  const kind = tags.amenity ?? tags.tourism ?? tags.leisure ?? tags.historic ?? tags.shop ?? '';
  const cuisine = tags.cuisine ? humanize(tags.cuisine).replace(/;/g, ', ') + ' ' : '';
  const base = explicit || (cuisine + (kind === 'yes' ? 'historic site' : humanize(kind))).trim();
  if (explicit && explicit.length >= 160) return explicit;
  const facts: string[] = [];
  const district = tags['addr:suburb'] ?? tags['addr:neighbourhood'] ?? tags['addr:district'];
  const street = tags['addr:street'];
  if (street || district)
    facts.push(
      'Located ' +
        [street && 'on ' + street, district && 'in ' + district].filter(Boolean).join(' '),
    );
  if (tags.museum) facts.push(humanize(tags.museum) + ' museum collection');
  if (tags.books) facts.push('Books: ' + humanize(tags.books).replace(/;/g, ', '));
  if (tags.second_hand === 'yes') facts.push('Sells second-hand items');
  if (tags.outdoor_seating === 'yes') facts.push('Outdoor seating');
  if (tags.wheelchair === 'yes') facts.push('Wheelchair accessible');
  if (tags.wheelchair === 'no') facts.push('No wheelchair access recorded');
  if (tags.fee === 'no') facts.push('Free admission');
  if (tags.opening_hours && tags.opening_hours.length < 100)
    facts.push('Opening hours: ' + tags.opening_hours);
  return [base, ...facts].filter(Boolean).join('. ').replace(/\s+/g, ' ').trim();
}

export function mapOverpassToPlace(osm: OverpassPlace, cityName: string): PlaceInsert | null {
  const name = osm.tags['name:en'] ?? osm.tags.name;
  if (!name) return null;

  const category = inferCategory(osm.tags);
  if (!category) return null;

  return {
    osmId: `${osm.type}/${osm.id}`,
    name,
    city: cityName.trim().toLowerCase(),
    category,
    description: describePlace(osm.tags) || null,
    lat: osm.lat,
    lng: osm.lon,
    tags: osm.tags,
  };
}

const RICH_TAGS = [
  'wikipedia',
  'wikidata',
  'website',
  'contact:website',
  'description',
  'opening_hours',
];

const richness = (p: PlaceInsert) => RICH_TAGS.filter((k) => p.tags[k]).length;

export const DEFAULT_CATEGORY_CAPS: Partial<Record<PlaceCategory, number>> = {
  restaurant: 40,
  cafe: 30,
};

/** Dedupe by osmId, then keep the best-documented places per capped category. */
export function capByCategory(
  places: PlaceInsert[],
  caps: Partial<Record<PlaceCategory, number>> = DEFAULT_CATEGORY_CAPS,
): PlaceInsert[] {
  const unique = deduplicateVenues(places);
  const ranked = unique.sort((a, b) => richness(b) - richness(a));

  const counts = new Map<PlaceCategory, number>();
  return ranked.filter((p) => {
    const cap = caps[p.category];
    const n = counts.get(p.category) ?? 0;
    if (cap !== undefined && n >= cap) return false;
    counts.set(p.category, n + 1);
    return true;
  });
}

/** The text that gets embedded: name plus the signals a traveler would search by. */
export function placeEmbeddingText(p: {
  name: string;
  category: string;
  description: string | null;
  tags: unknown;
}): string {
  const tags = (p.tags ?? {}) as Record<string, string>;
  const parts = [
    p.name,
    p.category,
    p.description,
    tags.cuisine,
    tags.historic,
    tags.tourism,
    tags.shop,
    tags.books,
    tags.museum,
    tags['addr:suburb'],
    tags['addr:neighbourhood'],
    tags['addr:street'],
  ];
  return [...new Set(parts.filter((s): s is string => Boolean(s && s !== 'yes')))]
    .map(humanize)
    .join('. ');
}
