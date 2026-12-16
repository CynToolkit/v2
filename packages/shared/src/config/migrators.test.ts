import { describe, expect, it } from "vitest";
import { MigrationValidationError } from "@pipelab/migration";
import {
  appSettingsMigrator,
  connectionsMigrator,
  defaultAppSettings,
  defaultFileRepo,
  fileRepoMigrations,
  readBuildHistoryDocument,
  readRunDetailDocument,
} from "./migrators";

describe("fileRepoMigrations", () => {
  it("starts with an empty project index", () => {
    expect(defaultFileRepo).toStrictEqual({
      version: "1.0.0",
      projects: [],
      workflows: [],
    });
  });

  it("returns the default for missing data and keeps current data as-is", async () => {
    await expect(fileRepoMigrations.migrate(undefined)).resolves.toStrictEqual(defaultFileRepo);
    const current = { ...defaultFileRepo, projects: [{ id: "p", name: "P", description: "" }] };
    await expect(fileRepoMigrations.migrate(current)).resolves.toStrictEqual(current);
  });
});

describe("appSettingsMigrator", () => {
  it("creates current defaults and keeps current settings unchanged", async () => {
    const settings = await appSettingsMigrator.migrate(undefined);
    expect(settings.version).toBe("1.0.0");
    expect(settings).toStrictEqual(defaultAppSettings);
    expect(settings).not.toHaveProperty("plugins");
    expect(await appSettingsMigrator.migrate(settings)).toEqual(settings);
  });

  it("fills keys that older builds did not write, and drops unknown ones", async () => {
    const { tours: _tours, agents: _agents, ...older } = defaultAppSettings;
    const persisted = { ...older, plugins: ["legacy"] };
    const migrated = await appSettingsMigrator.migrate(persisted);
    expect(migrated).toStrictEqual(defaultAppSettings);
  });

  it("keeps the list of page tours already shown", async () => {
    const persisted = {
      ...defaultAppSettings,
      tours: { ...defaultAppSettings.tours, seen: ["page-dashboard"] },
    };
    const migrated = await appSettingsMigrator.migrate(persisted);
    expect(migrated.tours.seen).toEqual(["page-dashboard"]);
  });

  it("rejects settings that do not match the current schema", async () => {
    const persisted = { ...defaultAppSettings, theme: "sepia" };
    await expect(appSettingsMigrator.migrate(persisted)).rejects.toThrow(MigrationValidationError);
  });

  it("rejects settings from an unknown version", async () => {
    await expect(
      appSettingsMigrator.migrate({ ...defaultAppSettings, version: "0.9.0" }),
    ).rejects.toThrow("not found in migrations");
  });
});

describe("connectionsMigrator", () => {
  it("initializes the current connection config", async () => {
    await expect(connectionsMigrator.migrate(undefined)).resolves.toStrictEqual({
      version: "1.0.0",
      connections: [],
    });
  });

  it("preserves saved integration IDs and credential fields", async () => {
    const connections = {
      version: "1.0.0" as const,
      connections: [
        {
          id: "steam-account",
          pluginName: "@pipelab/plugin-steam",
          integrationName: "Steam Account",
          name: "Release account",
          createdAt: "2026-01-01",
          isDefault: true,
          username: "test-account",
          password: "test-fixture-password",
        },
      ],
    };
    expect(await connectionsMigrator.migrate(connections)).toStrictEqual(connections);
  });
});

describe("run history documents", () => {
  const entry = {
    id: "run-1",
    projectId: "project-1",
    projectName: "Game",
    status: "completed",
    startTime: 1,
    steps: [],
    totalSteps: 0,
    completedSteps: 0,
    failedSteps: 0,
    cancelledSteps: 0,
    logs: [],
    createdAt: 1,
    updatedAt: 1,
  };

  it("reads a current history document and validates its runs", async () => {
    await expect(
      readBuildHistoryDocument({ version: "1.0.0", entries: [entry] }),
    ).resolves.toMatchObject({ entries: [{ id: "run-1" }] });
    await expect(
      readBuildHistoryDocument({ version: "1.0.0", entries: [{ ...entry, status: "nope" }] }),
    ).rejects.toThrow("unsupported value");
  });

  it("rejects a document without a valid version or from a newer version", async () => {
    await expect(readBuildHistoryDocument({ entries: [] })).rejects.toThrow("invalid document");
    await expect(readBuildHistoryDocument(null)).rejects.toThrow("invalid document");
    await expect(readBuildHistoryDocument({ version: "9.0.0", entries: [] })).rejects.toThrow(
      /newer than the latest known version/,
    );
  });

  it("reads a run detail document and rejects one that is not", async () => {
    await expect(
      readRunDetailDocument({ version: "1.0.0", steps: [], logs: [], output: { a: 1 } }),
    ).resolves.toMatchObject({ output: { a: 1 } });
    await expect(readRunDetailDocument({ version: "1.0.0", steps: "x" })).rejects.toThrow(
      MigrationValidationError,
    );
    await expect(readRunDetailDocument({ steps: [], logs: [] })).rejects.toThrow(
      "no valid version",
    );
  });
});
