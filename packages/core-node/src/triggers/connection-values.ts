import type { ConnectionsConfig } from "@pipelab/shared";
import type { WorkflowConnectionRequirement } from "@pipelab/workflow-runtime";

/**
 * The saved Connection values an unattended run reads, found the way the editor finds them for
 * Ship: through the workflow's remembered alias bindings.
 */
export const resolveStoredConnectionValues = (
  workflowId: string,
  requirements: readonly WorkflowConnectionRequirement[],
  connections: ConnectionsConfig,
): Record<string, Record<string, string>> => {
  const values: Record<string, Record<string, string>> = {};
  for (const requirement of requirements) {
    const binding = connections.workflowBindings?.find(
      (candidate) => candidate.workflowId === workflowId && candidate.alias === requirement.alias,
    );
    const connection = binding
      ? connections.connections.find((candidate) => candidate.id === binding.connectionId)
      : undefined;
    if (!connection) {
      if (requirement.required)
        throw new Error(`No Connection is chosen for '${requirement.alias}'.`);
      continue;
    }
    const stored: Record<string, unknown> = { ...connection };
    values[requirement.alias] = Object.fromEntries(
      requirement.fields.map((field) => {
        const value = stored[field.key];
        return [field.key, typeof value === "string" ? value : ""];
      }),
    );
  }
  return values;
};
