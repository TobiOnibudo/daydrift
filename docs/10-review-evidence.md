# Review evidence and preview testing

Each feature has a separate commit and stacked PR, assigned to TobiOnibudo. Review the diff against its named base and merge in stack order. Vercel deploys the complete branch, including preceding features. No PR was merged and no production schema migration was applied.

## Review links

Vercel created a deployment for every PR. The previews redirect unauthenticated requests to Vercel SSO, so open these links while signed in to the owning Vercel team. A deployment being Ready does not prove its database is migrated or its routing provider is configured. Use the latest commit checks in each PR for deployment and CI status.

| Review item                       | Pull request                                           | Vercel preview                                                                                     |
| --------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| 18: trusted auth origins          | [#26](https://github.com/TobiOnibudo/daydrift/pull/26) | [Open preview](https://daydrift-vercel-git-fix-trusted-au-f80e6d-tobionibudos-projects.vercel.app) |
| 1: hybrid retrieval               | [#27](https://github.com/TobiOnibudo/daydrift/pull/27) | [Open preview](https://daydrift-vercel-git-feat-hybrid-pl-f07944-tobionibudos-projects.vercel.app) |
| 2: geographic preferences         | [#28](https://github.com/TobiOnibudo/daydrift/pull/28) | [Open preview](https://daydrift-vercel-git-feat-geographi-3923db-tobionibudos-projects.vercel.app) |
| 3: place categories               | [#29](https://github.com/TobiOnibudo/daydrift/pull/29) | [Open preview](https://daydrift-vercel-git-feat-place-cat-79fa29-tobionibudos-projects.vercel.app) |
| 4: richer descriptions            | [#30](https://github.com/TobiOnibudo/daydrift/pull/30) | [Open preview](https://daydrift-vercel-git-feat-richer-pl-4c6d33-tobionibudos-projects.vercel.app) |
| 6: OSM deduplication              | [#31](https://github.com/TobiOnibudo/daydrift/pull/31) | [Open preview](https://daydrift-vercel-git-fix-duplicate-51d948-tobionibudos-projects.vercel.app)  |
| 5: interest coverage              | [#32](https://github.com/TobiOnibudo/daydrift/pull/32) | [Open preview](https://daydrift-vercel-git-feat-interest-9d42d6-tobionibudos-projects.vercel.app)  |
| 7: one guest trip and transfer    | [#33](https://github.com/TobiOnibudo/daydrift/pull/33) | [Open preview](https://daydrift-vercel-git-feat-one-guest-trip-tobionibudos-projects.vercel.app)   |
| 8: discoverable guide             | [#34](https://github.com/TobiOnibudo/daydrift/pull/34) | [Open preview](https://daydrift-vercel-git-feat-discovera-3d1a5b-tobionibudos-projects.vercel.app) |
| 9–11: revision lifecycle          | [#35](https://github.com/TobiOnibudo/daydrift/pull/35) | [Open preview](https://daydrift-vercel-git-fix-visible-it-dae5e7-tobionibudos-projects.vercel.app) |
| 17: bounded retries               | [#36](https://github.com/TobiOnibudo/daydrift/pull/36) | [Open preview](https://daydrift-vercel-git-fix-bounded-in-cdf459-tobionibudos-projects.vercel.app) |
| 12: compact phone header          | [#37](https://github.com/TobiOnibudo/daydrift/pull/37) | [Open preview](https://daydrift-vercel-git-fix-compact-mo-d7e154-tobionibudos-projects.vercel.app) |
| 14: routing configuration (draft) | [#38](https://github.com/TobiOnibudo/daydrift/pull/38) | [Open preview](https://daydrift-vercel-git-feat-managed-r-04e104-tobionibudos-projects.vercel.app) |
| 16: seeding progress              | [#39](https://github.com/TobiOnibudo/daydrift/pull/39) | [Open preview](https://daydrift-vercel-git-feat-seeding-progress-tobionibudos-projects.vercel.app) |
| 15: live AI verification          | [#40](https://github.com/TobiOnibudo/daydrift/pull/40) | [Open preview](https://daydrift-vercel-git-test-live-prov-df1b62-tobionibudos-projects.vercel.app) |
| 13: theme and responsive QA       | [#41](https://github.com/TobiOnibudo/daydrift/pull/41) | [Open preview](https://daydrift-vercel-git-fix-theme-and-be2cb9-tobionibudos-projects.vercel.app)  |

The combined stack passed 392 unit tests, workspace lint across 11 packages, and typechecking across 19 tasks after the final source-code follow-ups. The committed main browser suite uses real PostgreSQL/Redis with mock AI in CI. Local database and Redis configuration could not run that whole suite; local browser evidence below uses explicit presentation fixtures. Individual PR CI results may differ because later PRs contain additional fixes found during review.

## Guest trip

Three tests ran against a uniquely named temporary hosted PostgreSQL database with the committed migrations: two concurrent creates yield one trip; deletion does not reset the quota; conversion transfers ownership, deletes the anonymous user, and allows account users further trips. All passed, and the temporary database was dropped. Frontend/API unit tests also cover guest session creation, cache races, quota responses, signup navigation, and conversion guidance.

Protected API requests bypass the signed session-data cookie cache and validate the stored session, so the old guest loses API access immediately after transfer. A planner submission with an expired existing account session returns to signin with `/plan` remembered; the public planner remains available to new guests. Real-service browser journeys cover both cases.

Preview environments running the guest feature need migration `0005_many_imperial_guard.sql` applied explicitly to an isolated preview database. Do not point preview migrations at production. Existing trip data is not changed by the migration.

## UI

Local rendered checks used deterministic API fixtures at 375 and 1440 pixels in light and dark themes. Landing, signin, planner, trip history, complete trip, public shared trip, and not-found screens showed no horizontal overflow or page exceptions. Phone trip header: 357px before, 193.6px after; map top moved from 442px to 278.4px at 375×812. Full title and Ask your guide remain visible. Normal-motion landing check produced zero invalid negative-blur warnings after the tween fix. Independent source review covered guest forms, guide discovery, revision persistence/reconnect, and mobile disclosure, with findings corrected.

`pnpm --filter @daydrift/e2e exec playwright test --config visual.config.ts` captures all screens plus signup, empty history, initial generation, revision, disconnected revision, and failed generation in both themes and sizes. The final rebuilt frontend passed all four matrix tests in 46.7 seconds, producing 52 captures across 13 screens/states. These are presentation fixtures, not live AI/backend proof. CI uploads `visual-report` and test screenshots for review, including after a main browser journey fails when browser installation succeeded. The main end-to-end suite separately uses real PostgreSQL/Redis and mock AI for repeatable journeys.

Follow-up rendered checks found and fixed a popup-selection race when switching between map stops. Selecting 2 → 3 → 2 now retains the active popup, closing the active popup clears selection, and keyboard directions controls remain usable. A 40px planner overflow at 1280×720 was corrected with existing spacing tokens; both 1270×720 and 1280×720 then had zero horizontal or vertical overflow. The main browser suite includes these regressions. Independent review checked the changes and rendered phone/laptop evidence.

Revision success/failure acknowledgements run inside guarded terminal SSE handlers before cache replacement can unmount the progress view. Tests assert the acknowledgement survives that unmount; disconnects never claim the revision failed. Earlier PR branches retain the map/layout issues fixed in #41, so their full browser CI can be red despite passing feature unit/integration checks. Use #41 for the combined stack's browser and visual results.

## Operations

Unreachable Redis producer rejected in 362ms during a local probe. Unit tests assert producer/worker retry policy, Overpass heartbeat cleanup/fallback/incomplete response handling, routing endpoints and malformed response rejection. Routing smoke deployment still requires a managed host and profile URLs; see `09-routing.md`.

The real-provider revision check passed against the installed local Ollama server and llama3.2:3b model on November 29, 2026. No model was downloaded. The provider replaced the outdoor park with indoor options, returned exactly three distinct valid stops covering art, books, and coffee, and streamed a complete narrative. Partial text is not accepted: the smoke check requires `finishReason: stop`, bounds output tokens, and performs no fallback repair.

```json
{
  "provider": "ollama",
  "model": "llama3.2:3b",
  "passed": true,
  "elapsedMs": 353564,
  "stops": 3,
  "narrativeCharacters": 618,
  "finishReason": "stop"
}
```

Earlier attempts exceeded the configured 90-second timeout and a 180-second override on this CPU-only machine. The successful run used a 600-second per-call override:

```powershell
$env:LLM_TIMEOUT_MS='600000'
pnpm --filter @daydrift/core test:provider
```

This check exercises actual revision prompting, structured output/reference validation, and narrative streaming. It excludes persistence and SSE delivery, which the app journey tests separately with mock AI. Hosted OpenAI/compatible providers were not contacted. SDK compatibility unit tests use the actual AI SDK with simulated HTTP responses and verify `/chat/completions`; they are separate from the successful live Ollama result.
