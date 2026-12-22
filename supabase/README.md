# Pipelab Cloud artifact storage

Cloudflare Workers under the repository's root `workers/` directory own the authenticated artifact API and hourly cleanup. Desktop and the local CLI send the user's Supabase access token to the `pipelab-cloud` Worker; the Worker verifies it with Supabase Auth, resolves paid plans through `polar-user-plan`, and stores objects in R2. The browser UI uses `PIPELAB_CLOUD_WORKER_URL` for the Cloud Files page. CI uploads and CI tokens are deferred.

## Production Supabase rollout

**Blocked until the owner reconciles history and approves the function changes.**
The production candidate is `uehmyyeqheqnxmzhctcd`. The December 2026 production
inventory contains only `20250221142202 add-polar-link` and
`20250221142345 initial-schema`. Neither version is in this checkout. The six
Cloud migrations below include index drops and SQL function replacements.
Enabling CI against that history will fail before any push.

### Before enabling writes

1. Confirm the project with its owner. Save a restorable database backup,
   migration history, deployed function sources, gateway settings and secret
   configuration references. Verify restoration in isolation. From a clean
   checkout of current main with the pinned CLI and authorized access, inspect
   privately with `supabase migration list --remote="$SUPABASE_PROJECT_REF"`
   and `supabase db push --remote="$SUPABASE_PROJECT_REF" --skip-vault --dry-run`.
   A history mismatch may stop the dry run. Compare actual schema, grants,
   policies, data and legacy dependencies with the SQL. Version equality alone
   cannot prove schema equivalence.
2. Agree on a separately reviewed baseline with the database owner. Recover
   and account for the original migrations, rehearse on an isolated copy and
   handle any missing Cloud changes separately. Do not mark unverified SQL as
   applied, reset the database, repair history automatically or use
   `--include-all`. Repeat both checks. Require matching versions through
   `20261030000000`, no remote-only versions and an empty first push plan.
3. Review the **entire** function rollout. It adds `c3-export` (default JWT
   verification) and `pipelab-cloud-reconcile` (gateway JWT off, internal
   bearer check). It changes `polar-available-plans` from gateway JWT **on to
   off**, exposing the public catalog. Approve this explicitly. Check the
   authenticated billing endpoints and preserve both legacy webhook functions
   absent here. Never prune. Verify the production Polar URLs, organization,
   token and exact CORS origins listed below before enabling.
4. Smoke-test on isolated staging with Polar sandbox settings. Check allowed
   and rejected browser origins, anonymous catalog access and rejection of
   unauthenticated plan requests. For `polar-user-plan`, verify a known linked
   paid session returns its subscription, a signed-in user with **no** Polar
   customer gets an empty list, and a simulated upstream failure returns a
   sanitized 502. The legacy SDK customer lookup errors do not establish free
   status. V2 lists subscriptions by external customer ID and organization.

### Activation and recovery

Create the GitHub environment `supabase-production` restricted to the main
branch, with variable `SUPABASE_PROJECT_REF` and secret `SUPABASE_ACCESS_TOKEN`
for a deploy identity with database and function access. CLI v3 uses temporary
database credentials. No service-role key, database password or Polar token
belongs in this job. Consider required reviewers for the first rollout.
Only after sign-off set repository variable `SUPABASE_DEPLOY_ENABLED` to `true`.
This authorizes **every** successful main push, including unrelated changes,
so missed deployments catch up. The next push can run immediately.

For the first run or a retry, select **CI & Release** on current main and
check `deploy_supabase`. Push and manual deployments share one queue after
`CI passed`. CI checks history, dry-runs migrations, checks main still points
to the tested SHA, applies pending migrations without Vault updates, then
publishes all local functions with their checked-in JWT settings. Keep new
migrations compatible with the previous functions. Workers deploy separately.

On failure, disable the repository variable, check queued and running jobs
and let active writes finish. Check the last logged phase, actual history and
function versions privately. Deployment can partially succeed. Restore affected
function versions and JWT settings from the saved release if necessary.
Coordinate a reviewed forward migration or backup recovery with the database
owner before re-enabling and retrying current main. Reverting Git alone
does not undo SQL.

## Cloud deployment dependencies

1. The reviewed baseline must include these artifact migrations in order: `20260916000000_pipelab_cloud_artifacts.sql`, `20261026000000_pipelab_cloud_artifact_identity.sql`, `20261027000000_pipelab_cloud_warning_claim_fix.sql`, `20261028000000_pipelab_cloud_reconcile_before_deletion.sql`, `20261029000000_pipelab_cloud_lifecycle_retries.sql`, and `20261030000000_pipelab_cloud_indie_plan_limit.sql`.
2. Use the rollout above for Edge Functions. Configure the existing production Polar credentials and endpoint values listed below in the target project's Edge Function environment.
3. Provide these server-only Worker variables in the process environment or the ignored root `.env`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `PIPELAB_CLOUD_LINK_ENCRYPTION_KEY`, `RESEND_API_KEY`, and `PIPELAB_CLOUD_FROM_EMAIL`. Set `CLOUDFLARE_API_TOKEN` in the deployment process environment for Wrangler.
4. The last migration seeds a Basic allowance for the production Polar Indie product ID `4f3a3e6f-5195-4583-9488-e06108ac7547`: `quota_bytes = 1073741824` (1 GiB) and 30-day history retention. It leaves an existing row for that product unchanged; verify any existing row has the intended values. The owner approved the allowance using the internal four-target Electron sample as synthetic quota evidence. Its ZIPs total 575,081,265 bytes, leaving 498,660,559 bytes of headroom. This confirms packaged-byte accounting but does not represent customer game sizes. Higher-tier numeric values remain unset. Configure production endpoint URLs for hosted functions so production subscriptions match the seeded production product row. Uploads fail closed without a matching enabled row.
5. Run `mise run deploy:artifacts`. Wrangler deploys the Worker and uploads the supplied values as Worker secrets.
6. Set `PIPELAB_CLOUD_WORKER_URL` to the deployed Worker origin in the build environment for Desktop, the UI, and the CLI.
7. Cloudflare's `17 * * * *` Cron Trigger handles entitlement reconciliation, expired upload reservations, subscription grace, warning emails, artifact deletion, and cleanup retries.

The Worker owns upload, private listing, download, share-link, revoke, and delete operations. Its Supabase publishable key is only the project API key; each authenticated request's user access token stays in `Authorization` and is verified through Supabase Auth. Service-role and R2 credentials remain server-only. Uploads reserve pooled quota before signing an upload and are committed only after R2 confirms object size and metadata. The latest successful artifact is pinned per user, project, Build Profile, and target. Unpinned history uses the retention days configured for the paid plan. Owner and post-grace deletions revoke links before removing objects; cleanup retries failures.

Share links use an unguessable random token. The database stores its SHA-256 hash for public lookup and an AES-GCM encrypted copy so the owner can retrieve it. Generate `PIPELAB_CLOUD_LINK_ENCRYPTION_KEY` as 32 random bytes encoded as unpadded base64url (for example, `openssl rand -base64 32 | tr '/+' '_-' | tr -d '='`), and retain the same value across Worker deployments. Rotating this key makes existing links impossible to retrieve; revoke and recreate those links before rotating it.

Subscription grace begins at the actual paid-through date and lasts 30 days. Existing artifacts and links remain accessible during grace; uploads and new links require an active paid period. Seven days before cleanup, the Worker adds an in-app notice and sends an email through Resend. The sender address must be authorized in the Resend account.

## Local development

`mise run supabase:setup` starts the Supabase CLI v3 managed stack on Docker and applies pending migrations. Each worktree and branch gets its own local stack and assigned ports. Services start on demand. The checked-in `supabase.lock` pins the service images. Use `mise run supabase:stop` to stop the current stack while preserving its data.

The managed stack starts with a separate database. To transfer local development data, connect to the legacy database using its saved connection URL, export the application rows you need, and import them into the migrated managed database. Use the `DB_URL` from the current stack’s status as the import target. Legacy Docker volumes stay available for backup.

Run the Workers and the desktop app against it with `pnpm --filter @pipelab/cloud-workers dev:r2`, `pnpm --filter @pipelab/cloud-workers dev`, and `pnpm --filter @pipelab/app dev`, mapping `API_URL` and `PUBLISHABLE_KEY` from `supabase status --env` to `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Pass `SERVICE_ROLE_KEY` as `SUPABASE_SERVICE_ROLE_KEY` to the API Worker only. Set `PIPELAB_CLOUD_WORKER_URL=http://127.0.0.1:8788` for the app. The API Worker also needs `R2_ENDPOINT_URL` (via `--var`) and dummy local `R2_*` values.

Local R2 is exposed on `127.0.0.1:8787` through the path-style S3-compatible `PutObject`, `HeadObject`, and `DeleteObject` API. The API Worker listens on `127.0.0.1:8788`; its `R2_ENDPOINT_URL` points at the local R2 Worker and uses dummy local credentials. No production R2 credentials are needed locally, and multipart uploads remain production-only. Set a local `PIPELAB_CLOUD_LINK_ENCRYPTION_KEY` for share-link development. CLI Cloud sign-in requires an interactive terminal and stores its session in the operating system credential store.

Wrangler local state and `.dev.vars` files are gitignored. Do not expose the unauthenticated local R2 Worker to an untrusted network.

## Polar billing Edge Functions

The Edge Functions preserve the Editor and Desktop UI contracts and reconcile Cloud entitlements:

- `polar-available-plans` returns public, active recurring products as `{ plans: [...] }`.
- `polar-user-plan` returns the signed-in user's subscriptions as `{ subscriptions: [...] }`.
- `customer-portal` returns the signed-in customer's portal URL as `{ customerPortal: "..." }`.
- `checkout` accepts `{ itemIds: [...] }`, validates the products, and returns `{ checkoutURL: "..." }`.
- `pipelab-cloud-reconcile` is an internal Worker-only function. It checks the active/canceled Polar subscription state for a bounded batch of Cloud accounts and updates their active-through or grace dates. JWT verification is disabled at the gateway so the function can validate the exact service-role bearer itself; do not call it from a browser.

The catalog endpoint is public because the upgrade dialog loads plans before sign-in. The user-facing billing functions require a Supabase access token and validate it with Supabase Auth. The verified user ID supplies Polar's `external_customer_id`; subscription and customer responses are checked against that ID and the configured organization. Client-supplied IDs and email addresses are ignored. The internal Cloud reconciler accepts only the exact server-side service-role bearer and uses the artifact migration's private plan and account tables.

Billing and entitlement reconciliation read endpoint URLs from the server-side Supabase function environment; there is no environment selector or compiled-in Polar host. The endpoint URLs must use HTTPS, except that HTTP is allowed for local hosts. API/Auth fetches reject redirects so bearer credentials cannot be forwarded to another host. Portal and checkout URLs must use a configured endpoint origin; the path comes from the Polar response. Provider errors and payloads are neither logged nor returned to clients. Checkout creates a session only when invoked; no checkout was invoked during implementation or testing.

Billing and Cloud reconciliation send `Polar-Version: 2026-10` on their direct
Polar API requests. No SDK or environment setting is needed for the version pin.
See [Polar API versioning](https://polar.sh/docs/api-reference/2026-10/versioning)
for the version lifecycle and upgrade process.

### Browser billing deployment

Billing is available in every Editor build, including `develop` and previews.
The UI needs `SUPABASE_URL` plus `SUPABASE_PUBLISHABLE_KEY` as GitHub secrets. These are public client
configuration values. The Polar token is never added to the browser build.

For local billing, use a Polar sandbox organization and token with the sandbox endpoint URLs in the ignored `supabase/functions/.env`. Mocked billing tests can run without Polar credentials.

For the production Supabase project, configure these Edge Function values:

- `POLAR_API_BASE_URL=https://api.polar.sh/v1`
- `POLAR_FRONTEND_BASE_URL=https://polar.sh`
- `POLAR_CHECKOUT_LINK_BASE_URL=https://buy.polar.sh`
- `POLAR_ACCESS_TOKEN` from the production Polar organization (`POLAR_TOKEN` is also accepted for existing deployments)
- `POLAR_SERVER=production` is the existing Polar SDK server-mode setting; it is not an API URL and is not used by these direct HTTP requests
- `POLAR_ORGANIZATION_ID` for that organization
- `POLAR_ALLOWED_ORIGINS` as the comma-separated exact HTTPS origins allowed
  to call browser billing functions

Supabase supplies `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` (a JSON
dictionary; billing reads its `default` key), and `SUPABASE_SERVICE_ROLE_KEY` to
Edge Functions. For isolated staging only, authenticate the Supabase CLI,
set `SUPABASE_PROJECT_REF` to the approved project, then deploy all Edge
Functions in this checkout, including billing and Cloud reconciliation:

```sh
SUPABASE_PROJECT_REF=your-project-ref mise run deploy:supabase-functions
```

Cloud Files storage itself uses R2; browser billing does not need R2 or D1. Do
not run this deploy command for local tests. The mocked tests below use local
code and make no Polar API requests.

### Polar webhook audit

This repository has no Polar webhook receiver or endpoint definition. Webhook
versions are configured separately from the API client. In each applicable Polar
organization, use the dashboard to inventory Pipelab endpoints and check their
API versions. If an endpoint exists, confirm its receiver supports `2026-10` in
the sandbox before scheduling a version change. Check `webhook-api-version` on
a new sandbox delivery. Redeliveries retain the version of the original event.

### Local validation

Run the isolated function tests without credentials or network access. The
billing tests inject fake configuration and mock provider and Auth responses;
they do not contact Polar or require a Polar sandbox account:

```sh
deno check supabase/functions/polar-user-plan/index.ts supabase/functions/polar-available-plans/index.ts supabase/functions/customer-portal/index.ts supabase/functions/checkout/index.ts
deno test supabase/functions/_shared/polar-config.test.ts supabase/functions/_shared/billing.test.ts
deno check supabase/functions/pipelab-cloud-reconcile/index.ts
deno test supabase/functions/pipelab-cloud-reconcile/index.test.ts
mise exec -- supabase test db
mise exec -- node supabase/tests/pipelab_cloud_quota_concurrency.mjs
```

The database tests use only the local Supabase project. The concurrency check requires `mise run supabase:setup` and opens two independent local database connections. The mocked function tests configure all endpoint variables to loopback URLs and replace `fetch`, so they make no network requests and need no Polar account or credentials. For `supabase functions serve`, set the API endpoint and frontend/checkout endpoints in the ignored `supabase/functions/.env` or pass an env file to the CLI; the existing `POLAR_SERVER=production` SDK setting is separate from these URLs. Use local mock endpoints when exercising billing calls. See `apps/ui/tests/browser/README.md` for local browser auth and mocked billing UI journeys. Never put `POLAR_ACCESS_TOKEN` or legacy `POLAR_TOKEN` in frontend builds, GitHub build variables, or browser-visible environment files.
