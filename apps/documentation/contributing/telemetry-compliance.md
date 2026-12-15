# Usage reports: maintainer checklist

The code makes usage and crash reports opt-in (see [Privacy and usage reports](../guide/privacy.md)).
Some of what keeps them compliant lives outside the repository. Check these before shipping a build
with a `POSTHOG_API_KEY`.

## PostHog project

- Use an **EU Cloud** project (the clients send to `eu.i.posthog.com`).
- Turn on **Discard client IP data** in the project settings. The client cannot do it.
- Keep **Session replay** and **Autocapture** off in the project too.
- Set a data-retention period you can justify, and delete events when a user asks.

## Legal

- Add reports to the record of processing activities: purpose (fixing crashes, understanding
  feature use), data (anonymous visitor ID, app version, platform, crash message and stack), recipient
  (PostHog) and retention.
- Sign PostHog's data processing agreement.
- Keep the public privacy policy in step with `guide/privacy.md`, and have counsel review both.

## When you change what is sent

- Edit [Privacy and usage reports](../guide/privacy.md) in the same change.
- Never send workflow contents, connection values, tokens, file names, command arguments or account
  details. Reports stay anonymous: do not call `identify`.
- A new reporting path must read the saved choice through `isTelemetryAllowed` (shared) or
  `isTelemetryEnabledFor` (Node), so `DO_NOT_TRACK` and a withdrawn consent apply to it.
