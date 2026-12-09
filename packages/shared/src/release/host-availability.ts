import type { ReleaseConfig, ReleaseHostContext, ReleaseRegistry } from "./types";

/**
 * Build targets this host cannot produce (for example macOS on Linux) are turned off, and so is
 * every deployment that takes one of their outputs. A workflow saved on another machine then
 * plans and runs here with what this host can build, instead of failing on the missing targets.
 */
export const withoutHostUnavailableBuilds = (
  config: ReleaseConfig,
  registry: ReleaseRegistry,
  host: ReleaseHostContext,
): ReleaseConfig => {
  const unavailable = new Set<string>();
  const builds = config.builds.map((build) => {
    const producer = registry.producers.find((candidate) => candidate.id === build.engine);
    return {
      ...build,
      targets: build.targets.filter((target) => {
        const definition = producer?.targets.find((candidate) => candidate.id === target.id);
        if (!definition?.isAvailable || definition.isAvailable(host).available) return true;
        unavailable.add(`${build.id}\0${target.id}`);
        return false;
      }),
    };
  });
  if (!unavailable.size) return config;
  // A build that bundles several outputs is only as buildable as its inputs: a partial bundle would
  // ship less than configured, so one with an input this host cannot build is left out entirely.
  const unusable = new Set<string>();
  for (let changed = true; changed;) {
    changed = false;
    for (const build of builds) {
      if (unusable.has(build.id)) continue;
      const producer = registry.producers.find((candidate) => candidate.id === build.engine);
      const blocked =
        producer?.inputs === "many" &&
        (build.inputs ?? []).some(
          (ref) =>
            "buildId" in ref &&
            (unavailable.has(`${ref.buildId}\0${ref.targetId}`) || unusable.has(ref.buildId)),
        );
      if (!blocked) continue;
      unusable.add(build.id);
      for (const target of build.targets) unavailable.add(`${build.id}\0${target.id}`);
      changed = true;
    }
  }
  return {
    ...config,
    builds: builds.filter((build) => !unusable.has(build.id)),
    destinations: config.destinations.map((destination) => ({
      ...destination,
      slots: destination.slots.map((slot) =>
        slot.input &&
        "buildId" in slot.input &&
        unavailable.has(`${slot.input.buildId}\0${slot.input.targetId}`)
          ? { ...slot, enabled: false }
          : slot,
      ),
    })),
  };
};
