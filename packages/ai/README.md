# @daydrift/ai

**Purpose:** Provider-agnostic LLM + embedding clients built on the Vercel AI SDK.

**What it does / exports:** `embed()`, `generateObject()`, `streamText()`, plus `getLanguageModel()` / `getEmbeddingModel()` provider resolvers.

**How to run:** Imported as a library — `pnpm --filter @daydrift/ai build`.

**Dependencies:** `@daydrift/config`, `@daydrift/types`.

**Env vars read:** `LLM_PROVIDER`, `LLM_MODEL`, `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` (+ provider base URLs / keys) — via `@daydrift/config` (see docs/08).

**Provider paths:** `openai` uses the SDK Responses model. A generic provider with `LLM_BASE_URL` uses the SDK Chat Completions model, matching services that do not implement Responses. Ollama uses its SDK adapter. Schema output and streamed narrative use the same configured model and bounded calls.

**Live revision check:** configure a real provider and run `pnpm --filter @daydrift/core test:provider` after building workspace dependencies. This makes two billable/model requests: a structured rain revision and a streamed guide response. It asserts three distinct valid indoor candidate refs, preservation of the cafe, replacement of the park, and nonempty narrative. It fails on provider errors and never substitutes mock/fallback output. It does not verify database persistence, SSE transport, or provider quality across all user requests; those need the application integration/preview journey. Credentials stay in environment variables and are never printed by the check.
