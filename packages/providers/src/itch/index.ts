import {
  checkItchPreflight,
  testItchConnection,
  createItchUploadTask,
  WORKFLOW_TASK_ID,
  type ItchTaskServices,
} from "./export";

import { createProviderDefinition } from "@pipelab/shared";
import type { ReleaseDestinationDefinition, ValidationIssue } from "@pipelab/shared";
import { itchDestinationDescriptor, itchMetadata } from "./metadata";

export { createItchUploadTask, WORKFLOW_TASK_ID };

export const itchDestination: ReleaseDestinationDefinition = {
  ...itchDestinationDescriptor,
  validate: (config) => [
    ...(!String(config.config.accountConnectionId || "").trim()
      ? [
          {
            code: "itch.account.required" as const,
            message: "An Itch account connection is required.",
            severity: "error" as const,
            path: "config.accountConnectionId",
          },
        ]
      : []),
    ...(!String(config.config.project || "").trim()
      ? [
          {
            code: "itch.project.required" as const,
            message: "An Itch project is required.",
            severity: "error" as const,
            path: "config.project",
          },
        ]
      : []),
    ...config.slots
      .filter((slot) => slot.enabled && !String(slot.config.channel || "").trim())
      .map<ValidationIssue>((slot) => ({
        code: "itch.channel.required",
        message: `A channel is required for slot ${slot.id}.`,
        params: { slotId: slot.id },
        severity: "error" as const,
        path: `slots.${slot.id}.config.channel`,
      })),
    // Itch creates a channel on its first push, so only a name that corrupts the push target is wrong.
    ...config.slots
      .filter((slot) => {
        const channel = String(slot.config.channel || "").trim();
        // A ${{ ... }} binding is resolved at run time, so only a literal name can be judged here.
        return slot.enabled && !channel.includes("${{") && /[\s:/]/.test(channel);
      })
      .map<ValidationIssue>((slot) => ({
        code: "itch.channel.invalid",
        message: `The channel of slot ${slot.id} cannot contain spaces, ':' or '/'.`,
        params: { slotId: slot.id },
        severity: "error" as const,
        path: `slots.${slot.id}.config.channel`,
      })),
  ],
  compile: (artifact, destination, slot, context) => [
    {
      id: `itch-${destination.id}-${slot.id}`,
      uses: WORKFLOW_TASK_ID,
      needs: [artifact.reference.stepId],
      artifactInputs: { "input-folder": artifact.reference },
      with: {
        ...destination.config,
        ...slot.config,
        version: String(context.variables?.version ?? ""),
      },
      delivery: { destinationId: destination.id, slotId: slot.id, artifact: artifact.reference },
    },
  ],
};

export const provider = createProviderDefinition({
  ...itchMetadata,
  release: { destinations: [itchDestination] },
  connectionTests: { "@pipelab/plugin-itch": testItchConnection },
  preflights: { [WORKFLOW_TASK_ID]: checkItchPreflight },
  workflowTasks: {
    [WORKFLOW_TASK_ID]: (services: ItchTaskServices) => createItchUploadTask(services),
  },
});

export default provider;
