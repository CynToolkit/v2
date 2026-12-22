# @pipelab/plugin-core

## 1.0.0-beta.44

### Patch Changes

- Updated dependencies [[`3716a32`](https://github.com/CynToolkit/v2/commit/3716a323a655bf402b6e7bd778c7e8a78539fbb1)]:
  - @pipelab/shared@1.0.0-beta.38

## 1.0.0-beta.43

### Patch Changes

- Updated dependencies [[`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f)]:
  - @pipelab/shared@1.0.0-beta.37

## 1.0.0-beta.42

### Patch Changes

- [#117](https://github.com/CynToolkit/v2/pull/117) [`34bf7aa`](https://github.com/CynToolkit/v2/commit/34bf7aa58b2baa99cbf531a2e6fe45de5a598be9) Thanks [@Armaldio](https://github.com/Armaldio)! - Update the archive extraction dependency to address security advisories.

- [#130](https://github.com/CynToolkit/v2/pull/130) [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543) Thanks [@Armaldio](https://github.com/Armaldio)! - A running step can report what it is doing and how far along it is. Steam, itch.io and Construct exports use it: the run page fills the step's status ring and shows only the percentage at the end of its title line (the message is a hover away), a Steam deployment waiting for its turn says so, SteamCMD's repeated upload passes are named, and only the first one fills the ring, so it never goes backwards, and logs keep one line per 10% instead of every redraw. itch.io's progress is now read correctly as a 0-1 fraction. The preflight reports through it too, naming the check and counting the checks done, so it no longer keeps its own 10% rule. A step has one progress, at the top level, and an empty report clears it. The CLI shows the same progress after the step's title. Tasks report it with `context.reportProgress({ message, percent })`, which emits a `step.progress` event.
- Updated dependencies [[`4a0ee9a`](https://github.com/CynToolkit/v2/commit/4a0ee9aa058f5aea5c648f4e9f59c88c61c2ed4d), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`a7c8fea`](https://github.com/CynToolkit/v2/commit/a7c8fea69622090f290b88b77898ba5eea44d868), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d9f7bd0`](https://github.com/CynToolkit/v2/commit/d9f7bd0ef8ef45888b3ac1404df2940beb3f239c), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`b47187c`](https://github.com/CynToolkit/v2/commit/b47187ca84b6f3f8cc8cbfe0235d75c8740a1ce5), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`d6dba63`](https://github.com/CynToolkit/v2/commit/d6dba6306a840b00bec3ad32d794b0a8a937034a), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`b8dda17`](https://github.com/CynToolkit/v2/commit/b8dda170ee644784f605bb5ddfe2b2fae68fe28f), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543), [`098907b`](https://github.com/CynToolkit/v2/commit/098907b3d05d5b2368f4190e582fcd264817d543)]:
  - @pipelab/shared@1.0.0-beta.36
  - @pipelab/workflow-runtime@1.0.0-beta.4

## 1.0.0-beta.41

### Patch Changes

- Updated dependencies [[`69022ea`](https://github.com/CynToolkit/v2/commit/69022ea2e8004c6f26397344d4cdb0789020954a), [`345f890`](https://github.com/CynToolkit/v2/commit/345f890d11e598dfda59e2b7b74b9391597de9e6), [`26421ac`](https://github.com/CynToolkit/v2/commit/26421ac8b0cfb924153f564bc71cf6cc4aa51377), [`a0c10dd`](https://github.com/CynToolkit/v2/commit/a0c10ddcbb5440880e0fe92ecf1f36b3cf1aa194), [`4fdf296`](https://github.com/CynToolkit/v2/commit/4fdf2962127f868b1b89e0e9065c79c2c053c826), [`f47b741`](https://github.com/CynToolkit/v2/commit/f47b74193c2c4a3de634360e2cb4c68f4e7246aa), [`6b68811`](https://github.com/CynToolkit/v2/commit/6b688114bd0e7a90fcb07ccc7e367bad26faa1ea), [`081f15f`](https://github.com/CynToolkit/v2/commit/081f15f887ae0d8bef1238a5e866eae96e684c73), [`dce3d16`](https://github.com/CynToolkit/v2/commit/dce3d1678d79db193a053dc3335e12b81dbfedf4), [`e38d460`](https://github.com/CynToolkit/v2/commit/e38d460484e04541bd03df97cd5c8c509513bc3f), [`3e50d26`](https://github.com/CynToolkit/v2/commit/3e50d26b6bfafc40e9d4eafd2d0779d55415e646)]:
  - @pipelab/shared@1.0.0-beta.35
  - @pipelab/workflow-runtime@1.0.0-beta.3

## 1.0.0-beta.40

Initial prerelease of the new Pipelab v2 product.
