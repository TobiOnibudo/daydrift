import type { Place } from '@daydrift/types';
const GROUPS: Array<{ terms: string[]; categories: string[] }> = [
  { terms: ['art', 'arts', 'galleries', 'gallery'], categories: ['gallery'] },
  { terms: ['coffee', 'cafes', 'cafe', 'coffee shops'], categories: ['cafe'] },
  {
    terms: ['books', 'bookstores', 'bookstore', 'bookshops', 'reading'],
    categories: ['bookstore', 'library'],
  },
  {
    terms: ['food', 'dining', 'restaurants', 'restaurant'],
    categories: ['restaurant', 'cafe', 'bakery', 'market'],
  },
  { terms: ['parks', 'park', 'nature', 'outdoors', 'gardens', 'hiking'], categories: ['park'] },
  { terms: ['history', 'historic', 'heritage', 'landmarks'], categories: ['landmark', 'museum'] },
  { terms: ['museums', 'museum'], categories: ['museum'] },
  { terms: ['views', 'viewpoints', 'scenery'], categories: ['viewpoint'] },
  { terms: ['theatre', 'theater', 'music', 'performances'], categories: ['theatre'] },
  { terms: ['markets', 'market', 'shopping'], categories: ['market'] },
  { terms: ['bakeries', 'bakery', 'pastries'], categories: ['bakery'] },
];
const tokens = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
export function matchesInterest(place: Place, interest: string): boolean {
  const words = tokens(interest);
  if (!words.length) return false;
  const group = GROUPS.find((g) => g.terms.includes(words.join(' ')));
  if (group?.categories.includes(place.category)) return true;
  const haystack = new Set(
    tokens(
      [
        place.name,
        place.category,
        place.description ?? '',
        ...Object.values(place.tags ?? {}).map(String),
      ].join(' '),
    ),
  );
  return words.every((word) => haystack.has(word));
}
export function expandInterestTerms(interests: string[]): string[] {
  return [
    ...new Set(
      interests.flatMap((interest) => {
        const group = GROUPS.find((g) => g.terms.includes(tokens(interest).join(' ')));
        return [interest, ...(group?.categories ?? [])];
      }),
    ),
  ];
}
/** Greedy set cover reserves available interests before filling with preferred places. */
export function selectInterestCoverage(
  preferred: Place[],
  candidates: Place[],
  interests: string[],
  limit: number,
): Place[] {
  if (
    !interests.length ||
    interests.every((interest) => preferred.some((p) => matchesInterest(p, interest)))
  )
    return preferred.slice(0, limit);
  const pool = [...new Map([...preferred, ...candidates].map((p) => [p.id, p])).values()];
  const uncovered = new Set(interests),
    reserved: Place[] = [];
  while (reserved.length < limit && uncovered.size) {
    let best: Place | undefined;
    let bestCount = 0;
    for (const place of pool) {
      if (reserved.some((p) => p.id === place.id)) continue;
      const count = [...uncovered].filter((interest) => matchesInterest(place, interest)).length;
      if (count > bestCount) {
        best = place;
        bestCount = count;
      }
    }
    if (!best) break;
    reserved.push(best);
    for (const interest of uncovered)
      if (matchesInterest(best, interest)) uncovered.delete(interest);
  }
  const required = new Set(reserved.map((p) => p.id));
  const selected = [...reserved, ...preferred.filter((p) => !required.has(p.id))].slice(0, limit);
  // Preserve model/ranking order wherever possible; added matches follow it.
  const ids = new Set(selected.map((p) => p.id));
  return pool.filter((p) => ids.has(p.id));
}
