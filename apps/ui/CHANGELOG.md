# @pipelab/ui

## 2.0.0-beta.51

### Patch Changes

- [#142](https://github.com/CynToolkit/v2/pull/142) [`c3062a6`](https://github.com/CynToolkit/v2/commit/c3062a640be8d1bffc9a4262903ab68c2b8b53f0) Thanks [@Armaldio](https://github.com/Armaldio)! - Make the editor's light and dark themes consistent: neutral page background, theme-aware status colours and unavailable-destination rows, and no project-name eyebrow on Project settings.

- [#144](https://github.com/CynToolkit/v2/pull/144) [`3716a32`](https://github.com/CynToolkit/v2/commit/3716a323a655bf402b6e7bd778c7e8a78539fbb1) Thanks [@Armaldio](https://github.com/Armaldio)! - Password reset now works from Desktop: the emailed link opens the Editor's account page to choose a new password. New passwords chosen through a reset must meet the same strength rules as registration, and the "symbol" rule no longer accepts digits. Recovery and verification links opened in the browser app no longer fail with "link unavailable" after the Supabase client update. The marketing website no longer has any sign-in, verification or reset pages.
- Updated dependencies [[`3716a32`](https://github.com/CynToolkit/v2/commit/3716a323a655bf402b6e7bd778c7e8a78539fbb1)]:
  - @pipelab/shared@1.0.0-beta.38
  - @pipelab/providers@1.0.0-beta.6

## 2.0.0-beta.50

### Minor Changes

- [#140](https://github.com/CynToolkit/v2/pull/140) [`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f) Thanks [@Armaldio](https://github.com/Armaldio)! - An editor served from another origin, such as the hosted editor, can now run your workflows on an agent you approve once, whether the agent is on your computer or on a remote machine. Run `pipelab serve` (behind an HTTPS reverse proxy or tunnel when remote), select **Connect an agent** in the editor's "agent not connected" notice, enter the agent's `http://` or `https://` address and compare the verification code with the one the agent shows. Approve it with `y` in the agent's terminal or `pipelab pair approve`. The browser then reconnects by itself, proving a key it cannot export with a fresh signature each time, so no secret ever crosses the network. `pipelab pair` lists, declines and revokes editors; revoking ends an open connection. `--allowed-origin` names another editor origin and can be repeated. Nothing connects until you ask, and the dialog is translated in every language.

### Patch Changes

- Updated dependencies [[`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f)]:
  - @pipelab/constants@1.0.0-beta.36
  - @pipelab/shared@1.0.0-beta.37
  - @pipelab/providers@1.0.0-beta.5

## 2.0.0-beta.49

### Minor Changes

- [#125](https://github.com/CynToolkit/v2/pull/125) [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868) Thanks [@Armaldio](https://github.com/Armaldio)! - Export Construct projects with Construct's own desktop exports (Windows WebView2, macOS WKWebView, Linux CEF) next to the web export, with a target for each architecture folder of the Windows (x64, arm64, ia32) and Linux (x64, arm64, arm) exports, and use them as the default desktop build for Construct sources. Electron stays available for sources with no desktop export of their own.

  Remove the Tauri provider and its bundled asset. Workflows that contain a Tauri build no longer plan; switch them to Electron or to the engine's own desktop export.

  Add an Existing build engine that tags a folder you built yourself with its platform and architecture, so Steam and the other destinations accept it.

- [#139](https://github.com/CynToolkit/v2/pull/139) [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5) Thanks [@Armaldio](https://github.com/Armaldio)! - Deleting a run, by hand, with `pipelab run delete` or through a retention policy, now deletes its data (steps, logs, output, artifacts and files) but keeps the run in the history as a summary marked "Data deleted", so the run list and the dashboard no longer shrink. Run history is stored as versioned JSON documents read through the shared migrators: a summary per project and one file per run for what it produced. The dashboard statistics period is no longer fixed to 14 days: choose 14, 30, 90 or 365 days, or all time. `pipelab run list` and `run view` report `dataDeleted`.

- [#118](https://github.com/CynToolkit/v2/pull/118) [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c) Thanks [@Armaldio](https://github.com/Armaldio)! - New installs start with no projects. A welcome dialog asks for a first project name and offers a guided tour that walks through creating a first workflow: the app is locked to the highlighted control, each step continues once you do the real action, and leaving asks for confirmation. The tour can be replayed from Help & Support. Afterwards, pages with a hands-on walkthrough (Connections, Builds, a workflow's Configuration destinations, plus short Dashboard and Runs tours) show a small blue dot on their main button; it never opens anything by itself, and a click walks through the real task (add a connection, add a build, add a destination). Walkthroughs can also be started from Help & Support → Tour this page, and the dots are hidden for anyone who declines the tour.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Set default before-deployment hooks on a destination. Each deployment slot can inherit the defaults, use its own hooks, or skip them.

- [#139](https://github.com/CynToolkit/v2/pull/139) [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5) Thanks [@Armaldio](https://github.com/Armaldio)! - Usage and crash reports are now opt-in. Desktop asks once, **Settings → General → Usage and crash reports** changes the answer, and nothing is stored or sent until it is allowed. Click capture and session replay are off, `DO_NOT_TRACK=1` and `PIPELAB_TELEMETRY=0` always turn reporting off, and the command line only reports when allowed (or with `PIPELAB_TELEMETRY=1`) and now sends its event before exiting. A build without a PostHog key no longer fails at startup.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Configure ordered release hooks after builds or exports, before publishing a deployment slot, and after a destination publishes. Workflows can hold uploads until all preparation hooks pass.

- [#134](https://github.com/CynToolkit/v2/pull/134) [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f) Thanks [@Armaldio](https://github.com/Armaldio)! - Ship to some destinations only: `--destination <id>` (or `id:slot`) on `workflow run`, `workflow check` and `--dry-run`, and a **Ship to this destination only** button on each destination card. The planner builds only what the chosen destinations consume, ignores the other destinations' Connections and errors, refuses unknown, disabled or unreachable destinations, and a retry stays inside the original scope.

  Create a share link automatically for every Pipelab Cloud upload and show it in the run detail, in the CLI output after a run, and in `run artifacts`.

### Patch Changes

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show build validation details in the status dot tooltip, consistent with source and destination cards.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show engine logos on build profiles and a ZIP folder icon for Bundle builds.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - A Bundle build can now output a folder as well as a ZIP, and the folder keeps what all its inputs have in common (for example the platform), so a bundle of two macOS builds can be read by Steam. The Builds tab lets you choose the folder each Bundle input goes in, or the bundle root, for example the Intel build in `intel/` next to the Apple Silicon build, which gives Steam a single macOS depot with both. A Bundle with an input this host cannot build is skipped on that host instead of failing the plan, while the plan keeps drawing it, and the deployments that read it, faded, and the Builds tab marks it Unavailable instead of Not used.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Increase contrast in the workflow graph and remove the validation issue list beneath it. Review workflow validation issues in Configuration.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show Connections in a searchable list with a settings dialog, per-connection test results, and a confirmation before deleting a connection.
  Adding and editing a connection use the same settings dialog with full-width fields and inline test feedback.
  The Add connection picker uses the standard accordion styled with the editor’s shared row cards. Every provider expands to show its connection types with icons.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - When the operating system credential store is unavailable, saving a connection with passwords, tokens or API keys now asks for confirmation before storing them unencrypted, instead of doing it silently. Cancelling saves nothing.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The Construct source has a **Test** button and a **Reconnect** button next to the browser profile. Test reports what Pipelab sees in the profile the way a run will, as a verdict and chips with tooltips (session, account name, edition, addons, browser, version); a profile that is not signed in is a warning, because the export goes on as a visitor. Reconnect opens the profile's browser on the Construct editor to sign in.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a hidden Electron (prebuilt) build that downloads a prebuilt Electron package from a GitHub release and makes it the project's own without running Electron Forge: the web app, settings, executable name, icon, version resources and bundle metadata are written into a copy, on any host. Producers can now be marked hidden so the New build list does not offer them.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A Folder deployment now warns, while you edit it, when its subfolder already exists and holds files Pipelab did not create. The run still stops rather than erasing them; the warning says so before you run.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Hide the clear icon on connection selectors when no connection is selected.

- [#119](https://github.com/CynToolkit/v2/pull/119) [`55c888a`](https://github.com/CynToolkit/v2/commit/55c888adc0f2875ebe73d52439b19fd90067eb9a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use a patched DOMPurify version to address a security advisory.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Select the current folder from inside it in the browser file picker and center the empty state in the full file list.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show deployment outputs in the plan graph with the same engine icon and operating system badge as the Configuration tab, name their targets instead of printing ids, and frame destinations that have several deployments, order deployments as configured, show deployments that are not run faded, draw the edges leaving one card as a shared trunk that forks at each deployment, mark the cards that run hooks with a small chip listing their commands, and open the plan faster by preloading its layout engine and reusing the layout when an edit keeps the graph's shape.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A Poki destination's **Poki project** is now a searchable list of the games the connected Poki account can open, shown by title. The `$` button still binds it to an environment variable.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Testing a Poki connection now signs in from a window in the app: it shows Poki's sign-in link with Copy and Open buttons, opens it for you, and accepts the address the browser ends on when you paste it. It continues by itself when the browser is on the same computer as Pipelab, and works when the browser is on another device or Pipelab runs on a server with no display. Connection tests can now ask the person something while they run.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Match Build settings to the editor’s dialog styles and make before-build hooks easier to scan and edit.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Load sidebar page code ahead of the first visit to make switching pages faster.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Preload the Configuration tab when a workflow opens on another tab, reducing the delay on the first switch.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the workflow plan to populate compatible inputs and provider options in Build settings. Opening the dialog uses the results from that plan.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the editor's PrimeVue tabs for workflow navigation, with a bottom active indicator, page-matched colors, and keyboard support.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Applying a workflow's retention policy now reports the space it freed, next to the runs and files removed, as the preview does.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse Construct browser profile discovery across source edits. Keep the options visible during checks and refresh them on demand in Source settings.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse the connected agent's provider catalog across workflow tabs and the New workflow wizard.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The run detail screen is reorganized: a header with the status, start time, duration, step progress and the cancel button, a step list whose spinner no longer drifts, and a log that follows the running step until you pick another. Steps that read alike are told apart by architecture or numbered, and an empty log says whether the step has not started, is running, or produced no output.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A run's failures now sit in one compact panel, a line each, so the logs stay in view. Hook sections in the editor stay closed while empty and show their count, and their variable chips are copied by selecting them.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The run page's Artifacts and Deliveries panels name things instead of showing ids: an artifact says which step made it and its technology, a delivery names the artifact it delivered and the step that made it with its time at the right, and a run records each destination's configured name so deliveries are grouped under it.

  The run page's artifact list and the workflow's Artifacts tab now share one name for an artifact, the step that made it, and the same Open and Download actions.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - The hook editor lists the environment variables each hook stage receives, with their value when it is known. A finished run has a **Run again** button that opens the workflow's release dialog with that run's version. The Preflight checks step now writes each check and what it found to its log, shows one detail per line, and every step in the run's list has an icon.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - In a run's step list, a finished phase shows only its title and duration, and its detail is on hover. Running, skipped and failed phases and warnings still show their text, so a long preflight no longer fills the narrow list.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the same page width, searchable list, row cards, and edit and menu buttons in Connections and Workflows.
  Click anywhere on a row to open it. Row actions have their own click targets.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use inline indicators and skeletons for transient Editor loading. Keep Build settings steady while checking provider fields and compatible inputs.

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
- Updated dependencies [[`4a0ee9a`](https://github.com/CynToolkit/v2/commit/4a0ee9aa058f5aea5c648f4e9f59c88c61c2ed4d), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`c57b10c`](https://github.com/CynToolkit/v2/commit/c57b10c64c75157e3d1476d1060c7560ccaa4453), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543)]:
  - @pipelab/shared@1.0.0-beta.36
  - @pipelab/providers@1.0.0-beta.4

## 2.0.0-beta.48

### Patch Changes

- [#107](https://github.com/CynToolkit/v2/pull/107) [`5a72033`](https://github.com/CynToolkit/v2/commit/5a720337696c492f3f9f86d1c7b5fe5b5e8773c2) Thanks [@Armaldio](https://github.com/Armaldio)! - Fix the workflow Configuration tab rendering blank. The Notifications section crashed while no notification was being edited, which hid the source, destinations and notifications.

- [#105](https://github.com/CynToolkit/v2/pull/105) [`2d29b37`](https://github.com/CynToolkit/v2/commit/2d29b3771f7a382ee04dc746e567aab50a49b155) Thanks [@Armaldio](https://github.com/Armaldio)! - Add `--release-version` and `--release-notes` to workflow runs, remember the last release version in the editor, and include both version and notes in Steam build descriptions.

- [#105](https://github.com/CynToolkit/v2/pull/105) [`2d29b37`](https://github.com/CynToolkit/v2/commit/2d29b3771f7a382ee04dc746e567aab50a49b155) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a per-workflow setting to prefill the release version from the project source (Godot, Construct), and prompt for the release version and notes in the CLI when they are not provided.

- [#115](https://github.com/CynToolkit/v2/pull/115) [`9fe86c3`](https://github.com/CynToolkit/v2/commit/9fe86c3cc3bf1eb4d734c97fc4157e269b07a3ac) Thanks [@Armaldio](https://github.com/Armaldio)! - A workflow without an enabled destination can no longer be shipped. It previously ran and reported success without delivering anything. The editor now shows a blocker that leads to Configuration, and `pipelab workflow run`, including with `--dry-run`, refuses the workflow with the same message.

## 2.0.0-beta.47

### Patch Changes

- [#103](https://github.com/CynToolkit/v2/pull/103) [`7ecb013`](https://github.com/CynToolkit/v2/commit/7ecb01311d9c05dc3a9d82dbcaedf7af6862a196) Thanks [@Armaldio](https://github.com/Armaldio)! - Pipelab can now check for and install updates even when its background server fails to start or keeps crashing. The error dialog offers "Check for updates", so a newer version that fixes the problem can be installed without the app working first. The dashboard no longer shows raw technical errors when projects cannot be loaded; the details stay in the terminal log.

  An unreadable project index or connections file (old format or corrupt file) is now backed up next to the original as `<file>.invalid-<timestamp>` and replaced by a default, so Pipelab keeps working as if nothing was saved.

## 2.0.0-beta.46

No changes in this release.

## 2.0.0-beta.45

No changes in this release.

## 2.0.0-beta.44

No changes in this release.

## 2.0.0-beta.43

### Minor Changes

- [#56](https://github.com/CynToolkit/v2/pull/56) [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove backward-compatibility code: the Stable/Beta data import, old settings and project index versions, Release configuration 3.0.0, the legacy build-history shape and `pipelines` directory, deprecated provider aliases, and the `SUPABASE_ANON_KEY` fallback. Builds now read `SUPABASE_PUBLISHABLE_KEY` only.

- [#54](https://github.com/CynToolkit/v2/pull/54) [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646) Thanks [@Armaldio](https://github.com/Armaldio)! - Add notification targets. A workflow can announce a finished run to Discord, Slack or any HTTPS webhook, with a message template, from the app and from the CLI alike. Webhook URLs are saved as connections, delivery is retried and never fails the run, and the existing success and failure switches now apply to every target. Each target chooses its events: a run succeeds, a run fails, or a named destination is deployed or fails. Targets without a choice keep announcing every finished run. A cancelled run never notifies.

### Patch Changes

- [#94](https://github.com/CynToolkit/v2/pull/94) [`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a) Thanks [@Armaldio](https://github.com/Armaldio)! - The editor now builds its provider catalog from a browser-safe `@pipelab/providers/metadata` entry instead of a generated file, so building the editor no longer modifies tracked files. Release definitions are split into catalog descriptors and host-only implementations.

- [#55](https://github.com/CynToolkit/v2/pull/55) [`dd2460c`](https://github.com/CynToolkit/v2/commit/dd2460c324fbb4be61db41d6a7a3048560cb3488) Thanks [@Armaldio](https://github.com/Armaldio)! - Align Editor controls, focus indicators, surfaces, and run status colors across light and dark themes. Improve keyboard navigation in Settings and Connections, and keep run history and logs readable in narrow windows.

- [#89](https://github.com/CynToolkit/v2/pull/89) [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6) Thanks [@Armaldio](https://github.com/Armaldio)! - The Cache and Temp folder buttons in Settings now open the folders in the file manager through a dedicated Desktop action. `pipelab workflow run` now exits nonzero by default when a deployment fails (`--fail-on-error` is still accepted; use `--no-fail-on-error` to opt out), and `pipelab setup` reports authentication and integration choices that are not implemented instead of claiming success, exiting with status 1.

- [#67](https://github.com/CynToolkit/v2/pull/67) [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377) Thanks [@Armaldio](https://github.com/Armaldio)! - The Desktop server now requires a per-launch token on its loopback WebSocket, so other local processes and users can no longer connect and run workflows. A configured token is enforced on loopback binds for `serve` too. The unused `/media-file/` route, which could read any local file path, and the `transformUrl` helper were removed; provider icons are already inline data URIs.

- [#78](https://github.com/CynToolkit/v2/pull/78) [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa) Thanks [@Armaldio](https://github.com/Armaldio)! - Encrypt Desktop Cloud sessions with a key in the operating system credential store. When the store is unavailable, ask before saving the session without encryption. Keep session tokens out of sign-in responses and WebSocket logs. Sign-out in the editor ends the current session and reports failures.

- [#91](https://github.com/CynToolkit/v2/pull/91) [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4) Thanks [@Armaldio](https://github.com/Armaldio)! - Encrypt saved integration credentials at rest with a key in the operating system credential store, shared by Desktop and the CLI, and migrate existing plaintext connections. The bundled Editor is now served with an enforced Content-Security-Policy.

- [#69](https://github.com/CynToolkit/v2/pull/69) [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove `any` and unchecked casts across the app. Electron and Tauri workflow inputs are now validated and fall back to their defaults when unset or of the wrong type, provider JSON responses are checked before use, and the IPC and Desktop bridge contracts are typed end to end.

- [#91](https://github.com/CynToolkit/v2/pull/91) [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove the unused QuickJS runtime and its helpers from the shared package, and tighten the Editor Content-Security-Policy so it no longer allows WebAssembly compilation.

- [#71](https://github.com/CynToolkit/v2/pull/71) [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove more unchecked type assertions. The editor now validates what Electron returns for native dialogs, migrators require a `defaultValue`, and `runWorkflow` requires `services` whenever its tasks need them.

- [#77](https://github.com/CynToolkit/v2/pull/77) [`928655c`](https://github.com/CynToolkit/v2/commit/928655c918098c47810bfc7a250ef1f626eef080) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a Stable and Beta update channel picker in Desktop settings. Automatic updates follow the installed channel, and switching channels requires a newer release.
- Updated dependencies [[`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a), [`b2cd97d`](https://github.com/CynToolkit/v2/commit/b2cd97d5cd7f06208cd2b889f5d36fa51b3ed25e), [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6), [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377), [`a0c10dd`](https://github.com/CynToolkit/v2/commit/a0c10ddcbb5440880e0fe92ecf1f36b3cf1aa194), [`4fdf296`](https://github.com/CynToolkit/v2/commit/4fdf2962127f868b1b89e0e9065c79c2c053c826), [`1b7134e`](https://github.com/CynToolkit/v2/commit/1b7134ecc2770678611d0cc128da38825ab068f9), [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa), [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea), [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f), [`3b1c287`](https://github.com/CynToolkit/v2/commit/3b1c287146bb532714de92a5759bbf5c5ad2a9a9), [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646)]:
  - @pipelab/providers@1.0.0-beta.3
  - @pipelab/shared@1.0.0-beta.35

## 2.0.0-beta.42

## 2.0.0-beta.41

## 2.0.0-beta.40

## 2.0.0-beta.39

Initial prerelease of the new Pipelab v2 product.
