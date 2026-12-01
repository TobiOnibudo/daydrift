import { db, places } from '@daydrift/db';
import type { Place } from '@daydrift/types';
import { and, cosineDistance, eq, isNotNull, sql, desc } from 'drizzle-orm';

import { placeColumns } from './columns.js';
import type { SearchArea } from './geography.js';

/** Top-`limit` places in `city` by cosine distance to the query vector (served by the HNSW index). */
export async function vectorSearch(
  queryEmbedding: number[],
  city: string,
  limit: number,
  area?: SearchArea,
): Promise<Place[]> {
  return db
    .select(placeColumns)
    .from(places)
    .where(
      and(
        eq(places.city, city.trim().toLowerCase()),
        isNotNull(places.embedding),
        geographicCondition(area),
      ),
    )
    .orderBy(cosineDistance(places.embedding, queryEmbedding))
    .limit(limit);
}

/** Every embedded place in a city, without vectors; the fallback pool for thin results. */
export async function loadCityPool(city: string): Promise<Place[]> {
  return db
    .select(placeColumns)
    .from(places)
    .where(and(eq(places.city, city.trim().toLowerCase()), isNotNull(places.embedding)));
}

/** Independent keyword retrieval admits matches outside the semantic top-k. */
export async function keywordSearch(
  city: string,
  interests: string[],
  limit: number,
  area?: SearchArea,
): Promise<Place[]> {
  const terms = interests.map((term) => term.trim()).filter(Boolean);
  if (!terms.length) return [];
  const document = sql`to_tsvector('simple', concat_ws(' ', ${places.name}, ${places.category}, ${places.description}, ${places.tags}::text))`;
  const query = sql.join(
    terms.map((term) => sql`plainto_tsquery('simple', ${term})`),
    sql` || `,
  );
  return db
    .select(placeColumns)
    .from(places)
    .where(
      and(
        eq(places.city, city.trim().toLowerCase()),
        sql`${document} @@ (${query})`,
        geographicCondition(area),
      ),
    )
    .orderBy(desc(sql`ts_rank_cd(${document}, (${query}))`), places.id)
    .limit(limit);
}

function geographicCondition(area?: SearchArea) {
  return area
    ? sql`${places.lat} between ${area.south} and ${area.north} and ${places.lng} between ${area.west} and ${area.east}`
    : undefined;
}
