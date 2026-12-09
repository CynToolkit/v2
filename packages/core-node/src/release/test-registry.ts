import type { ReleaseRegistry } from "@pipelab/shared";
import { buildCoreReleaseRegistry } from "./registry";

/**
 * Registry for planning-topology tests that mix targets of several operating systems. No built-in
 * engine restricts its targets to the host's platform any more, so this is the core registry; tests
 * keep using it so a host rule added later does not make their scenarios unplannable on one host.
 */
export const buildHostNeutralRegistry = (): ReleaseRegistry => buildCoreReleaseRegistry();
