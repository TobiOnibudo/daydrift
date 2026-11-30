# Runtime configuration

Environment variables are validated in `packages/config/src/index.ts`.

`BASE_URL` is the canonical API/auth URL and `WEB_URL` is the frontend origin.
Set `AUTH_TRUSTED_ORIGINS` to a comma-separated list of additional exact HTTP(S)
origins when serving multiple public domains. Better Auth and production CORS
use the same allowlist. Paths, credentials, wildcards, and non-HTTP schemes are
rejected at startup.

On Vercel previews, hosting-provided `VERCEL_URL` becomes the auth base URL and
is trusted together with `VERCEL_BRANCH_URL`. These are explicit deployment
hosts; arbitrary `*.vercel.app` hosts are never trusted. Configure preview
environment variables in Vercel separately from production.
