# retrieval

What's in here: the retrieval half of the RAG pipeline (docs/03 §3-4).

| File               | Role                                                                    |
| ------------------ | ----------------------------------------------------------------------- |
| `index.ts`         | `searchCandidatePlaces()`: orchestrates the steps below.                |
| `query-builder.ts` | Turns a trip request into the text that gets embedded.                  |
| `vector-search.ts` | HNSW cosine search (`vectorSearch`) and the city pool loader.           |
| `cache.ts`         | `places:city:<city>` pool cache (10 min); invalidated on re-seed.       |
| `scoring.ts`       | Vector-rank base score plus a lexical boost per matched interest.       |
| `diversity.ts`     | Greedy pick with category/area penalties, so results are not all cafes. |
| `semantic.ts`      | Plain semantic search (no diversification) for the API.                 |
| `columns.ts`       | Place columns minus the embedding, so vectors never leave the database. |

How it fits: called by the worker's ai-plan processor and by `POST /places/search/semantic`.

Hybrid search always embeds the query and independently retrieves full-text matches in the city. `hybrid.ts` fuses both rankings by reciprocal rank before scoring and diversification. A keyword match can enter even with a full semantic top-k. Redis pool failures fall back to Postgres.

`geography.ts` resolves a neighbourhood boundary or a landmark radius (walking 1.5 km, cycling 4 km, driving 8 km) within the seed city bounds before retrieval. Both retrieval branches apply the box; a final radius check also filters fallback candidates. Unresolved areas fail explicitly and never broaden silently.

`interests.ts` recognizes common interest/category aliases, reserves diverse interest coverage, and repairs model omissions during initial generation and fallback. Unverifiable interests are disclosed in saved guide notes. Explicit revisions may override original preferences. Recommendation cache hashes are versioned to avoid returning older results after these quality changes.
