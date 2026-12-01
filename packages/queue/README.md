# @daydrift/queue

**Purpose:** BullMQ setup for Daydrift's single background queue (`ai-plan`).

**What it does / exports:** `AI_PLAN_QUEUE`, `AiPlanJobData`, `createAiPlanQueue()`, `createAiPlanWorker(processor)`, `createRedisConnection()`.

**How to run:** Imported as a library — `pnpm --filter @daydrift/queue build`.

**Dependencies:** `@daydrift/config`, `@daydrift/types`.

**Env vars read:** `REDIS_URL` — via `@daydrift/config` (see docs/08).

**Gotchas:** There is deliberately only one queue (docs/01). The ioredis connection sets `maxRetriesPerRequest: null` as BullMQ requires. Worker `lockDuration` is ~10min to survive slow LLM generation (docs/09).

Connection policy: queue producers, caches, pub/sub and SSE subscribers use bounded request retries (one), 5s connect and 10s command timeouts. Reconnect stops after three attempts with an actionable configuration message. Blocking workers retain BullMQ-required maxRetriesPerRequest=null but also stop reconnecting after three attempts. A supervisor may restart a failed worker after configuration is corrected.
