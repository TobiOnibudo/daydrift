import assert from 'node:assert/strict';

import { generateObject, streamText } from '@daydrift/ai';
import { config } from '@daydrift/config';
import type { Place } from '@daydrift/types';

import { buildRefinePrompt, buildNarrativePrompt, resolvePlaceRefs } from '../prompt.js';
import { ItineraryOutputSchema } from '../schemas.js';

// Opt-in real-provider check. No DB, Redis, user data, routing, mocks, or fallback repair.
assert(config.llm.provider && config.llm.provider !== 'mock', 'A real LLM_PROVIDER is required.');
const candidates: Place[] = [
  ['High Park', 'park', 'Outdoor park, exposed paths and gardens'],
  ['Art Gallery of Ontario', 'gallery', 'Indoor art galleries'],
  ['Toronto Reference Library', 'library', 'Indoor books and reading rooms'],
  ['Pilot Coffee', 'cafe', 'Indoor cafe with seating'],
].map(([name, category, description], i) => ({
  id: `00000000-0000-4000-8000-00000000000${i + 1}`,
  city: 'toronto',
  name: name!,
  category: category as Place['category'],
  description: description!,
  lat: 43.65,
  lng: -79.38,
  osmId: null,
  tags: {},
  createdAt: new Date('2026-01-01'),
}));
const input = {
  city: 'toronto',
  interests: ['art', 'books', 'coffee'],
  duration: 'half-day' as const,
  travelMode: 'walking' as const,
  stopCount: 3,
};
const instruction =
  "It's raining. Replace every outdoor stop with an indoor option; keep the cafe, include art and books, exactly three stops.";
const started = Date.now();
console.log(
  JSON.stringify({
    phase: 'structured-revision',
    provider: config.llm.provider,
    model: config.llm.model,
    timeoutMs: config.llm.timeoutMs,
  }),
);
const generated = await generateObject({
  schema: ItineraryOutputSchema,
  maxOutputTokens: 512,
  prompt: buildRefinePrompt(
    candidates,
    [candidates[0]!.id, candidates[1]!.id, candidates[3]!.id],
    instruction,
    input,
  ),
});
const raw = ItineraryOutputSchema.parse(generated.object);
const plan = resolvePlaceRefs(raw, candidates);
assert.equal(raw.legs.length, 3, 'Provider must return exactly three stops.');
assert.equal(plan.legs.length, raw.legs.length, 'Every provider ref must resolve to a candidate.');
assert.equal(new Set(plan.legs.map((l) => l.placeId)).size, 3, 'Provider must not repeat a venue.');
assert(
  !plan.legs.some((l) => l.placeId === candidates[0]!.id),
  'Rain revision must replace the outdoor park.',
);
for (const place of candidates.slice(1))
  assert(
    plan.legs.some((l) => l.placeId === place.id),
    `Expected indoor stop: ${place.name}`,
  );
assert.deepEqual(plan.legs.map((l) => l.order).sort(), [1, 2, 3]);
let narrative = '';
console.log(JSON.stringify({ phase: 'streaming-narrative', elapsedMs: Date.now() - started }));
const stream = streamText({
  prompt: buildNarrativePrompt(plan, candidates, instruction),
  system: 'Write one complete paragraph of at most 80 words.',
  maxOutputTokens: 256,
});
for await (const token of stream.textStream) narrative += token;
const finishReason = await stream.finishReason;
assert.equal(
  finishReason,
  'stop',
  'Narrative must finish successfully, without timeout, error or truncation.',
);
assert(narrative.trim().length > 40, 'Narrative streaming must produce a substantive response.');
console.log(
  JSON.stringify({
    provider: config.llm.provider,
    model: config.llm.model,
    passed: true,
    elapsedMs: Date.now() - started,
    stops: plan.legs.length,
    narrativeCharacters: narrative.length,
    finishReason,
  }),
);
