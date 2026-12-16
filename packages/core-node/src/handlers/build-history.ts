import { activeWorkflowRunPid } from "./workflow-run-control";
import type { PipelabContext } from "../context";
import { CacheFolder } from "../context";
import { join } from "node:path";
import { mkdir, readFile, rename, rm, stat, readdir, unlink } from "node:fs/promises";
import type {
  BuildHistoryEntry,
  DashboardRun,
  IBuildHistoryStorage,
  RunDetail,
} from "@pipelab/shared";
import {
  useLogger,
  parseBuildHistoryDocument,
  readBuildHistoryDocument,
  readRunDetailDocument,
  RUN_DETAIL_KEYS,
  RUN_DETAIL_VERSION,
  hasRunDetail,
  splitRun,
  withRunDetail,
  toDashboardRun,
  isSafePersistedId,
  hasErrorCode,
  type BuildHistoryStorageInfo,
} from "@pipelab/shared";
import { checkDiskSpace } from "check-disk-space";
import { getFolderSize } from "../utils/fs-extras";
import { serializeFileMutation } from "../release-persistence-lock";
import { writeJsonFileAtomically } from "../utils/atomic-json";

/**
 * Run history is stored the way the rest of Pipelab's data is: versioned JSON documents, read
 * through the shared migrators.
 *
 * - `history/<project>.history.json` holds the project's run summaries (status, timing, version,
 *   deliveries, artifact list). It is never shortened by deleting a run's data.
 * - `history/runs/<run>.json` holds what a run produced (steps, logs, output). Deleting a run's
 *   data removes this file; the summary stays.
 */
export class BuildHistoryStorage implements IBuildHistoryStorage {
  private logger = useLogger();

  constructor(private context: PipelabContext) {
    // Simple initialization - no complex setup needed
  }

  private getStoragePath() {
    return this.context.getConfigPath("history");
  }

  private async ensureStoragePath(): Promise<void> {
    try {
      await mkdir(this.getStoragePath(), { recursive: true });
    } catch (error) {
      this.logger.logger().error("Failed to create storage path:", error);
      throw error;
    }
  }

  private getProjectPath(projectId: string): string {
    if (!isSafePersistedId(projectId)) throw new Error(`Unsafe project ID '${projectId}'.`);
    return join(this.getStoragePath(), `${projectId}.history.json`);
  }

  /** A run's detail file. The id is encoded, so an unusual id can never leave the folder. */
  private getDetailPath(id: string): string {
    return join(this.getStoragePath(), "runs", `${encodeURIComponent(id)}.json`);
  }

  private async loadProjectHistory(projectId: string): Promise<BuildHistoryEntry[]> {
    const historyPath = this.getProjectPath(projectId);
    let data: string;
    try {
      data = await readFile(historyPath, "utf-8");
    } catch (error) {
      if (hasErrorCode(error, "ENOENT")) return [];
      throw error;
    }
    try {
      const raw: unknown = JSON.parse(data);
      const document = await readBuildHistoryDocument(raw);
      const migrated =
        typeof raw === "object" &&
        raw !== null &&
        "version" in raw &&
        raw.version !== document.version;
      if (migrated) await writeJsonFileAtomically(historyPath, document);
      return document.entries;
    } catch (error) {
      // An unreadable file must never block startup or new runs: move it aside (kept on disk)
      // and start empty.
      const reason = error instanceof Error ? error.message : String(error);
      const quarantinedPath = `${historyPath}.invalid-${Date.now()}`;
      try {
        await rename(historyPath, quarantinedPath);
        this.logger
          .logger()
          .error(
            `Ignoring invalid build history for project ${projectId}: ${reason}. ` +
              `The file was moved to ${quarantinedPath}; delete it if you no longer need it.`,
          );
      } catch (renameError) {
        this.logger
          .logger()
          .error(
            `Ignoring invalid build history for project ${projectId} in ${historyPath}: ${reason}. ` +
              `It could not be moved aside (${renameError instanceof Error ? renameError.message : String(renameError)}); delete or move it manually.`,
          );
      }
      return [];
    }
  }

  private async saveProjectHistory(projectId: string, entries: BuildHistoryEntry[]): Promise<void> {
    try {
      const document = parseBuildHistoryDocument({ version: "1.0.0", entries });
      await writeJsonFileAtomically(this.getProjectPath(projectId), document);
    } catch (error) {
      this.logger.logger().error("Failed to save project history:", error);
      throw new Error(`Failed to save project history: ${error}`, { cause: error });
    }
  }

  /** What a run produced; empty when the file is missing or unreadable, so the run still lists. */
  private async loadDetail(id: string): Promise<Partial<RunDetail>> {
    try {
      const { version: _version, ...detail } = await readRunDetailDocument(
        JSON.parse(await readFile(this.getDetailPath(id), "utf-8")),
      );
      return detail;
    } catch (error) {
      if (!hasErrorCode(error, "ENOENT"))
        this.logger.logger().warn(`Ignoring unreadable details of run ${id}:`, error);
      return {};
    }
  }

  private async saveDetail(entry: BuildHistoryEntry): Promise<void> {
    await writeJsonFileAtomically(this.getDetailPath(entry.id), {
      version: RUN_DETAIL_VERSION,
      ...splitRun(entry).detail,
    });
  }

  private removeDetail(id: string) {
    return rm(this.getDetailPath(id), { force: true });
  }

  /** A stored summary with the detail of its run, unless that run's data was deleted. */
  private async hydrate(summary: BuildHistoryEntry): Promise<BuildHistoryEntry> {
    return summary.dataDeleted
      ? summary
      : withRunDetail(summary, await this.loadDetail(summary.id));
  }

  private hydrateAll(summaries: BuildHistoryEntry[]) {
    return Promise.all(summaries.map((summary) => this.hydrate(summary)));
  }

  /** Writes a run: its detail file first, then its summary in the project's history. */
  private async storeRun(entry: BuildHistoryEntry, entries: BuildHistoryEntry[]): Promise<void> {
    const { summary } = splitRun(entry);
    if (entry.dataDeleted) await this.removeDetail(entry.id);
    else await this.saveDetail(entry);
    const index = entries.findIndex((candidate) => candidate.id === entry.id);
    if (index >= 0) entries[index] = summary;
    else entries.push(summary);
    await this.saveProjectHistory(entry.projectId, entries);
  }

  async save(entry: BuildHistoryEntry): Promise<void> {
    const historyPath = this.getProjectPath(entry.projectId);
    return serializeFileMutation(historyPath, async () => {
      try {
        parseBuildHistoryDocument({ version: "1.0.0", entries: [entry] });
        await this.storeRun(entry, await this.loadProjectHistory(entry.projectId));
        this.logger
          .logger()
          .debug(`Saved build history entry: ${entry.id} for project: ${entry.projectId}`);
      } catch (error) {
        this.logger.logger().error("Failed to save build history entry:", error);
        throw new Error(`Failed to save build history entry: ${error}`, { cause: error });
      }
    });
  }

  async get(id: string, projectId?: string): Promise<BuildHistoryEntry | undefined> {
    const summary = projectId
      ? (await this.loadProjectHistory(projectId)).find((e) => e.id === id)
      : await this.findSummary(id);
    return summary && this.hydrate(summary);
  }

  private async findSummary(id: string): Promise<BuildHistoryEntry | undefined> {
    for (const file of await this.getAllProjectFiles()) {
      const projectId = this.parseProjectIdFromFilename(file);
      if (!projectId) continue;
      const summary = (await this.loadProjectHistory(projectId)).find((e) => e.id === id);
      if (summary) return summary;
    }
    return undefined;
  }

  /** Every project's run summaries, newest first. */
  private async loadEverySummary(): Promise<BuildHistoryEntry[]> {
    const all: BuildHistoryEntry[] = [];
    for (const file of await this.getAllProjectFiles()) {
      const projectId = this.parseProjectIdFromFilename(file);
      if (projectId) all.push(...(await this.loadProjectHistory(projectId)));
    }
    return all.toSorted((a, b) => b.createdAt - a.createdAt);
  }

  async getAll(): Promise<BuildHistoryEntry[]> {
    try {
      return await this.hydrateAll(await this.loadEverySummary());
    } catch (error) {
      this.logger.logger().error("Failed to get all build history entries:", error);
      throw new Error(`Failed to get all build history entries: ${error}`, { cause: error });
    }
  }

  /** The dashboard's view of a project's runs: summaries only, newest first. */
  async getDashboardRuns(projectId: string): Promise<DashboardRun[]> {
    return (await this.loadProjectHistory(projectId))
      .map(toDashboardRun)
      .toSorted((a, b) => b.startTime - a.startTime);
  }

  async reconcileInterruptedRuns(timestamp = Date.now()): Promise<number> {
    const interrupted = await this.hydrateAll(
      (await this.loadEverySummary()).filter((entry) => entry.status === "running"),
    );
    let count = 0;
    for (const entry of interrupted) {
      if (await activeWorkflowRunPid(this.context, entry.id)) continue;
      count++;
      const interruption =
        "Execution was interrupted because the app or backend stopped before the run finished.";
      const steps = entry.steps.map((step) => {
        const phases = step.phases?.map((phase) => {
          if (phase.status === "running") {
            return {
              ...phase,
              status: "failed" as const,
              completedAt: timestamp,
              duration: Math.max(0, timestamp - (phase.startedAt ?? step.startTime)),
              error: { name: "Error", message: interruption },
            };
          }
          if (phase.status === "pending") return { ...phase, status: "not-reached" as const };
          return phase;
        });
        if (step.status === "running") {
          return {
            ...step,
            ...(phases ? { phases } : {}),
            status: "failed" as const,
            endTime: timestamp,
            duration: Math.max(0, timestamp - step.startTime),
            error: { message: interruption, code: "INTERRUPTED", timestamp },
          };
        }
        if (step.status === "pending") {
          return {
            ...step,
            status: "cancelled" as const,
            endTime: timestamp,
            duration: 0,
            ...(phases ? { phases } : {}),
          };
        }
        return phases ? { ...step, phases } : step;
      });
      await this.update(
        entry.id,
        {
          status: "failed",
          endTime: timestamp,
          duration: Math.max(0, timestamp - entry.startTime),
          failedSteps: steps.filter((step) => step.status === "failed" || step.status === "skipped")
            .length,
          cancelledSteps: steps.filter((step) => step.status === "cancelled").length,
          steps,
          error: { message: interruption, code: "INTERRUPTED", timestamp },
        },
        entry.projectId,
      );
    }
    return count;
  }

  async getByProject(projectId: string): Promise<BuildHistoryEntry[]> {
    try {
      const entries = await this.loadProjectHistory(projectId);
      return await this.hydrateAll(entries.toSorted((a, b) => b.createdAt - a.createdAt));
    } catch (error) {
      this.logger.logger().error(`Failed to get build history for project ${projectId}:`, error);
      throw new Error(`Failed to get build history for project: ${error}`, { cause: error });
    }
  }

  async update(id: string, updates: Partial<BuildHistoryEntry>, projectId?: string): Promise<void> {
    try {
      if (projectId) {
        if (await this.updateInProject(id, updates, projectId)) return;
      } else {
        for (const file of await this.getAllProjectFiles()) {
          const pId = this.parseProjectIdFromFilename(file);
          if (!pId) continue;
          if (await this.updateInProject(id, updates, pId)) return;
        }
      }
      throw new Error(`Build history entry ${id} not found`);
    } catch (error) {
      this.logger.logger().error(`Failed to update build history entry ${id}:`, error);
      throw new Error(`Failed to update build history entry: ${error}`, { cause: error });
    }
  }

  private async updateInProject(
    id: string,
    updates: Partial<BuildHistoryEntry>,
    projectId: string,
  ): Promise<boolean> {
    return serializeFileMutation(this.getProjectPath(projectId), async () => {
      const entries = await this.loadProjectHistory(projectId);
      const summary = entries.find((entry) => entry.id === id);
      if (!summary) return false;
      // The detail file is only read, and rewritten, when the update touches what is in it.
      const touchesDetail = RUN_DETAIL_KEYS.some((key) => key in updates) || hasRunDetail(summary);
      const current = touchesDetail ? await this.hydrate(summary) : summary;
      const next = { ...current, ...updates, updatedAt: Date.now() };
      parseBuildHistoryDocument({ version: "1.0.0", entries: [next] });
      if (touchesDetail || next.dataDeleted) await this.storeRun(next, entries);
      else {
        entries[entries.findIndex((entry) => entry.id === id)] = next;
        await this.saveProjectHistory(projectId, entries);
      }
      return true;
    });
  }

  /**
   * Deletes a run's data: its detail file (steps, logs, output), its artifacts and the staging and
   * cache folders it left. The run stays in the history as a summary (status, timing, version,
   * deliveries), marked `dataDeleted`, so the run list and the statistics never shrink.
   */
  async delete(id: string, projectId?: string): Promise<void> {
    try {
      const summary = projectId
        ? (await this.loadProjectHistory(projectId)).find((entry) => entry.id === id)
        : await this.findSummary(id);
      if (!summary) {
        this.logger.logger().info(`Build history entry ${id} not found for deletion`);
        return;
      }
      if (summary.status === "running")
        throw new Error("Wait for the run to finish before deleting its data.");
      if (summary.dataDeleted) return;
      await this.removeRunArtifacts(summary.projectId, summary);
      await this.update(
        id,
        { steps: [], logs: [], artifacts: [], dataDeleted: true },
        summary.projectId,
      );
      this.logger.logger().info(`Deleted the data of build history entry: ${id}`);
    } catch (error) {
      this.logger.logger().error(`Failed to delete build history entry ${id}:`, error);
      throw new Error(`Failed to delete build history entry: ${error}`, { cause: error });
    }
  }

  /** Same as {@link delete} for a run in a known project. */
  async deleteWithArtifacts(id: string, projectId: string): Promise<void> {
    await this.delete(id, projectId);
  }

  /** Removes a run's files but keeps its history entry, which then lists no artifacts. */
  async deleteArtifacts(id: string, projectId: string): Promise<void> {
    const entry = (await this.loadProjectHistory(projectId)).find(
      (candidate) => candidate.id === id,
    );
    if (!entry) return;
    await this.removeRunArtifacts(projectId, entry);
    await this.update(id, { artifacts: [] }, projectId);
  }

  private async removeRunArtifacts(projectId: string, entry: BuildHistoryEntry): Promise<void> {
    if (!isSafePersistedId(projectId) || !isSafePersistedId(entry.id)) return;

    await rm(this.context.getArtifactsPath("workflow", entry.id), {
      recursive: true,
      force: true,
    });
    await rm(this.context.getArtifactsPath(projectId, "workflow-staging", entry.id), {
      recursive: true,
      force: true,
    });

    const runCachePath = this.context.getCachePath(CacheFolder.Projects, projectId, entry.id);
    await rm(runCachePath, { recursive: true, force: true });
  }

  async clear(): Promise<void> {
    try {
      await this.ensureStoragePath();
      const files = await this.getAllProjectFiles();
      const histories = await Promise.all(
        files.map(async (file) => {
          const projectId = this.parseProjectIdFromFilename(file);
          return projectId
            ? { projectId, entries: await this.loadProjectHistory(projectId) }
            : null;
        }),
      );
      if (histories.some((history) => history?.entries.some((entry) => entry.status === "running")))
        throw new Error("Cannot clear build history while a workflow is running.");

      for (const file of files) {
        const projectId = this.parseProjectIdFromFilename(file);
        if (!projectId) continue;
        await serializeFileMutation(this.getProjectPath(projectId), async () => {
          const entries = await this.loadProjectHistory(projectId);
          if (entries.some((entry) => entry.status === "running"))
            throw new Error("Cannot clear build history while a workflow is running.");

          for (const entry of entries) {
            await this.removeRunArtifacts(projectId, entry);
            await this.removeDetail(entry.id);
          }
          await unlink(join(this.getStoragePath(), file)).catch((error) => {
            if (!hasErrorCode(error, "ENOENT")) throw error;
          });
        });
      }

      this.logger.logger().info("Cleared all build history");
    } catch (error) {
      this.logger.logger().error("Failed to clear build history:", error);
      throw new Error(`Failed to clear build history: ${error}`, { cause: error });
    }
  }

  async clearByProject(projectId: string): Promise<void> {
    try {
      await serializeFileMutation(this.getProjectPath(projectId), async () => {
        const historyPath = this.getProjectPath(projectId);
        const entries = await this.loadProjectHistory(projectId);
        if (entries.some((entry) => entry.status === "running"))
          throw new Error("Cannot clear build history while a workflow is running.");

        for (const entry of entries) {
          await this.removeRunArtifacts(projectId, entry);
          await this.removeDetail(entry.id);
        }
        await unlink(historyPath).catch((error) => {
          if (!hasErrorCode(error, "ENOENT")) throw error;
        });
        this.logger.logger().info(`Cleared history for project "${projectId}"`);
      });
    } catch (error) {
      if (hasErrorCode(error, "ENOENT")) {
        this.logger
          .logger()
          .warn(`No history file found for project "${projectId}". Nothing to clear.`);
        return;
      }
      this.logger.logger().error(`Failed to clear history for project "${projectId}":`, error);
      throw new Error(`Failed to clear history for project: ${error}`, { cause: error });
    }
  }

  async getStorageInfo(): Promise<BuildHistoryStorageInfo> {
    try {
      const allEntries = await this.getAll();
      const files = await this.getAllProjectFiles();

      const diskSpace = await checkDiskSpace(this.context.userDataPath);
      const pipelabSize = await getFolderSize(this.context.userDataPath);

      const folders = [];
      for (const folder of this.context.getSandboxFolders()) {
        const size = await getFolderSize(folder.path);
        folders.push({
          name: folder.name,
          label: folder.label,
          size,
        });
      }

      if (allEntries.length === 0) {
        return {
          totalEntries: 0,
          totalSize: 0,
          numberOfProjects: files.length,
          userDataPath: this.context.userDataPath,
          disk: {
            total: diskSpace.size,
            free: diskSpace.free,
            pipelab: pipelabSize,
            folders,
          },
        };
      }

      let totalSize = await getFolderSize(join(this.getStoragePath(), "runs"));
      try {
        for (const file of files) {
          const filePath = join(this.getStoragePath(), file);
          const stats = await stat(filePath);
          totalSize += stats.size;
        }
      } catch {
        totalSize = allEntries.length * 1024; // Rough estimate
      }

      const sortedEntries = allEntries.toSorted((a, b) => a.createdAt - b.createdAt);

      return {
        totalEntries: allEntries.length,
        totalSize,
        oldestEntry: sortedEntries[0]?.createdAt,
        newestEntry: sortedEntries[sortedEntries.length - 1]?.createdAt,
        numberOfProjects: files.length,
        userDataPath: this.context.userDataPath,
        disk: {
          total: diskSpace.size,
          free: diskSpace.free,
          pipelab: pipelabSize,
          folders,
        },
      };
    } catch (error) {
      this.logger.logger().error("Failed to get storage info:", error);
      throw new Error(`Failed to get storage info: ${error}`, { cause: error });
    }
  }

  private async getAllProjectFiles(): Promise<string[]> {
    try {
      await this.ensureStoragePath();
      const files = await readdir(this.getStoragePath());
      return files.filter((file) => file.endsWith(".history.json"));
    } catch (error) {
      if (hasErrorCode(error, "ENOENT")) return [];
      throw error;
    }
  }

  private parseProjectIdFromFilename(filename: string): string | null {
    const match = filename.match(/^(.+)\.history\.json$/);
    return match ? match[1] : null;
  }
}
