# @pipelab/workflow-runtime

## 1.0.0-beta.4

### Minor Changes

- [#134](https://github.com/CynToolkit/v2/pull/134) [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f) Thanks [@Armaldio](https://github.com/Armaldio)! - Ship to some destinations only: `--destination <id>` (or `id:slot`) on `workflow run`, `workflow check` and `--dry-run`, and a **Ship to this destination only** button on each destination card. The planner builds only what the chosen destinations consume, ignores the other destinations' Connections and errors, refuses unknown, disabled or unreachable destinations, and a retry stays inside the original scope.

  Create a share link automatically for every Pipelab Cloud upload and show it in the run detail, in the CLI output after a run, and in `run artifacts`.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A running step can report what it is doing and how far along it is. Steam, itch.io and Construct exports use it: the run page fills the step's status ring and shows only the percentage at the end of its title line (the message is a hover away), a Steam deployment waiting for its turn says so, SteamCMD's repeated upload passes are named, and only the first one fills the ring, so it never goes backwards, and logs keep one line per 10% instead of every redraw. itch.io's progress is now read correctly as a 0-1 fraction. The preflight reports through it too, naming the check and counting the checks done, so it no longer keeps its own 10% rule. A step has one progress, at the top level, and an empty report clears it. The CLI shows the same progress after the step's title. Tasks report it with `context.reportProgress({ message, percent })`, which emits a `step.progress` event.

### Patch Changes

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - Copying a folder keeps its symlinks as they are. A macOS app copied into a bundle no longer ends up with framework links pointing at the build folder, which made the bundle's hooks fail and the app unusable once moved.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A Folder deployment now warns, while you edit it, when its subfolder already exists and holds files Pipelab did not create. The run still stops rather than erasing them; the warning says so before you run.

## 1.0.0-beta.3

### Patch Changes

- [#71](https://github.com/CynToolkit/v2/pull/71) [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f) Thanks [@Armaldio](https://github.com/Armaldio)! - Remove more unchecked type assertions. The editor now validates what Electron returns for native dialogs, migrators require a `defaultValue`, and `runWorkflow` requires `services` whenever its tasks need them.

## 1.0.0-beta.2

Initial prerelease of the new Pipelab v2 product.
