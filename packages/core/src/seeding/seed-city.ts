import { config } from '@daydrift/config';
import { db, places } from '@daydrift/db';
import { createEmbedPlaceQueue } from '@daydrift/queue';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { invalidateCityPlacePool } from '../retrieval/cache.js';

import { createManagedEmbedPlaceQueue } from './managed-embed-queue.js';
import { capByCategory, mapOverpassToPlace, placeEmbeddingText } from './mapping.js';
import type { PlaceInsert } from './mapping.js';
import { fetchPlacesFromOverpass, type BoundingBox, type SeedProgress } from './overpass.js';

export interface CityDefinition {
  name: string;
  bbox: BoundingBox;
}

export interface SeedResult {
  fetched: number;
  kept: number;
  inserted: number;
  updated: number;
  embeddingJobs: number;
}

const INSERT_CHUNK = 500;

/**
 * Fetch a city's POIs from Overpass, insert the new ones, and enqueue an embedding job for
 * every place in the city that still lacks a vector. Safe to re-run: existing places are
 * refreshed (unique osm_id + city) and interrupted embedding runs are picked back up.
 */
export async function seedCity(
  city: CityDefinition,
  progress: SeedProgress = () => undefined,
): Promise<SeedResult> {
  const cityKey = city.name.trim().toLowerCase();

  const fetched = await fetchPlacesFromOverpass(city.bbox, progress);
  const kept = capByCategory(fetched.flatMap((osm) => mapOverpassToPlace(osm, city.name) ?? []));
  progress(`Keeping ${kept.length} distinct, supported places from ${fetched.length} records.`);

  let inserted = 0;
  let updated = 0;
  for (let i = 0; i < kept.length; i += INSERT_CHUNK) {
    const rows: PlaceInsert[] = kept.slice(i, i + INSERT_CHUNK);
    const result = await db
      .insert(places)
      .values(rows)
      .onConflictDoUpdate({
        target: [places.osmId, places.city],
        set: {
          name: sql`excluded.name`,
          category: sql`excluded.category`,
          description: sql`excluded.description`,
          tags: sql`excluded.tags`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          embedding: sql`case when ${places.name} is distinct from excluded.name or ${places.category} is distinct from excluded.category or ${places.description} is distinct from excluded.description or ${places.tags} is distinct from excluded.tags then null else ${places.embedding} end`,
        },
      })
      .returning({ id: places.id, inserted: sql<boolean>`(xmax = 0)` });
    inserted += result.filter((row) => row.inserted).length;
    updated += result.filter((row) => !row.inserted).length;
    progress(
      `Saved ${Math.min(i + INSERT_CHUNK, kept.length)}/${kept.length} places (${inserted} new, ${updated} refreshed).`,
    );
  }

  const pending = await db
    .select({
      id: places.id,
      name: places.name,
      category: places.category,
      description: places.description,
      tags: places.tags,
    })
    .from(places)
    .where(and(eq(places.city, cityKey), isNull(places.embedding)));

  // Vercel functions cannot host a persistent BullMQ worker, so seed requests there
  // publish directly to the matching Vercel Queue consumer.
  const queue = config.isVercel ? createManagedEmbedPlaceQueue() : createEmbedPlaceQueue();
  try {
    progress(`Queueing embeddings for ${pending.length} places.`);
    for (let i = 0; i < pending.length; i += 100) {
      await queue.addBulk(
        pending.slice(i, i + 100).map((p) => ({
          name: 'embed',
          data: { placeId: p.id, text: placeEmbeddingText(p) },
          opts: { jobId: `embed-${p.id}` },
        })),
      );
      progress(`Queued ${Math.min(i + 100, pending.length)}/${pending.length} embeddings.`);
    }
  } finally {
    await queue.close();
  }

  await invalidateCityPlacePool(cityKey);
  progress(`Seeding complete; ${pending.length} embeddings queued for background processing.`);

  return {
    fetched: fetched.length,
    kept: kept.length,
    inserted,
    updated,
    embeddingJobs: pending.length,
  };
}
