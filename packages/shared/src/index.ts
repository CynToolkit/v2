// 1. Config migrators
export {
  appSettingsMigrator,
  defaultAppSettings,
  fileRepoMigrations,
  defaultFileRepo,
  connectionsMigrator,
  defaultConnections,
  readBuildHistoryDocument,
  readRunDetailDocument,
} from "./config/migrators";

// 2. Types
export type { Migrator } from "./config/migrators";
export type { IpcDefinition } from "./apis";
export type { RequestId } from "./apis";
export type { WorkflowRetentionApplyEvent } from "./apis.types";

// 3. Core Library exports (Systematic restoration)
export * from "./apis";
export * from "./agent-pairing";
export * from "./build-history";
export * from "./release/descriptor";
export * from "./release/deployment-folder";
export * from "./config.schema";
export * from "./telemetry";
export * from "./connection-test-fingerprint";
export * from "./database.types";
export * from "./fmt";
export * from "./i18n-utils";
export * from "./ipc.types";
export * from "./logger";
export * from "./plugins/definitions";
export * from "./supabase";
export * from "./types";
export * from "./utils";
export * from "./validation";
export * from "./websocket.types";
export * from "./persisted-id";
export * from "./preload.types";
export * from "./guards";
export * from "./release/types";
export {
  validationCodes,
  type ValidationCode,
  type AvailabilityCode,
} from "./release/validation-codes";
export * from "./release/matcher";
export * from "./release/config";
export * from "./release/trigger";
export * from "./release/cron";
export * from "./release/catalog";
export * from "./release/builtin-descriptors";
export * from "./release/compiler";
export * from "./release/validate";
export * from "./release/usage";
export * from "./release/notification";
export * from "./release/planner";
export * from "./release/preferences";
export * from "./release/defaults";
export * from "./release/host-availability";
export * from "./release/retention";

// 4. Configuration Sub-packages
export * from "./config/projects-definition";
export * from "./config/connections-definition";

// NOTE: We avoid "export * from './config'" to prevent nested re-export circles.
// All necessary members from the config subfolder are explicitly exported above.
