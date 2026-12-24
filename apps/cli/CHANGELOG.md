# @pipelab/cli

## 2.0.0-beta.51

### Patch Changes

- Updated dependencies [[`3716a32`](https://github.com/CynToolkit/v2/commit/3716a323a655bf402b6e7bd778c7e8a78539fbb1)]:
  - @pipelab/core-node@1.0.0-beta.47
  - @pipelab/shared@1.0.0-beta.38
  - @pipelab/providers@1.0.0-beta.6

## 2.0.0-beta.50

### Minor Changes

- [#140](https://github.com/CynToolkit/v2/pull/140) [`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f) Thanks [@Armaldio](https://github.com/Armaldio)! - An editor served from another origin, such as the hosted editor, can now run your workflows on an agent you approve once, whether the agent is on your computer or on a remote machine. Run `pipelab serve` (behind an HTTPS reverse proxy or tunnel when remote), select **Connect an agent** in the editor's "agent not connected" notice, enter the agent's `http://` or `https://` address and compare the verification code with the one the agent shows. Approve it with `y` in the agent's terminal or `pipelab pair approve`. The browser then reconnects by itself, proving a key it cannot export with a fresh signature each time, so no secret ever crosses the network. `pipelab pair` lists, declines and revokes editors; revoking ends an open connection. `--allowed-origin` names another editor origin and can be repeated. Nothing connects until you ask, and the dialog is translated in every language.

### Patch Changes

- Updated dependencies [[`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f)]:
  - @pipelab/constants@1.0.0-beta.36
  - @pipelab/core-node@1.0.0-beta.46
  - @pipelab/shared@1.0.0-beta.37
  - @pipelab/providers@1.0.0-beta.5

## 2.0.0-beta.49

### Minor Changes

- [#117](https://github.com/CynToolkit/v2/pull/117) [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9) Thanks [@Armaldio](https://github.com/Armaldio)! - Add run listing, inspection, live watch, cancellation, artifact retrieval, and retries. Add structured JSON output, non-interactive execution, workflow inspection, and destination readiness checks.

- [#125](https://github.com/CynToolkit/v2/pull/125) [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868) Thanks [@Armaldio](https://github.com/Armaldio)! - Export Construct projects with Construct's own desktop exports (Windows WebView2, macOS WKWebView, Linux CEF) next to the web export, with a target for each architecture folder of the Windows (x64, arm64, ia32) and Linux (x64, arm64, arm) exports, and use them as the default desktop build for Construct sources. Electron stays available for sources with no desktop export of their own.

  Remove the Tauri provider and its bundled asset. Workflows that contain a Tauri build no longer plan; switch them to Electron or to the engine's own desktop export.

  Add an Existing build engine that tags a folder you built yourself with its platform and architecture, so Steam and the other destinations accept it.

- [#139](https://github.com/CynToolkit/v2/pull/139) [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5) Thanks [@Armaldio](https://github.com/Armaldio)! - Deleting a run, by hand, with `pipelab run delete` or through a retention policy, now deletes its data (steps, logs, output, artifacts and files) but keeps the run in the history as a summary marked "Data deleted", so the run list and the dashboard no longer shrink. Run history is stored as versioned JSON documents read through the shared migrators: a summary per project and one file per run for what it produced. The dashboard statistics period is no longer fixed to 14 days: choose 14, 30, 90 or 365 days, or all time. `pipelab run list` and `run view` report `dataDeleted`.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Set default before-deployment hooks on a destination. Each deployment slot can inherit the defaults, use its own hooks, or skip them.

- [#139](https://github.com/CynToolkit/v2/pull/139) [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5) Thanks [@Armaldio](https://github.com/Armaldio)! - Usage and crash reports are now opt-in. Desktop asks once, **Settings → General → Usage and crash reports** changes the answer, and nothing is stored or sent until it is allowed. Click capture and session replay are off, `DO_NOT_TRACK=1` and `PIPELAB_TELEMETRY=0` always turn reporting off, and the command line only reports when allowed (or with `PIPELAB_TELEMETRY=1`) and now sends its event before exiting. A build without a PostHog key no longer fails at startup.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Configure ordered release hooks after builds or exports, before publishing a deployment slot, and after a destination publishes. Workflows can hold uploads until all preparation hooks pass.

- [#134](https://github.com/CynToolkit/v2/pull/134) [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f) Thanks [@Armaldio](https://github.com/Armaldio)! - Ship to some destinations only: `--destination <id>` (or `id:slot`) on `workflow run`, `workflow check` and `--dry-run`, and a **Ship to this destination only** button on each destination card. The planner builds only what the chosen destinations consume, ignores the other destinations' Connections and errors, refuses unknown, disabled or unreachable destinations, and a retry stays inside the original scope.

  Create a share link automatically for every Pipelab Cloud upload and show it in the run detail, in the CLI output after a run, and in `run artifacts`.

### Patch Changes

- [#119](https://github.com/CynToolkit/v2/pull/119) [`55c888a`](https://github.com/CynToolkit/v2/commit/55c888adc0f2875ebe73d52439b19fd90067eb9a) Thanks [@Armaldio](https://github.com/Armaldio)! - Omit the Cloud configuration startup warning from machine-readable CLI commands.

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

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A running step can report what it is doing and how far along it is. Steam, itch.io and Construct exports use it: the run page fills the step's status ring and shows only the percentage at the end of its title line (the message is a hover away), a Steam deployment waiting for its turn says so, SteamCMD's repeated upload passes are named, and only the first one fills the ring, so it never goes backwards, and logs keep one line per 10% instead of every redraw. itch.io's progress is now read correctly as a 0-1 fraction. The preflight reports through it too, naming the check and counting the checks done, so it no longer keeps its own 10% rule. A step has one progress, at the top level, and an empty report clears it. The CLI shows the same progress after the step's title. Tasks report it with `context.reportProgress({ message, percent })`, which emits a `step.progress` event.

- [#119](https://github.com/CynToolkit/v2/pull/119) [`55c888a`](https://github.com/CynToolkit/v2/commit/55c888adc0f2875ebe73d52439b19fd90067eb9a) Thanks [@Armaldio](https://github.com/Armaldio)! - Improve terminal output with colored statuses, aligned tables, and human-readable workflow watch progress. Make newly generated run IDs usable as CLI arguments without escaping a leading hyphen.

- [#119](https://github.com/CynToolkit/v2/pull/119) [`55c888a`](https://github.com/CynToolkit/v2/commit/55c888adc0f2875ebe73d52439b19fd90067eb9a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show Node.js and pnpm setup progress during foreground workflow runs and record interrupted runs before exiting.
- Updated dependencies [[`4a0ee9a`](https://github.com/CynToolkit/v2/commit/4a0ee9aa058f5aea5c648f4e9f59c88c61c2ed4d), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`c57b10c`](https://github.com/CynToolkit/v2/commit/c57b10c64c75157e3d1476d1060c7560ccaa4453), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543)]:
  - @pipelab/core-node@1.0.0-beta.45
  - @pipelab/shared@1.0.0-beta.36
  - @pipelab/providers@1.0.0-beta.4
  - @pipelab/workflow-runtime@1.0.0-beta.4

## 2.0.0-beta.48

### Patch Changes

- [#105](https://github.com/CynToolkit/v2/pull/105) [`2d29b37`](https://github.com/CynToolkit/v2/commit/2d29b3771f7a382ee04dc746e567aab50a49b155) Thanks [@Armaldio](https://github.com/Armaldio)! - Add `--release-version` and `--release-notes` to workflow runs, remember the last release version in the editor, and include both version and notes in Steam build descriptions.

- [#105](https://github.com/CynToolkit/v2/pull/105) [`2d29b37`](https://github.com/CynToolkit/v2/commit/2d29b3771f7a382ee04dc746e567aab50a49b155) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a per-workflow setting to prefill the release version from the project source (Godot, Construct), and prompt for the release version and notes in the CLI when they are not provided.

- [#115](https://github.com/CynToolkit/v2/pull/115) [`9fe86c3`](https://github.com/CynToolkit/v2/commit/9fe86c3cc3bf1eb4d734c97fc4157e269b07a3ac) Thanks [@Armaldio](https://github.com/Armaldio)! - A workflow without an enabled destination can no longer be shipped. It previously ran and reported success without delivering anything. The editor now shows a blocker that leads to Configuration, and `pipelab workflow run`, including with `--dry-run`, refuses the workflow with the same message.

## 2.0.0-beta.47

### Patch Changes

- Updated dependencies [[`7ecb013`](https://github.com/CynToolkit/v2/commit/7ecb01311d9c05dc3a9d82dbcaedf7af6862a196)]:
  - @pipelab/core-node@1.0.0-beta.44

## 2.0.0-beta.46

No changes in this release.

## 2.0.0-beta.45

### Patch Changes

- Updated dependencies [[`db964d1`](https://github.com/CynToolkit/v2/commit/db964d1d00f7a33b1b893093654111c7ae894a45)]:
  - @pipelab/core-node@1.0.0-beta.43

## 2.0.0-beta.44

No changes in this release.

## 2.0.0-beta.43

### Minor Changes

- [#54](https://github.com/CynToolkit/v2/pull/54) [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646) Thanks [@Armaldio](https://github.com/Armaldio)! - Add notification targets. A workflow can announce a finished run to Discord, Slack or any HTTPS webhook, with a message template, from the app and from the CLI alike. Webhook URLs are saved as connections, delivery is retried and never fails the run, and the existing success and failure switches now apply to every target. Each target chooses its events: a run succeeds, a run fails, or a named destination is deployed or fails. Targets without a choice keep announcing every finished run. A cancelled run never notifies.

### Patch Changes

- [#14](https://github.com/CynToolkit/v2/pull/14) [`bf48035`](https://github.com/CynToolkit/v2/commit/bf480357cba3c3e4779a450af0794c914fca8cf2) Thanks [@Armaldio](https://github.com/Armaldio)! - Show the changeset entries, formatted with pull request and author links, as the GitHub release notes.

- [#89](https://github.com/CynToolkit/v2/pull/89) [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6) Thanks [@Armaldio](https://github.com/Armaldio)! - The Cache and Temp folder buttons in Settings now open the folders in the file manager through a dedicated Desktop action. `pipelab workflow run` now exits nonzero by default when a deployment fails (`--fail-on-error` is still accepted; use `--no-fail-on-error` to opt out), and `pipelab setup` reports authentication and integration choices that are not implemented instead of claiming success, exiting with status 1.

- Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.

- [#78](https://github.com/CynToolkit/v2/pull/78) [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa) Thanks [@Armaldio](https://github.com/Armaldio)! - Encrypt Desktop Cloud sessions with a key in the operating system credential store. When the store is unavailable, ask before saving the session without encryption. Keep session tokens out of sign-in responses and WebSocket logs. Sign-out in the editor ends the current session and reports failures.

- [#80](https://github.com/CynToolkit/v2/pull/80) [`263196d`](https://github.com/CynToolkit/v2/commit/263196d47b0e991fe795e689b9e2c245b1028ec8) Thanks [@Armaldio](https://github.com/Armaldio)! - CLI usage telemetry now reports only the command name, never its arguments. Desktop restricts privileged IPC calls and renderer navigation to its own local origin, opens only http and https links in the system browser, and removes the unused `media://` file protocol.

- [#65](https://github.com/CynToolkit/v2/pull/65) [`d08a0a1`](https://github.com/CynToolkit/v2/commit/d08a0a18176a474dc75c7642f8040e73b69bee76) Thanks [@Armaldio](https://github.com/Armaldio)! - Desktop now bundles the CLI server (`@pipelab/cli/serve`) and runs it as a supervised child process instead of spawning the separate CLI executable. If the server crashes, Desktop kills everything it started, restarts it, and reloads the window instead of closing. Quitting cancels in-flight workflow runs. An installed Desktop app can run any CLI command, including `serve`, without a separate install with `Pipelab cli <command and options>`.

- Release the desktop app and standalone CLI together under one Pipelab version.
- Updated dependencies [[`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a), [`b2cd97d`](https://github.com/CynToolkit/v2/commit/b2cd97d5cd7f06208cd2b889f5d36fa51b3ed25e), [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6), [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377), [`a0c10dd`](https://github.com/CynToolkit/v2/commit/a0c10ddcbb5440880e0fe92ecf1f36b3cf1aa194), [`4fdf296`](https://github.com/CynToolkit/v2/commit/4fdf2962127f868b1b89e0e9065c79c2c053c826), [`1b7134e`](https://github.com/CynToolkit/v2/commit/1b7134ecc2770678611d0cc128da38825ab068f9), [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea), [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f), [`3b1c287`](https://github.com/CynToolkit/v2/commit/3b1c287146bb532714de92a5759bbf5c5ad2a9a9), [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646), [`d08a0a1`](https://github.com/CynToolkit/v2/commit/d08a0a18176a474dc75c7642f8040e73b69bee76)]:
  - @pipelab/providers@1.0.0-beta.3
  - @pipelab/shared@1.0.0-beta.35
  - @pipelab/core-node@1.0.0-beta.42
  - @pipelab/workflow-runtime@1.0.0-beta.3

## 2.0.0-beta.42

### Patch Changes

- Updated dependencies [a08ba12]
  - @pipelab/core-node@1.0.0-beta.41

## 2.0.0-beta.41

### Patch Changes

- 5f3e21a: Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.
- Updated dependencies [5f3e21a]
  - @pipelab/providers@1.0.0-beta.2
  - @pipelab/core-node@1.0.0-beta.40

## 2.0.0-beta.40

### Patch Changes

- f08134e: Release the desktop app and standalone CLI together under one Pipelab version.

## 2.0.0-beta.39

Initial prerelease of the new Pipelab v2 product.
