import { describe, expect, it } from 'vitest';

import { normalizeItineraryLegs } from '../itinerary.js';
import { deduplicateVenues, sameVenue } from '../place-identity.js';

import { makePlace } from './fixtures.js';
const a = makePlace({ id: 'a', name: 'Café Moon', lat: 43.65, lng: -79.38 });
const b = makePlace({
  id: 'b',
  name: 'Cafe Moon',
  lat: 43.6501,
  lng: -79.38,
  tags: { website: 'https://example.com' },
  description: 'A coffee shop',
});
describe('physical venue deduplication', () => {
  it('merges nearby node/way representations and retains richer details', () => {
    expect(deduplicateVenues([a, b])).toEqual([b]);
  });
  it('keeps different branches and different cities', () => {
    expect(sameVenue(a, { ...b, lat: 43.66 })).toBe(false);
    expect(sameVenue(a, { ...b, city: 'montreal' })).toBe(false);
  });
  it('does not merge places just because their brand matches', () => {
    expect(
      sameVenue(
        { ...a, tags: { 'brand:wikidata': 'Q1' } },
        { ...b, name: 'Other cafe', tags: { 'brand:wikidata': 'Q1' } },
      ),
    ).toBe(false);
  });
  it('merges venue wikidata records within 100m', () => {
    expect(
      sameVenue(
        { ...a, tags: { wikidata: 'Q1' } },
        { ...b, name: 'Alternate name', tags: { wikidata: 'Q1' } },
      ),
    ).toBe(true);
  });
  it('cannot put two records of one venue into the itinerary', () => {
    expect(
      normalizeItineraryLegs(
        [
          { placeId: 'a', order: 1 },
          { placeId: 'b', order: 2 },
        ],
        [a, b],
        1,
        2,
      ),
    ).toHaveLength(1);
  });
});
