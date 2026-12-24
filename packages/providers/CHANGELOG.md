# @pipelab/providers

## 1.0.0-beta.6

### Patch Changes

- Updated dependencies [[`3716a32`](https://github.com/CynToolkit/v2/commit/3716a323a655bf402b6e7bd778c7e8a78539fbb1)]:
  - @pipelab/shared@1.0.0-beta.38
  - @pipelab/plugin-core@1.0.0-beta.44

## 1.0.0-beta.5

### Patch Changes

- Updated dependencies [[`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f)]:
  - @pipelab/constants@1.0.0-beta.36
  - @pipelab/shared@1.0.0-beta.37
  - @pipelab/plugin-core@1.0.0-beta.43

## 1.0.0-beta.4

### Minor Changes

- [#125](https://github.com/CynToolkit/v2/pull/125) [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868) Thanks [@Armaldio](https://github.com/Armaldio)! - Export Construct projects with Construct's own desktop exports (Windows WebView2, macOS WKWebView, Linux CEF) next to the web export, with a target for each architecture folder of the Windows (x64, arm64, ia32) and Linux (x64, arm64, arm) exports, and use them as the default desktop build for Construct sources. Electron stays available for sources with no desktop export of their own.

  Remove the Tauri provider and its bundled asset. Workflows that contain a Tauri build no longer plan; switch them to Electron or to the engine's own desktop export.

  Add an Existing build engine that tags a folder you built yourself with its platform and architecture, so Steam and the other destinations accept it.

- [#134](https://github.com/CynToolkit/v2/pull/134) [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f) Thanks [@Armaldio](https://github.com/Armaldio)! - Discord notifications are now a card instead of plain text: green or red with the workflow and version as its title, the run time, one line per delivery (linked when it has a URL, repeated ones grouped) and the error in a code block. The Discord **Message** is optional and is added to the card; targets saved with the old default message show the card alone. A destination with no name is shown by its provider's label instead of its ID.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a macOS x64 (Intel) target to the Electron producer.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Configure ordered release hooks after builds or exports, before publishing a deployment slot, and after a destination publishes. Workflows can hold uploads until all preparation hooks pass.

### Patch Changes

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The Construct preflight now fails the run when it cannot confirm that the selected browser profile is signed in to Construct, instead of letting the export fail later. A profile that Construct treats as a visitor on the free edition ("Not logged in") is no longer taken for a signed-in one: the check warns and the run goes on. The check opens the profile in the same Chromium the export uses, whichever browser it came from, and waits as long as the export does. More Chromium-based browsers are listed (Opera, Opera GX, Vivaldi, Chrome Beta and Canary, Flatpak and Snap installs), and the Construct source explains that the profile is required for plugins and the account is optional.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The Construct source has a **Test** button and a **Reconnect** button next to the browser profile. Test reports what Pipelab sees in the profile the way a run will, as a verdict and chips with tooltips (session, account name, edition, addons, browser, version); a profile that is not signed in is a warning, because the export goes on as a visitor. Reconnect opens the profile's browser on the Construct editor to sign in.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Discord notifications are posted as Pipelab, with its icon, instead of the webhook's default name and avatar.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Build the Electron macOS targets on any host. They used to be skipped on Windows and Linux, but an unsigned macOS package does not need a Mac; signing and notarization still do and are not done by Pipelab.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a hidden Electron (prebuilt) build that downloads a prebuilt Electron package from a GitHub release and makes it the project's own without running Electron Forge: the web app, settings, executable name, icon, version resources and bundle metadata are written into a copy, on any host. Producers can now be marked hidden so the New build list does not offer them.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A Poki destination's **Poki project** is now a searchable list of the games the connected Poki account can open, shown by title. The `$` button still binds it to an environment variable.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Testing a Poki connection now signs in from a window in the app: it shows Poki's sign-in link with Copy and Open buttons, opens it for you, and accepts the address the browser ends on when you paste it. It continues by itself when the browser is on the same computer as Pipelab, and works when the browser is on another device or Pipelab runs on a server with no display. Connection tests can now ask the person something while they run.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse Construct browser profile discovery across source edits. Keep the options visible during checks and refresh them on demand in Source settings.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Steam uploads that run together no longer overwrite each other's build scripts (each writes to its own folder) and take turns on SteamCMD, so a Windows upload can no longer build the Linux depot. An Access Denied or Invalid Parameter from Steam is now named as such. Poki renews its short-lived access token before uploading, which fixes uploads that failed with `ECONNRESET`. The Electron build for macOS ARM64 no longer crashes on Linux and Windows hosts: the app is left unsigned there.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Every run now starts with a "Preflight checks" step, in the run view and the CLI, with each check as a sub-step. It tests every connection the run uses once, with the provider's connection test (the Connections page's Test button), then the destinations, and every other step waits for it. A Steam connection is tested with a real SteamCMD login and fails when Steam rejects the saved session. The Steam preflight no longer checks the App ID or Depot IDs, and Poki's connection test now fails on a missing login like a run does. Testing a connection installs what it needs first (SteamCMD) outside the test's timeout, and the Test button shows the progress with its details in a tooltip.

  A verified connection test now says what it confirmed, such as the account it signed in as, in the Connections dialog and list and in the run's preflight log.

  The Connections list remembers each connection's last verified or failed result across reloads. The state belongs to the exact values tested (stored only as a hash), never expires, and is replaced by the next Test or run preflight of the same values, from the app or the CLI.

  The workflow list shows each workflow's route as overlapping provider icons (source, then destinations, with a count when a provider is used more than once). Hovering an icon shows its name.

  A Poki destination now requires a Poki account Connection, like Steam and itch.io, and shows an error until one is chosen. The run and the preflight use that account's saved login, so the standard Poki CLI login is no longer used without a Connection; each Poki connection has its own login file, keyed by an id generated when the connection is created, and the Test button signs in through the browser when no login is saved, so no terminal is needed (a run's preflight never does). The workflow list also shows each workflow's enabled notification channels after its destinations.

  Adding a connection from a workflow's builds, destinations or notifications now opens the same dialog as the Connections page, with the same Test connection button, and saves only after a test that did not fail.

  A workflow has a Triggers section above its source. Manual is always available; you can add any of: a cron schedule (several allowed), When the source changes (after a quiet time) or When the source declares a new version. A build starts when any of them fires. Automatic builds run on the machine that hosts Pipelab while it runs, with the version the source declares and the Connections saved for the workflow, and never overlap.

  Dates and times in the editor now follow the interface language (French gives 24-hour times, English gives AM/PM), and a new Time format setting lets you force 24-hour or 12-hour. This covers runs, artifacts, workflows, settings, cloud files, the file picker, the account page and the trigger preview.

  The interface language is now Automatic by default and follows the browser or system language (English when it is not translated); choosing a language in Settings still fixes it. The CLI setup wizard offers the same choice.

  Destination, source, build and notification status indicators now follow a real status instead of comparing translated text, so the orange "needs attention" dot shows in every language, not only English.

  A destination whose connection is not chosen on this machine now says "A Steam account connection is required." (same wording as an empty field) instead of the generic "Choose a connection to continue.", and the edit buttons and notification toggle tooltips use consistent wording.

  A connection alias shared by several destinations (two Steam apps on one account) is now flagged on every destination that uses it, not only the first.

  The "matching saved connection / Use this connection" banner under a connection field is gone: the dropdown already lists the account, so it only repeated it.

  A new **Project settings** page in the sidebar, with an **Integrations** tab, lets each project choose, once, a connection for the providers that need one only while you edit. The first is **Steam Publisher**, a new connection type holding a Steamworks publisher Web API key. With it, the Steam destination's **Steam app** and **Depot** fields become lists fed by Steam (all apps of the key's group, then the chosen app's depots) instead of free text, with Test reporting whether Steam accepted the key. Without the connection, or when Steam is unreachable, the fields stay inert with a link to Project settings or a Retry button, and Project settings shows an orange dot while a workflow needs it. The key stays encrypted with the other connection secrets, is only sent by the Pipelab backend to `partner.steam-api.com` in a header, is never used by runs, the CLI or SteamCMD, and the choice is stored with the project on this machine, never in workflow files. Uploads still go through SteamCMD.

- [#133](https://github.com/CynToolkit/v2/pull/133) [`c57b10c`](https://github.com/CynToolkit/v2/commit/c57b10c64c75157e3d1476d1060c7560ccaa4453) Thanks [@Armaldio](https://github.com/Armaldio)! - A Steam upload no longer starts SteamCMD a first time just to check the saved login: the preflight already checks it, and the upload itself reports a lost login. Each upload saves a few seconds, which adds up as the uploads of one SteamCMD install take turns.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A running step can report what it is doing and how far along it is. Steam, itch.io and Construct exports use it: the run page fills the step's status ring and shows only the percentage at the end of its title line (the message is a hover away), a Steam deployment waiting for its turn says so, SteamCMD's repeated upload passes are named, and only the first one fills the ring, so it never goes backwards, and logs keep one line per 10% instead of every redraw. itch.io's progress is now read correctly as a 0-1 fraction. The preflight reports through it too, naming the check and counting the checks done, so it no longer keeps its own 10% rule. A step has one progress, at the top level, and an empty report clears it. The CLI shows the same progress after the step's title. Tasks report it with `context.reportProgress({ message, percent })`, which emits a `step.progress` event.
- Updated dependencies [[`4a0ee9a`](https://github.com/CynToolkit/v2/commit/4a0ee9aa058f5aea5c648f4e9f59c88c61c2ed4d), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543)]:
  - @pipelab/shared@1.0.0-beta.36
  - @pipelab/workflow-runtime@1.0.0-beta.4
  - @pipelab/plugin-core@1.0.0-beta.42

## 1.0.0-beta.3

### Minor Changes

- [#56](https://github.com/CynToolkit/v2/pull/56) [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove backward-compatibility code: the Stable/Beta data import, old settings and project index versions, Release configuration 3.0.0, the legacy build-history shape and `pipelines` directory, deprecated provider aliases, and the `SUPABASE_ANON_KEY` fallback. Builds now read `SUPABASE_PUBLISHABLE_KEY` only.

- [#54](https://github.com/CynToolkit/v2/pull/54) [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646) Thanks [@Armaldio](https://github.com/Armaldio)! - Add notification targets. A workflow can announce a finished run to Discord, Slack or any HTTPS webhook, with a message template, from the app and from the CLI alike. Webhook URLs are saved as connections, delivery is retried and never fails the run, and the existing success and failure switches now apply to every target. Each target chooses its events: a run succeeds, a run fails, or a named destination is deployed or fails. Targets without a choice keep announcing every finished run. A cancelled run never notifies.

### Patch Changes

- [#94](https://github.com/CynToolkit/v2/pull/94) [`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a) Thanks [@Armaldio](https://github.com/Armaldio)! - The editor now builds its provider catalog from a browser-safe `@pipelab/providers/metadata` entry instead of a generated file, so building the editor no longer modifies tracked files. Release definitions are split into catalog descriptors and host-only implementations.

- [#90](https://github.com/CynToolkit/v2/pull/90) [`b2cd97d`](https://github.com/CynToolkit/v2/commit/b2cd97d5cd7f06208cd2b889f5d36fa51b3ed25e) Thanks [@Armaldio](https://github.com/Armaldio)! - Construct exports now launch Chromium with a software WebGL fallback (SwiftShader), so exports no longer fail with "Failed to initialize WebGL" on machines without a usable GPU, such as macOS CI runners and VMs.

- Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.

- [#82](https://github.com/CynToolkit/v2/pull/82) [`1b7134e`](https://github.com/CynToolkit/v2/commit/1b7134ecc2770678611d0cc128da38825ab068f9) Thanks [@Armaldio](https://github.com/Armaldio)! - Update `adm-zip` and force patched versions of transitive dependencies with high or critical security advisories.

- [#69](https://github.com/CynToolkit/v2/pull/69) [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove `any` and unchecked casts across the app. Electron and Tauri workflow inputs are now validated and fall back to their defaults when unset or of the wrong type, provider JSON responses are checked before use, and the IPC and Desktop bridge contracts are typed end to end.

- [#93](https://github.com/CynToolkit/v2/pull/93) [`3b1c287`](https://github.com/CynToolkit/v2/commit/3b1c287146bb532714de92a5759bbf5c5ad2a9a9) Thanks [@Armaldio](https://github.com/Armaldio)! - Electron game builds with the default configuration now install from a bundled lockfile, so they are reproducible and work from the local pnpm cache. Builds that override the Electron version or add custom packages still resolve dependencies fresh.
- Updated dependencies [[`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a), [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6), [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377), [`a0c10dd`](https://github.com/CynToolkit/v2/commit/a0c10ddcbb5440880e0fe92ecf1f36b3cf1aa194), [`4fdf296`](https://github.com/CynToolkit/v2/commit/4fdf2962127f868b1b89e0e9065c79c2c053c826), [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa), [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea), [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f), [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646)]:
  - @pipelab/shared@1.0.0-beta.35
  - @pipelab/workflow-runtime@1.0.0-beta.3
  - @pipelab/plugin-core@1.0.0-beta.41

## 1.0.0-beta.2

### Patch Changes

- 5f3e21a: Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.

## 1.0.0-beta.1

Initial prerelease of the new Pipelab v2 product.
