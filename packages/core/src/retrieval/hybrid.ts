import type { Place } from '@daydrift/types';

/** Reciprocal-rank fusion keeps independently retrieved keyword and semantic matches competitive. */
export function fuseRankings(rankings: Place[][]): Place[] {
  const merged = new Map<string, { place: Place; score: number }>();
  for (const ranking of rankings) {
    const seen = new Set<string>();
    ranking.forEach((place, rank) => {
      if (seen.has(place.id)) return;
      seen.add(place.id);
      const previous = merged.get(place.id);
      merged.set(place.id, { place, score: (previous?.score ?? 0) + 1 / (60 + rank + 1) });
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).map(({ place }) => place);
}
