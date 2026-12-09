# @pipelab/core-node

## 1.0.0-beta.45

### Minor Changes

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Configure ordered release hooks after builds or exports, before publishing a deployment slot, and after a destination publishes. Workflows can hold uploads until all preparation hooks pass.

### Patch Changes

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - A Bundle build can now output a folder as well as a ZIP, and the folder keeps what all its inputs have in common (for example the platform), so a bundle of two macOS builds can be read by Steam. The Builds tab lets you choose the folder each Bundle input goes in, or the bundle root, for example the Intel build in `intel/` next to the Apple Silicon build, which gives Steam a single macOS depot with both. A Bundle with an input this host cannot build is skipped on that host instead of failing the plan, while the plan keeps drawing it, and the deployments that read it, faded, and the Builds tab marks it Unavailable instead of Not used.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Use the workflow plan to populate compatible inputs and provider options in Build settings. Opening the dialog uses the results from that plan.

- [#124](https://github.com/CynToolkit/v2/pull/124) [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a) Thanks [@Armaldio](https://github.com/Armaldio)! - Reuse Construct browser profile discovery across source edits. Keep the options visible during checks and refresh them on demand in Source settings.

- [#117](https://github.com/CynToolkit/v2/pull/117) [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9) Thanks [@Armaldio](https://github.com/Armaldio)! - Update the archive extraction dependency to address security advisories.
- Updated dependencies [[`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9)]:
  - @pipelab/shared@1.0.0-beta.36
  - @pipelab/providers@1.0.0-beta.4
  - @pipelab/plugin-core@1.0.0-beta.42

## 1.0.0-beta.44

### Patch Changes

- [#103](https://github.com/CynToolkit/v2/pull/103) [`7ecb013`](https://github.com/CynToolkit/v2/commit/7ecb01311d9c05dc3a9d82dbcaedf7af6862a196) Thanks [@Armaldio](https://github.com/Armaldio)! - Pipelab can now check for and install updates even when its background server fails to start or keeps crashing. The error dialog offers "Check for updates", so a newer version that fixes the problem can be installed without the app working first. The dashboard no longer shows raw technical errors when projects cannot be loaded; the details stay in the terminal log.

  An unreadable project index or connections file (old format or corrupt file) is now backed up next to the original as `<file>.invalid-<timestamp>` and replaced by a default, so Pipelab keeps working as if nothing was saved.

## 1.0.0-beta.43

### Patch Changes

- [#99](https://github.com/CynToolkit/v2/pull/99) [`db964d1`](https://github.com/CynToolkit/v2/commit/db964d1d00f7a33b1b893093654111c7ae894a45) Thanks [@Armaldio](https://github.com/Armaldio)! - Desktop no longer fails to start when the background server hits an error right after launch. An unreadable saved sign-in now signs you out instead of crashing the server, stray background errors no longer stop the server, and Desktop waits for a restarted server before loading the UI. Startup errors now explain what failed and what to do.

## 1.0.0-beta.42

### Minor Changes

- [#56](https://github.com/CynToolkit/v2/pull/56) [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove backward-compatibility code: the Stable/Beta data import, old settings and project index versions, Release configuration 3.0.0, the legacy build-history shape and `pipelines` directory, deprecated provider aliases, and the `SUPABASE_ANON_KEY` fallback. Builds now read `SUPABASE_PUBLISHABLE_KEY` only.

- [#54](https://github.com/CynToolkit/v2/pull/54) [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646) Thanks [@Armaldio](https://github.com/Armaldio)! - Add notification targets. A workflow can announce a finished run to Discord, Slack or any HTTPS webhook, with a message template, from the app and from the CLI alike. Webhook URLs are saved as connections, delivery is retried and never fails the run, and the existing success and failure switches now apply to every target. Each target chooses its events: a run succeeds, a run fails, or a named destination is deployed or fails. Targets without a choice keep announcing every finished run. A cancelled run never notifies.

### Patch Changes

- [#94](https://github.com/CynToolkit/v2/pull/94) [`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a) Thanks [@Armaldio](https://github.com/Armaldio)! - The editor now builds its provider catalog from a browser-safe `@pipelab/providers/metadata` entry instead of a generated file, so building the editor no longer modifies tracked files. Release definitions are split into catalog descriptors and host-only implementations.

- An invalid build history file no longer blocks startup: it is moved aside as `*.history.json.invalid-<timestamp>` and an error naming the file is logged, so that project starts with an empty history. When the background server exits during Desktop startup, the startup error now shows its last output instead of a generic ERR_FAILED.

- Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.

- [#67](https://github.com/CynToolkit/v2/pull/67) [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377) Thanks [@Armaldio](https://github.com/Armaldio)! - The Desktop server now requires a per-launch token on its loopback WebSocket, so other local processes and users can no longer connect and run workflows. A configured token is enforced on loopback binds for `serve` too. The unused `/media-file/` route, which could read any local file path, and the `transformUrl` helper were removed; provider icons are already inline data URIs.

- [#78](https://github.com/CynToolkit/v2/pull/78) [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa) Thanks [@Armaldio](https://github.com/Armaldio)! - Encrypt Desktop Cloud sessions with a key in the operating system credential store. When the store is unavailable, ask before saving the session without encryption. Keep session tokens out of sign-in responses and WebSocket logs. Sign-out in the editor ends the current session and reports failures.

- [#91](https://github.com/CynToolkit/v2/pull/91) [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4) Thanks [@Armaldio](https://github.com/Armaldio)! - Encrypt saved integration credentials at rest with a key in the operating system credential store, shared by Desktop and the CLI, and migrate existing plaintext connections. The bundled Editor is now served with an enforced Content-Security-Policy.

- [#69](https://github.com/CynToolkit/v2/pull/69) [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove `any` and unchecked casts across the app. Electron and Tauri workflow inputs are now validated and fall back to their defaults when unset or of the wrong type, provider JSON responses are checked before use, and the IPC and Desktop bridge contracts are typed end to end.

- [#91](https://github.com/CynToolkit/v2/pull/91) [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove the unused QuickJS runtime and its helpers from the shared package, and tighten the Editor Content-Security-Policy so it no longer allows WebAssembly compilation.

- [#65](https://github.com/CynToolkit/v2/pull/65) [`d08a0a1`](https://github.com/CynToolkit/v2/commit/d08a0a18176a474dc75c7642f8040e73b69bee76) Thanks [@Armaldio](https://github.com/Armaldio)! - Desktop now bundles the CLI server (`@pipelab/cli/serve`) and runs it as a supervised child process instead of spawning the separate CLI executable. If the server crashes, Desktop kills everything it started, restarts it, and reloads the window instead of closing. Quitting cancels in-flight workflow runs. An installed Desktop app can run any CLI command, including `serve`, without a separate install with `Pipelab cli <command and options>`.
- Updated dependencies [[`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a), [`b2cd97d`](https://github.com/CynToolkit/v2/commit/b2cd97d5cd7f06208cd2b889f5d36fa51b3ed25e), [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6), [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377), [`a0c10dd`](https://github.com/CynToolkit/v2/commit/a0c10ddcbb5440880e0fe92ecf1f36b3cf1aa194), [`4fdf296`](https://github.com/CynToolkit/v2/commit/4fdf2962127f868b1b89e0e9065c79c2c053c826), [`1b7134e`](https://github.com/CynToolkit/v2/commit/1b7134ecc2770678611d0cc128da38825ab068f9), [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa), [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea), [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f), [`3b1c287`](https://github.com/CynToolkit/v2/commit/3b1c287146bb532714de92a5759bbf5c5ad2a9a9), [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646)]:
  - @pipelab/providers@1.0.0-beta.3
  - @pipelab/shared@1.0.0-beta.35
  - @pipelab/workflow-runtime@1.0.0-beta.3
  - @pipelab/plugin-core@1.0.0-beta.41

## 1.0.0-beta.41

### Patch Changes

- a08ba12: An invalid build history file no longer blocks startup: it is moved aside as `*.history.json.invalid-<timestamp>` and an error naming the file is logged, so that project starts with an empty history. When the background server exits during Desktop startup, the startup error now shows its last output instead of a generic ERR_FAILED.

## 1.0.0-beta.40

### Patch Changes

- 5f3e21a: Load Construct's cached Playwright runtime on demand instead of requiring it at application startup. Download automation tools only when inspecting a browser profile or exporting a Construct project.
- Updated dependencies [5f3e21a]
  - @pipelab/providers@1.0.0-beta.2

## 1.0.0-beta.39

Initial prerelease of the new Pipelab v2 product.
