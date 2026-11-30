import { isRecord } from "../guards";
import type { ConnectionsConfig, Connection, WorkflowConnectionBinding } from "../config.schema";
import type { ValidationCode } from "../release/validation-codes";

export type { ConnectionsConfig, Connection, WorkflowConnectionBinding };

export interface ConnectionsParseIssue {
  code: Extract<ValidationCode, `connections.${string}`>;
  message: string;
  path?: string;
  params?: Record<string, string | number>;
}

export class ConnectionsParseError extends Error {
  constructor(public readonly issues: ConnectionsParseIssue[]) {
    super(
      issues.map((issue) => `${issue.path ? `${issue.path}: ` : ""}${issue.message}`).join(" "),
    );
    this.name = "ConnectionsParseError";
  }
}

const assertConnectionsConfig: (value: unknown) => asserts value is ConnectionsConfig = (value) => {
  const issues: ConnectionsParseIssue[] = [];
  if (!isRecord(value)) {
    throw new ConnectionsParseError([
      { code: "connections.invalid", message: "Connections must be an object." },
    ]);
  }
  const record = value;
  if (record.version !== "1.0.0")
    issues.push({
      code: "connections.version",
      message: "Only connections version 1.0.0 is supported.",
      path: "version",
    });
  if (!Array.isArray(record.connections))
    issues.push({
      code: "connections.invalid.array",
      message: "connections must be an array.",
      path: "connections",
    });

  const ids = new Set<string>();
  for (const [index, connection] of (Array.isArray(record.connections)
    ? record.connections
    : []
  ).entries()) {
    const path = `connections.${index}`;
    if (!isRecord(connection)) {
      issues.push({
        code: "connections.invalid.connection",
        message: "Connection must be an object.",
        path,
      });
      continue;
    }
    const candidate = connection;
    for (const key of ["id", "pluginName", "name", "createdAt"])
      if (typeof candidate[key] !== "string" || candidate[key].trim().length === 0)
        issues.push({
          code: "connections.invalid.required",
          message: `${key} is required.`,
          params: { field: key },
          path: `${path}.${key}`,
        });
    if (typeof candidate.isDefault !== "boolean")
      issues.push({
        code: "connections.invalid.is-default",
        message: "isDefault must be a boolean.",
        path: `${path}.isDefault`,
      });
    if (
      candidate.integrationName !== undefined &&
      (typeof candidate.integrationName !== "string" ||
        candidate.integrationName.trim().length === 0)
    )
      issues.push({
        code: "connections.invalid.integration-name",
        message: "integrationName must be a non-empty string when present.",
        path: `${path}.integrationName`,
      });
    if (typeof candidate.id === "string") {
      if (ids.has(candidate.id))
        issues.push({
          code: "connections.duplicate-id",
          message: `Connection ID '${candidate.id}' is duplicated.`,
          params: { connection: candidate.id },
          path: `${path}.id`,
        });
      ids.add(candidate.id);
    }
  }

  if (record.workflowBindings !== undefined && !Array.isArray(record.workflowBindings))
    issues.push({
      code: "connections.binding",
      message: "workflowBindings must be an array.",
      path: "workflowBindings",
    });
  const connectionIds = new Set(
    (Array.isArray(record.connections) ? record.connections : []).flatMap((connection) => {
      if (!isRecord(connection)) return [];
      const id = connection.id;
      return typeof id === "string" ? [id] : [];
    }),
  );
  const bindingKeys = new Set<string>();
  for (const [index, binding] of (Array.isArray(record.workflowBindings)
    ? record.workflowBindings
    : []
  ).entries()) {
    const path = `workflowBindings.${index}`;
    if (!isRecord(binding)) {
      issues.push({
        code: "connections.binding.object",
        message: "Workflow connection binding must be an object.",
        path,
      });
      continue;
    }
    const candidate = binding;
    if (typeof candidate.workflowId !== "string" || !candidate.workflowId.trim())
      issues.push({
        code: "connections.binding.workflow-id",
        message: "workflowId must be a non-empty string.",
        path: `${path}.workflowId`,
      });
    if (typeof candidate.alias !== "string" || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(candidate.alias))
      issues.push({
        code: "connections.binding.alias",
        message:
          "alias must start with a letter or underscore and contain only letters, numbers, underscores, or hyphens.",
        path: `${path}.alias`,
      });
    if (typeof candidate.connectionId !== "string" || !candidate.connectionId.trim())
      issues.push({
        code: "connections.binding.connection-id",
        message: "connectionId must be a non-empty string.",
        path: `${path}.connectionId`,
      });
    else if (!connectionIds.has(candidate.connectionId))
      issues.push({
        code: "connections.binding.connection-missing",
        message: `Connection '${candidate.connectionId}' does not exist.`,
        params: { connection: candidate.connectionId },
        path: `${path}.connectionId`,
      });

    if (typeof candidate.workflowId === "string" && typeof candidate.alias === "string") {
      const key = `${candidate.workflowId}\u0000${candidate.alias}`;
      if (bindingKeys.has(key))
        issues.push({
          code: "connections.duplicate-binding",
          message: `Workflow '${candidate.workflowId}' has duplicate connection alias '${candidate.alias}'.`,
          params: { workflow: candidate.workflowId, alias: candidate.alias },
          path: `${path}.alias`,
        });
      bindingKeys.add(key);
    }
  }

  if (issues.length > 0) throw new ConnectionsParseError(issues);
};

export const parseConnectionsConfig = (value: unknown): ConnectionsConfig => {
  assertConnectionsConfig(value);
  return value;
};
