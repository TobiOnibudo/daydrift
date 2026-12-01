import { describe, expect, it } from 'vitest';

import { coverItineraryInterests, normalizeItineraryLegs } from '../itinerary.js';
import { matchesInterest } from '../retrieval/interests.js';

import { makePlace } from './fixtures.js';
const places = [
  makePlace({ id: 'a', category: 'cafe' }),
  makePlace({ id: 'b', category: 'cafe' }),
  makePlace({ id: 'c', category: 'bookstore' }),
  makePlace({ id: 'd', category: 'park' }),
];
const legs = normalizeItineraryLegs(
  [
    { placeId: 'a', order: 1 },
    { placeId: 'b', order: 2 },
  ],
  places,
  2,
  2,
);
describe('requested interest coverage', () => {
  it('recognizes categories/plurals without substring false positives', () => {
    expect(matchesInterest(places[2]!, 'books')).toBe(true);
    expect(matchesInterest(places[3]!, 'art')).toBe(false);
  });
  it('repairs an omitted interest within the stop limit', () => {
    const result = coverItineraryInterests(legs, places, ['coffee', 'books'], 2);
    expect(result.legs.map((l) => l.category)).toEqual(['cafe', 'bookstore']);
    expect(result.note).toBe('');
  });
  it('discloses unsupported interests instead of inventing stops', () => {
    const result = coverItineraryInterests(legs, places, ['astronomy'], 2);
    expect(result.legs).toHaveLength(2);
    expect(result.note).toContain('astronomy');
  });
  it('respects a count too short to cover all interests and explains it', () => {
    const result = coverItineraryInterests(legs, places, ['coffee', 'books', 'parks'], 2);
    expect(result.legs).toHaveLength(2);
    expect(result.note).toContain('stop count');
  });
});
