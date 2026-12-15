import type { BuildHistoryEntry } from "@pipelab/shared";

/** What a run page and the workflow's artifact list both call an artifact: its platform and format. */
export const artifactDisplayName = (
  artifact: Pick<NonNullable<BuildHistoryEntry["artifacts"]>[number], "descriptor">,
) =>
  `${artifact.descriptor.platform || artifact.descriptor.kind}${artifact.descriptor.format ? ` · ${artifact.descriptor.format}` : ""}`;
