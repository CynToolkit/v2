import type { ReleaseRegistry } from "@pipelab/shared";
import { buildCoreReleaseRegistry } from "./registry";

/**
 * Registry for planning-topology tests that mix targets of several operating systems. Tauri
 * needs a host of its own platform, which would make such a scenario unplannable on any single
 * host, so that rule is dropped here and covered by its own tests.
 */
export const buildHostNeutralRegistry = (): ReleaseRegistry => {
  const registry = buildCoreReleaseRegistry();
  return {
    ...registry,
    producers: registry.producers.map((producer) =>
      /electron|tauri/.test(producer.id)
        ? {
            ...producer,
            targets: producer.targets.map(({ isAvailable: _isAvailable, ...target }) => target),
          }
        : producer,
    ),
  };
};
