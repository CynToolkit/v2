import {
  createMigration,
  createMigrator,
  finalVersion,
  SemVerSchema,
  type MigrateOptions,
  type MigrationState,
} from "@pipelab/migration";
import { custom, safeParse } from "valibot";
import {
  BuildHistoryParseError,
  parseBuildHistoryDocument,
  type BuildHistoryDocument,
  type RunDetailDocument,
} from "../build-history";
import { isRecord } from "../guards";
import {
  AppSettingsValidator,
  ConnectionsValidator,
  type AppConfig,
  type ConnectionsConfig,
} from "../config.schema";
import { FileRepoValidator, type FileRepo } from "./projects-definition";
import type { VersionedData } from "./migrators.types";

// --- Types ---

export interface Migrator<T> {
  migrate: (data: VersionedData, options?: MigrateOptions) => Promise<T>;
  defaultValue: T;
}

// --- Settings Migrator ---

const settingsMigratorInternal = createMigrator<AppConfig, AppConfig>();

export const defaultAppSettings = settingsMigratorInternal.createDefault({
  locale: "auto",
  theme: "light",
  version: "1.0.0",
  autosave: true,
  agents: [],
  tours: {
    dashboard: {
      step: 0,
      completed: false,
    },
    editor: {
      step: 0,
      completed: false,
    },
  },
});

export const appSettingsMigrator = settingsMigratorInternal.createMigrations({
  defaultValue: defaultAppSettings,
  schema: AppSettingsValidator,
  migrations: [
    createMigration<AppConfig, never>({
      version: "1.0.0",
      up: finalVersion,
    }),
  ],
});

// --- Connections Migrator ---

const connectionsMigratorInternal = createMigrator<ConnectionsConfig, ConnectionsConfig>();

export const defaultConnections = connectionsMigratorInternal.createDefault({
  version: "1.0.0",
  connections: [],
});

export const connectionsMigrator = connectionsMigratorInternal.createMigrations({
  defaultValue: defaultConnections,
  schema: ConnectionsValidator,
  migrations: [
    createMigration<ConnectionsConfig, never>({
      version: "1.0.0",
      up: finalVersion,
    }),
  ],
});

// --- Projects Migrator ---

const fileRepoMigratorInternal = createMigrator<FileRepo, FileRepo>();

export const defaultFileRepo = fileRepoMigratorInternal.createDefault({
  version: "1.0.0",
  projects: [],
  workflows: [],
});

export const fileRepoMigrations = fileRepoMigratorInternal.createMigrations({
  defaultValue: defaultFileRepo,
  schema: FileRepoValidator,
  migrations: [
    createMigration<FileRepo, never>({
      version: "1.0.0",
      up: finalVersion,
    }),
  ],
});

// --- Run history migrators ---

const historyMigratorInternal = createMigrator<BuildHistoryDocument, BuildHistoryDocument>();

const defaultBuildHistory = historyMigratorInternal.createDefault({
  version: "1.0.0",
  entries: [],
});

/** The project's run summaries, `history/<project>.history.json`. Entries are checked in depth by `parseBuildHistoryDocument`. */
const buildHistoryMigrator = historyMigratorInternal.createMigrations({
  defaultValue: defaultBuildHistory,
  schema: custom<BuildHistoryDocument>((value) => isRecord(value) && Array.isArray(value.entries)),
  migrations: [
    createMigration<BuildHistoryDocument, never>({
      version: "1.0.0",
      up: finalVersion,
    }),
  ],
});

const runDetailMigratorInternal = createMigrator<RunDetailDocument, RunDetailDocument>();

const defaultRunDetail = runDetailMigratorInternal.createDefault({
  version: "1.0.0",
  steps: [],
  logs: [],
});

/** What one run produced, `history/runs/<run>.json`. */
const runDetailMigrator = runDetailMigratorInternal.createMigrations({
  defaultValue: defaultRunDetail,
  schema: custom<RunDetailDocument>(
    (value) => isRecord(value) && Array.isArray(value.steps) && Array.isArray(value.logs),
  ),
  migrations: [
    createMigration<RunDetailDocument, never>({
      version: "1.0.0",
      up: finalVersion,
    }),
  ],
});

const isVersioned = (value: unknown): value is MigrationState =>
  isRecord(value) && safeParse(SemVerSchema, value.version).success;

/** Migrates a persisted run history document to the latest version and validates every run in it. */
export const readBuildHistoryDocument = async (raw: unknown): Promise<BuildHistoryDocument> => {
  if (!isVersioned(raw))
    throw new BuildHistoryParseError("history", "unsupported version or invalid document");
  return parseBuildHistoryDocument(await buildHistoryMigrator.migrate(raw));
};

/** Migrates a persisted run detail document to the latest version. */
export const readRunDetailDocument = async (raw: unknown): Promise<RunDetailDocument> => {
  if (!isVersioned(raw)) throw new Error("run detail has no valid version");
  return runDetailMigrator.migrate(raw);
};
