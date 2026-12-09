# @pipelab/ui

## 2.0.0-beta.49

### Minor Changes

- [#118](https://github.com/CynToolkit/v2/pull/118) [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c) Thanks [@Armaldio](https://github.com/Armaldio)! - New installs start with no projects. A welcome dialog asks for a first project name and offers a guided tour that walks through creating a first workflow: the app is locked to the highlighted control, each step continues once you do the real action, and leaving asks for confirmation. The tour can be replayed from Help & Support. Afterwards, pages with a hands-on walkthrough (Connections, Builds, a workflow's Configuration destinations, plus short Dashboard and Runs tours) show a small blue dot on their main button; it never opens anything by itself, and a click walks through the real task (add a connection, add a build, add a destination). Walkthroughs can also be started from Help & Support → Tour this page, and the dots are hidden for anyone who declines the tour.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Set default before-deployment hooks on a destination. Each deployment slot can inherit the defaults, use its own hooks, or skip them.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Configure ordered release hooks after builds or exports, before publishing a deployment slot, and after a destination publishes. Workflows can hold uploads until all preparation hooks pass.

### Patch Changes

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show build validation details in the status dot tooltip, consistent with source and destination cards.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show engine logos on build profiles and a ZIP folder icon for Bundle builds.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - A Bundle build can now output a folder as well as a ZIP, and the folder keeps what all its inputs have in common (for example the platform), so a bundle of two macOS builds can be read by Steam. The Builds tab lets you choose the folder each Bundle input goes in, or the bundle root, for example the Intel build in `intel/` next to the Apple Silicon build, which gives Steam a single macOS depot with both. A Bundle with an input this host cannot build is skipped on that host instead of failing the plan, while the plan keeps drawing it, and the deployments that read it, faded, and the Builds tab marks it Unavailable instead of Not used.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Increase contrast in the workflow graph and remove the validation issue list beneath it. Review workflow validation issues in Configuration.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show Connections in a searchable list with a settings dialog, per-connection test results, and a confirmation before deleting a connection.
  Adding and editing a connection use the same settings dialog with full-width fields and inline test feedback.
  The Add connection picker uses the standard accordion styled with the editor’s shared row cards. Every provider expands to show its connection types with icons.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Add a hidden Electron (prebuilt) build that downloads a prebuilt Electron package from a GitHub release and makes it the project's own without running Electron Forge: the web app, settings, executable name, icon, version resources and bundle metadata are written into a copy, on any host. Producers can now be marked hidden so the New build list does not offer them.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Hide the clear icon on connection selectors when no connection is selected.

- [#119](https://github.com/CynToolkit/v2/pull/119) [`55c888a`](https://github.com/CynToolkit/v2/commit/55c888adc0f2875ebe73d52439b19fd90067eb9a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use a patched DOMPurify version to address a security advisory.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Select the current folder from inside it in the browser file picker and center the empty state in the full file list.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Show deployment outputs in the plan graph with the same engine icon and operating system badge as the Configuration tab, name their targets instead of printing ids, and frame destinations that have several deployments, order deployments as configured, show deployments that are not run faded, draw the edges leaving one card as a shared trunk that forks at each deployment, mark the cards that run hooks with a small chip listing their commands, and open the plan faster by preloading its layout engine and reusing the layout when an edit keeps the graph's shape.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Match Build settings to the editor’s dialog styles and make before-build hooks easier to scan and edit.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Load sidebar page code ahead of the first visit to make switching pages faster.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Preload the Configuration tab when a workflow opens on another tab, reducing the delay on the first switch.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the workflow plan to populate compatible inputs and provider options in Build settings. Opening the dialog uses the results from that plan.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the editor's PrimeVue tabs for workflow navigation, with a bottom active indicator, page-matched colors, and keyboard support.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse Construct browser profile discovery across source edits. Keep the options visible during checks and refresh them on demand in Source settings.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse the connected agent's provider catalog across workflow tabs and the New workflow wizard.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the same page width, searchable list, row cards, and edit and menu buttons in Connections and Workflows.
  Click anywhere on a row to open it. Row actions have their own click targets.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use inline indicators and skeletons for transient Editor loading. Keep Build settings steady while checking provider fields and compatible inputs.
- Updated dependencies [[`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a)]:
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
