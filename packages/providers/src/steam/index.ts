import { createSteamUploadTask, WORKFLOW_TASK_ID, type SteamTaskServices } from "./upload-to-steam";
import { prepareSteamConnection, testSteamConnection } from "./preflight";
import { discoverSteam } from "./web-api";
import { createProviderDefinition } from "@pipelab/shared";
import type { ReleaseDestinationDefinition, ValidationIssue } from "@pipelab/shared";
import { steamDestinationDescriptor, steamMetadata } from "./metadata";

export { createSteamUploadTask, WORKFLOW_TASK_ID };

/** A literal value that is not all digits. A ${{ ... }} binding is resolved at run time, so it is not judged here. */
const isNotDigits = (value: unknown) => {
  const text = String(value || "").trim();
  return text !== "" && !text.includes("${{") && !/^\d+$/.test(text);
};

export const steamDestination: ReleaseDestinationDefinition = {
  ...steamDestinationDescriptor,
  validate: (config) => [
    ...(!String(config.config.accountConnectionId || "").trim()
      ? [
          {
            code: "steam.account.required" as const,
            message: "A Steam account connection is required.",
            severity: "error" as const,
            path: "config.accountConnectionId",
          },
        ]
      : []),
    ...(!String(config.config.appId || "").trim()
      ? [
          {
            code: "steam.app-id.required" as const,
            message: "Choose a Steam app.",
            severity: "error" as const,
            path: "config.appId",
          },
        ]
      : []),
    ...(isNotDigits(config.config.appId)
      ? [
          {
            code: "steam.app-id.digits" as const,
            message: "Steam App ID must contain only digits.",
            severity: "error" as const,
            path: "config.appId",
          },
        ]
      : []),
    ...config.slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.enabled && isNotDigits(slot.config.depotId))
      .map<ValidationIssue>(({ slot, index }) => ({
        code: "steam.depot.digits",
        message: `Depot ID must contain only digits for ${slot.name?.trim() || `Deployment ${index + 1}`}.`,
        params: { deployment: slot.name?.trim() || `Deployment ${index + 1}` },
        severity: "error" as const,
        path: `slots.${slot.id}.config.depotId`,
      })),
    ...config.slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.enabled && !String(slot.config.depotId || "").trim())
      .map<ValidationIssue>(({ slot, index }) => ({
        code: "steam.depot.required",
        message: `Choose a depot for ${slot.name?.trim() || `Deployment ${index + 1}`}.`,
        params: { deployment: slot.name?.trim() || `Deployment ${index + 1}` },
        severity: "error" as const,
        path: `slots.${slot.id}.config.depotId`,
      })),
  ],
  compile: (artifact, destination, slot, context) => [
    {
      id: `steam-${destination.id}-${slot.id}`,
      uses: WORKFLOW_TASK_ID,
      needs: [artifact.reference.stepId],
      artifactInputs: { folder: artifact.reference },
      with: {
        ...destination.config,
        ...slot.config,
        description: [context.variables?.version, context.variables?.releaseNotes]
          .map((value) => String(value ?? "").trim())
          .filter(Boolean)
          .join("\n\n"),
      },
      delivery: { destinationId: destination.id, slotId: slot.id, artifact: artifact.reference },
    },
  ],
};

export const provider = createProviderDefinition({
  ...steamMetadata,
  release: { destinations: [steamDestination] },
  connectionTests: {
    "@pipelab/plugin-steam": { prepare: prepareSteamConnection, test: testSteamConnection },
  },
  connectionDiscovery: { "@pipelab/plugin-steam": discoverSteam },
  workflowTasks: {
    [WORKFLOW_TASK_ID]: (services: SteamTaskServices) => createSteamUploadTask(services),
  },
});

export default provider;
