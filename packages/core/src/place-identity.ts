interface Venue {
  name: string;
  city: string;
  category: string;
  lat: number;
  lng: number;
  osmId?: string | null;
  description?: string | null;
  tags?: unknown;
}
const normalized = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const tagsOf = (place: Venue) => (place.tags ?? {}) as Record<string, unknown>;
function metresBetween(a: Venue, b: Venue): number {
  const radians = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * radians) / 2) ** 2 +
    Math.cos(a.lat * radians) *
      Math.cos(b.lat * radians) *
      Math.sin(((b.lng - a.lng) * radians) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** A venue identity, not a chain/brand identity: two branches remain separate. */
export function sameVenue(a: Venue, b: Venue): boolean {
  if (normalized(a.city) !== normalized(b.city)) return false;
  if (a.osmId && a.osmId === b.osmId) return true;
  const distance = metresBetween(a, b);
  const wikiA = tagsOf(a).wikidata,
    wikiB = tagsOf(b).wikidata;
  if (wikiA && wikiA === wikiB && distance <= 100) return true;
  return (
    a.category === b.category &&
    normalized(a.name) !== '' &&
    normalized(a.name) === normalized(b.name) &&
    distance <= 60
  );
}
const richness = (p: Venue) => Object.keys(tagsOf(p)).length + (p.description?.length ?? 0) / 100;
/** Preserve ranking position but retain the richest representation of each physical venue. */
export function deduplicateVenues<T extends Venue>(places: T[]): T[] {
  const unique: T[] = [];
  for (const place of places) {
    const index = unique.findIndex((known) => sameVenue(known, place));
    if (index < 0) unique.push(place);
    else if (richness(place) > richness(unique[index]!)) unique[index] = place;
  }
  return unique;
}
