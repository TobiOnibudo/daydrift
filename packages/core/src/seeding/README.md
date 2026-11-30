# seeding

What's in here: ingesting a city's places from OpenStreetMap and getting them embedded.

| File             | Role                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `cities.ts`      | Registry of seedable cities and bounding boxes.                                          |
| `overpass.ts`    | Overpass query builder/parser with a mirror fallback.                                    |
| `mapping.ts`     | OSM tags to canonical categories, per-category caps, embedding text.                     |
| `seed-city.ts`   | `seedCity()`: fetch, insert new places, enqueue an embed job for every unembedded place. |
| `embed-place.ts` | BullMQ processor that embeds one place (run by the worker).                              |
| `cli.ts`         | `pnpm seed [city]`.                                                                      |

How it fits: `seedCity` is idempotent, so re-running it also resumes interrupted embedding. The worker must be running for embeddings to complete.

Coverage includes bookstores, libraries, bakeries, music venues, nature reserves, and public artwork. Re-seed a city to ingest these previously missing OSM categories, then drain its embedding queue. Category storage is text, so this adds no enum/database migration.

Sparse descriptions now include only recorded OSM location, collection/cuisine, book subjects, access, fee, and opening-hour facts. Re-seeding refreshes existing records and clears embeddings only when source text/tags change, then queues those records for re-embedding. Existing trip stop snapshots are retained.

`place-identity.ts` collapses nearby duplicate OSM node/way/relation records by venue identity before category caps. It keeps separate chain branches. Retrieval and itinerary normalization also apply this guard to cities already seeded. Existing referenced database records are retained.

# Progress and incomplete responses

The seed CLI and API logs report the active Overpass host, bounded attempt, elapsed-time heartbeat every 10 seconds, fallback, retained places, database chunks, and embedding batches. `OVERPASS_BASE_URL` is honored as the first endpoint. HTTP 200 responses containing an Overpass `remark` are treated as incomplete and retried against the fallback; partial datasets are never silently accepted. Embedding submissions are capped at 100 per batch. Progress callbacks are optional for existing callers.
