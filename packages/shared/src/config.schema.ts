import type { InferOutput } from "valibot";
import {
  union,
  literal,
  string,
  boolean,
  object,
  number,
  array,
  optional,
  looseObject,
} from "valibot";

/** How times are written: follow the interface language, or force 24-hour or 12-hour. */
export const TIME_FORMATS = ["auto", "24h", "12h"] as const;
export type TimeFormat = (typeof TIME_FORMATS)[number];

/**
 * Whether the user agreed to anonymous usage and crash reports. Missing means they have not been
 * asked yet, which is treated like "denied": nothing is sent until they say yes.
 */
export const TELEMETRY_CHOICES = ["granted", "denied"] as const;
export type TelemetryChoice = (typeof TELEMETRY_CHOICES)[number];

export const AppSettingsValidator = object({
  theme: union([literal("light"), literal("dark")]),
  version: literal("1.0.0"),
  locale: union([
    literal("auto"),
    literal("en-US"),
    literal("fr-FR"),
    literal("pt-BR"),
    literal("zh-CN"),
    literal("es-ES"),
    literal("de-DE"),
  ]),
  tours: object({
    dashboard: object({
      step: number(),
      completed: boolean(),
    }),
    editor: object({
      step: number(),
      completed: boolean(),
    }),
    /** Ids of the first-visit page tours already shown (or declined). */
    seen: optional(array(string())),
  }),
  /** Optional, so existing settings files stay valid; missing means "auto". */
  timeFormat: optional(union([literal("auto"), literal("24h"), literal("12h")])),
  autosave: boolean(),
  agents: array(
    object({
      id: string(),
      name: string(),
      url: string(),
    }),
  ),
  /** Optional, so existing settings files stay valid; missing means "not asked yet". */
  telemetry: optional(union([literal("granted"), literal("denied")])),
  cacheFolder: optional(string()),
  tempFolder: optional(string()),
});

export const ConnectionValidator = looseObject({
  id: string(),
  // Persisted provider identity; retain this key for existing connection files.
  pluginName: string(),
  integrationName: optional(string()),
  name: string(),
  createdAt: string(),
  isDefault: boolean(),
});

export const WorkflowConnectionBindingValidator = object({
  workflowId: string(),
  alias: string(),
  connectionId: string(),
});

export const ConnectionsValidator = object({
  version: literal("1.0.0"),
  connections: array(ConnectionValidator),
  workflowBindings: optional(array(WorkflowConnectionBindingValidator)),
});

export type Connection = InferOutput<typeof ConnectionValidator>;
export type WorkflowConnectionBinding = InferOutput<typeof WorkflowConnectionBindingValidator>;
export type ConnectionsConfig = InferOutput<typeof ConnectionsValidator>;

export type AppConfig = InferOutput<typeof AppSettingsValidator>;
