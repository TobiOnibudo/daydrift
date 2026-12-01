import { embed } from '@daydrift/ai';
import type { CreateTripInput, Place } from '@daydrift/types';

import { deduplicateVenues } from '../place-identity.js';

import { getCityPlacePool, setCityPlacePool } from './cache.js';
import { selectDiverseCandidates } from './diversity.js';
import { inSearchArea, resolveSearchArea } from './geography.js';
import { fuseRankings } from './hybrid.js';
import { expandInterestTerms, selectInterestCoverage } from './interests.js';
import { buildSearchQuery } from './query-builder.js';
import { scoreWithLexicalBoost } from './scoring.js';
import { keywordSearch, loadCityPool, vectorSearch } from './vector-search.js';

export const VECTOR_TOP_K = 50;
export const MIN_CANDIDATE_POOL = 20;
export const CANDIDATE_LIMIT = 15;

/**
 * Retrieve, score and diversify candidate places for a trip request (docs/03 §3-4):
 * embed the query, HNSW top-k in the city, top up from the cached city pool when results
 * are thin, lexical-boost re-rank, then pick enough places spread across categories and areas for
 * the requested itinerary.
 */
export async function searchCandidatePlaces(input: CreateTripInput): Promise<Place[]> {
  const [queryEmbedding, area] = await Promise.all([
    embed(buildSearchQuery(input)),
    resolveSearchArea(input),
  ]);
  const wanted = Math.max(CANDIDATE_LIMIT, input.stopCount ?? CANDIDATE_LIMIT);
  const [semantic, lexical] = await Promise.all([
    vectorSearch(queryEmbedding, input.city, Math.max(VECTOR_TOP_K, wanted), area),
    keywordSearch(
      input.city,
      expandInterestTerms(input.interests),
      Math.max(VECTOR_TOP_K, wanted),
      area,
    ),
  ]);
  let results = deduplicateVenues(fuseRankings([semantic, lexical]));

  if (results.length < Math.max(MIN_CANDIDATE_POOL, wanted)) {
    let pool = await getCityPlacePool(input.city).catch(() => null);
    if (!pool) {
      pool = await loadCityPool(input.city);
      if (pool.length > 0) await setCityPlacePool(input.city, pool).catch(() => undefined);
    }
    const seen = new Set(results.map((p) => p.id));
    results = [...results, ...pool.filter((p) => !seen.has(p.id))];
  }

  if (area) results = results.filter((place) => inSearchArea(place, area));
  const diverse = selectDiverseCandidates(
    scoreWithLexicalBoost(deduplicateVenues(results), input.interests),
    wanted,
  );
  return selectInterestCoverage(diverse, deduplicateVenues(results), input.interests, wanted);
}

export { invalidateCityPlacePool } from './cache.js';
