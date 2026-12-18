# Settings, account, and updates

Open **Settings** from the sidebar to adjust local application preferences.
Some sections are only available when signed in or when Pipelab is running in
development mode.

## General and advanced settings

The General section includes autosave, theme, language, time format, usage and
crash reports, and onboarding tour controls. Reports are off until you allow
them; see [Privacy and usage reports](./privacy.md).

**Language** is **Automatic** by default: it follows the language of your
browser or system and falls back to English when Pipelab is not translated into
it. Pick a language to fix it.

Dates and times are written in the interface language (French gives 24-hour
times, English gives AM/PM). Set **Time format** to **24-hour** or **12-hour**
to force one whatever the language.

Advanced settings include storage and cache information and related
controls. Changes that require a restart are labelled in the app.

These are the app's settings. Settings that belong to one project are in
**Project settings** in the sidebar: its **Integrations** tab lets the project
choose a connection that only helps you configure it, such as the Steam
publisher key that fills the Steam destination's app and depot lists. Those
connections are never used when a workflow runs. See [Publish to Steam](./publishing/steam.md#choose-games-and-depots-from-steam).

Built-in providers ship with Pipelab and are available together. Settings do not
install, uninstall or disable providers. Existing settings files are upgraded
automatically; the unused `plugins[].enabled` list is discarded while theme,
language, cache, temporary folders and other preferences are preserved.

An **integration** configures credentials or an account used by a provider.
Manage these profiles on the **Connections** screen. Saved connections keep
their IDs and credentials during the settings upgrade. Credential values (API
keys, tokens and similar) are encrypted at rest with a key kept in the operating
system credential store, in Desktop and in the CLI alike. Existing plaintext
connections are encrypted the next time connections are loaded. If no credential
store is available, Pipelab asks before saving a connection's values unencrypted:
you can cancel and nothing is saved, or accept, and the values are kept readable
in the configuration file, which is restricted to the current OS user on macOS and
Linux. Anyone who can read your Pipelab files or backups could then read them. Once
a connection is stored that way, editing it does not ask again; saving a connection
with values that was not stored that way does. A warning is also logged. In CI or on a
server without a credential store, prefer passing credentials from the environment with
`--connection`.
Connections that were encrypted cannot be read without their key: restore the
credential store entry or re-enter the credentials.

Construct, Itch, Poki and Steam connections have a **Test connection** button. It runs a
read-only check (no upload, no login prompt) and shows the result next to the
button. Saving runs the test automatically if the current values were not tested.
A rejected credential, such as an Itch API key that itch.io refuses, blocks
saving until you fix it. If the service cannot be reached, the check times out,
or the connection type cannot be tested, the reason is shown and the connection
still saves. Poki signs in through your browser when the connection has no saved login
(pressing Test or Connect & Save opens Poki's sign-in); if you close it without
signing in, the connection still saves and the run's preflight reports the missing login.

## Account

The account dialog supports signing in, creating an account, and requesting a
password reset. Registration may wait for account validation before sign-in is
available. Everything that runs locally, including workflows, run history and
projects, is available on the Free plan. Plans only gate cloud features such as
Cloud Save; the app's upgrade dialog shows the current state.

Desktop encrypts its saved account session using a key held in the operating
system credential store. If that store is unavailable, Desktop asks whether to
save the session without encryption. Anyone who can read your Pipelab files or
backups could use those tokens to access your account. You can cancel and keep
using local workflows, or make the credential store available and try again.
Sign-out ends the current session, so other browsers and devices stay signed in.

In the browser app, account sign-in works without the local agent when the
deployment has Supabase configured. The signed-in browser session keeps
account and profile access independent of the optional agent. Billing is
available in every Editor build. Plan lookup, checkout, and the billing portal
use Supabase Edge Functions; account-specific operations require authentication
and the configured billing backend described in the repository's Supabase
setup guide. Missing configuration, network failures, and authorization errors
appear with a retry action instead of an endless loading state or an assumed
Free plan. Allow pop-ups in
the browser to open the billing portal or continue to checkout.

Browser deployments need `SUPABASE_URL` and the public
`SUPABASE_PUBLISHABLE_KEY` at UI build time. Every Editor build uses the
same billing behavior; public Supabase values must be configured for browser
account and billing requests to succeed.
Configure the deployed HTTPS origin as an allowed Supabase Auth redirect URL
and serve the UI's `/auth/callback` route through the SPA fallback.
Email verification returns to the hosted app, while password-reset links open a
page there to choose a new password; the new password must meet the same rules as
registration (10+ characters with lowercase, uppercase, a number and a symbol).
All account pages live in the Editor; the marketing website has no sign-in or reset
pages. Desktop keeps its `pipelab://` verification return flow. Desktop password-reset
emails open the hosted Editor's `/auth/callback` page (`https://editor.pipelab.app` by
default, or `PIPELAB_EDITOR_URL`), which must be an allowed Supabase Auth redirect URL.
Privileged Supabase and billing secrets stay on the server and
must not be added to UI build settings.

If account data fails to load, check the connection and retry. Missing Supabase
configuration shows an actionable setup error. Billing errors do not prevent
profile access or affect the local settings file.

## Desktop updates

In **Settings → General → Update channel**, choose **Stable** to look for
final releases or **Beta** to look for beta prereleases. Automatic updates
follow the installed channel. To switch, select the other channel and open
the offered release to download and install it. Pipelab offers a switch only
when that channel has a strictly newer version. Stable and Beta are separate
installations with separate local data, including workflows and settings.

The packaged desktop app checks for a newer release shortly after launch and
every few hours while it stays open, without delaying startup. Windows, macOS and
Linux AppImage installs download the update in the background, show the
download progress in the sidebar, and ask you to restart when it is ready; if
the download fails, the sidebar shows a download link instead. Other Linux
installs show the manual download link. Update
checks are disabled in development builds. Unsigned macOS prereleases may require manual
installation and per-app Gatekeeper approval; in-app updates are not verified
for those builds.

For release formats, see [Install and start Pipelab](/guide/installation). For
startup and sign-in issues, see [Troubleshooting](/guide/troubleshooting).
