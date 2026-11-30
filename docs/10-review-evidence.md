# Review evidence and preview testing

Each feature has a separate commit and stacked PR, assigned to TobiOnibudo. Review the diff against its named base and merge in stack order. Vercel deploys the complete branch, including preceding features. No PR was merged and no production schema migration was applied.

## Guest trip

Three tests ran against a uniquely named temporary hosted PostgreSQL database with the committed migrations: two concurrent creates yield one trip; deletion does not reset the quota; conversion transfers ownership, deletes the anonymous user, and allows account users further trips. All passed, and the temporary database was dropped. Frontend/API unit tests also cover guest session creation, cache races, quota responses, signup navigation, and conversion guidance.

Preview environments running the guest feature need migration `0005_many_imperial_guard.sql` applied explicitly to an isolated preview database. Do not point preview migrations at production. Existing trip data is not changed by the migration.

## UI

Local rendered checks used deterministic API fixtures at 375 and 1440 pixels in light and dark themes. Landing, signin, planner, trip history, complete trip, public shared trip, and not-found screens showed no horizontal overflow or page exceptions. Phone trip header: 357px before, 193.6px after; map top moved from 442px to 278.4px at 375×812. Full title and Ask your guide remain visible. Normal-motion landing check produced zero invalid negative-blur warnings after the tween fix. Independent source review covered guest forms, guide discovery, revision persistence/reconnect, and mobile disclosure, with findings corrected.

`pnpm --filter @daydrift/e2e exec playwright test --config visual.config.ts` captures all screens plus signup, empty history, initial generation, revision, disconnected revision, and failed generation in both themes and sizes. These are presentation fixtures, not live AI/backend proof. CI uploads `visual-report` and test screenshots for review. The main end-to-end suite separately uses real PostgreSQL/Redis and mock AI for repeatable journeys.

## Operations

Unreachable Redis producer rejected in 362ms during a local probe. Unit tests assert producer/worker retry policy, Overpass heartbeat cleanup/fallback/incomplete response handling, routing endpoints and malformed response rejection. Routing smoke deployment still requires a managed host and profile URLs; see `09-routing.md`.

The real-provider revision command is `pnpm --filter @daydrift/core test:provider`. The local attempt reached configured Ollama but failed with ECONNREFUSED on port 11434. Other local provider env files have placeholders or no usable credentials. SDK compatibility tests pass through the real AI SDK with a simulated HTTP response; they do not constitute live model verification. A running Ollama or configured hosted provider is required to complete that check.
