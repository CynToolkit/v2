import {
  DEFAULT_SOURCE_SETTLE_SECONDS,
  VERSION_RECHECK_MINUTES,
  nextScheduledRun,
  type ReleaseConfig,
  type ReleaseTriggerConfig,
} from "@pipelab/shared";
import type { SourceWatcher } from "./source-watcher";

export type TriggerReason = "schedule" | "source-change" | "new-version";

export interface TriggerSchedulerDeps {
  /** Every saved workflow. */
  listWorkflows(): Promise<ReleaseConfig[]>;
  /** Starts a build and resolves when it ends. */
  runWorkflow(config: ReleaseConfig, reason: TriggerReason): Promise<void>;
  /** Starts watching a workflow's source. Returns nothing when the source has no path to watch. */
  watchSource(config: ReleaseConfig, onChange: () => void): SourceWatcher | undefined;
  /** The version the source declares now, or nothing when it declares none. */
  readSourceVersion(config: ReleaseConfig): Promise<string | undefined>;
  /** The version of the workflow's latest build, or nothing when it never built. */
  lastBuiltVersion(config: ReleaseConfig): Promise<string | undefined>;
  log(message: string): void;
  now?: () => Date;
  /** How often saved workflows are re-read and schedules checked. */
  tickMs?: number;
}

interface ArmedTrigger {
  /** Changes when the trigger or the source does, so a stale schedule or watch is replaced. */
  fingerprint: string;
  workflowId: string;
  config: ReleaseConfig;
  trigger: ReleaseTriggerConfig;
  /** The next schedule time, or the next look at the source's version. */
  nextRun?: Date;
  /** `new-version`: the version to compare with when the workflow has never built. */
  baselineVersion?: string;
  /** `new-version`: the last version a build was started for, so a failure is not retried. */
  attemptedVersion?: string;
  watcher?: SourceWatcher;
  settleTimer?: ReturnType<typeof setTimeout>;
}

/**
 * Identifies a trigger across reads, so its state (watch, last version) survives a save that did
 * not touch it. A workflow has at most one trigger of each kind but schedules, told apart by cron.
 */
const keyOf = (workflowId: string, trigger: ReleaseTriggerConfig) =>
  `${workflowId}#${trigger.kind === "schedule" ? `schedule:${trigger.cron.trim()}` : trigger.kind}`;

/**
 * Starts builds by themselves for the workflows that have triggers. Any trigger of a workflow can
 * start a build. It lives as long as the Pipelab server does: a build that is due while Pipelab is
 * closed is not run afterwards.
 */
export class TriggerScheduler {
  private readonly armed = new Map<string, ArmedTrigger>();
  /** Workflows with a build in progress: a workflow never runs two builds at once. */
  private readonly building = new Set<string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private reconciling: Promise<void> | undefined;

  constructor(private readonly deps: TriggerSchedulerDeps) {}

  start() {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.deps.tickMs ?? 15_000);
    this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    for (const key of this.armed.keys()) this.dispose(key);
  }

  /** Re-reads the saved workflows, then fires every schedule that is due. */
  tick(): Promise<void> {
    this.reconciling ??= this.reconcile()
      .then(() => this.fireDueSchedules())
      .catch((error) =>
        this.deps.log(
          `Triggers could not be refreshed: ${error instanceof Error ? error.message : error}`,
        ),
      )
      .finally(() => {
        this.reconciling = undefined;
      });
    return this.reconciling;
  }

  private now() {
    return this.deps.now?.() ?? new Date();
  }

  private async reconcile() {
    const wanted = new Map<string, { config: ReleaseConfig; trigger: ReleaseTriggerConfig }>();
    for (const config of await this.deps.listWorkflows())
      for (const trigger of config.triggers ?? [])
        wanted.set(keyOf(config.id, trigger), { config, trigger });
    for (const key of this.armed.keys()) if (!wanted.has(key)) this.dispose(key);
    for (const [key, { config, trigger }] of wanted) {
      const existing = this.armed.get(key);
      const fingerprint = JSON.stringify([trigger, config.source]);
      if (existing?.fingerprint === fingerprint) {
        existing.config = config;
        continue;
      }
      if (existing) this.dispose(key);
      this.arm(key, config, trigger, fingerprint);
    }
  }

  private arm(
    key: string,
    config: ReleaseConfig,
    trigger: ReleaseTriggerConfig,
    fingerprint: string,
  ) {
    const entry: ArmedTrigger = { fingerprint, workflowId: config.id, config, trigger };
    this.armed.set(key, entry);
    if (trigger.kind === "schedule") {
      entry.nextRun = nextScheduledRun(trigger, this.now());
      this.deps.log(
        entry.nextRun
          ? `'${config.name}' is scheduled (${trigger.cron}), next build ${entry.nextRun.toISOString()}.`
          : `'${config.name}' has a schedule that never comes.`,
      );
      return;
    }
    if (trigger.kind === "new-version") {
      // Look right away (this also catches a bump made while Pipelab was closed), then when the
      // source changes, and now and then in case the source cannot be watched.
      entry.nextRun = this.now();
      this.deps.log(`'${config.name}' builds when the source declares a new version.`);
    }
    try {
      entry.watcher = this.deps.watchSource(config, () => this.sourceChanged(key));
      if (!entry.watcher)
        this.deps.log(`'${config.name}' has no source path to watch for changes.`);
      else if (trigger.kind === "source-change")
        this.deps.log(`'${config.name}' builds when its source changes.`);
    } catch (error) {
      this.deps.log(
        `'${config.name}' cannot watch its source: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private dispose(key: string) {
    const entry = this.armed.get(key);
    if (!entry) return;
    clearTimeout(entry.settleTimer);
    entry.watcher?.close();
    this.armed.delete(key);
  }

  private sourceChanged(key: string) {
    const entry = this.armed.get(key);
    const trigger = entry?.trigger;
    if (!entry || (trigger?.kind !== "source-change" && trigger?.kind !== "new-version")) return;
    // A build writes files too: what changes while one runs is not a new edit to build.
    if (this.building.has(entry.workflowId)) return;
    clearTimeout(entry.settleTimer);
    const settleSeconds =
      trigger.kind === "source-change"
        ? (trigger.settleSeconds ?? DEFAULT_SOURCE_SETTLE_SECONDS)
        : DEFAULT_SOURCE_SETTLE_SECONDS;
    entry.settleTimer = setTimeout(
      () =>
        void (trigger.kind === "source-change"
          ? this.fire(key, "source-change")
          : this.checkVersion(key)),
      settleSeconds * 1000,
    );
    entry.settleTimer.unref();
  }

  private async fireDueSchedules() {
    const now = this.now();
    for (const [key, entry] of this.armed) {
      const { trigger } = entry;
      if (!entry.nextRun || entry.nextRun > now) continue;
      if (trigger.kind === "schedule") {
        entry.nextRun = nextScheduledRun(trigger, now);
        void this.fire(key, "schedule");
      } else if (trigger.kind === "new-version") {
        entry.nextRun = new Date(now.getTime() + VERSION_RECHECK_MINUTES * 60_000);
        void this.checkVersion(key);
      }
    }
  }

  private async checkVersion(key: string) {
    const entry = this.armed.get(key);
    if (!entry || this.building.has(entry.workflowId)) return;
    const { config } = entry;
    try {
      const declared = (await this.deps.readSourceVersion(config))?.trim();
      if (!declared) return;
      const built = await this.deps.lastBuiltVersion(config);
      const known = built ?? entry.baselineVersion;
      if (known === undefined) {
        // Never built here: do not release what was already there when the trigger was set.
        entry.baselineVersion = declared;
        this.deps.log(`'${config.name}' is at version ${declared}, it builds on the next one.`);
        return;
      }
      if (declared === known || declared === entry.attemptedVersion) return;
      entry.attemptedVersion = declared;
      this.deps.log(`'${config.name}' went from version ${known} to ${declared}.`);
      await this.fire(key, "new-version");
    } catch (error) {
      this.deps.log(
        `'${config.name}' could not check its version: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private async fire(key: string, reason: TriggerReason) {
    const entry = this.armed.get(key);
    if (!entry) return;
    const { config, workflowId } = entry;
    if (this.building.has(workflowId)) {
      this.deps.log(`'${config.name}' is still building, this ${reason} was skipped.`);
      return;
    }
    this.building.add(workflowId);
    this.deps.log(`'${config.name}' starts a build (${reason}).`);
    try {
      await this.deps.runWorkflow(config, reason);
    } catch (error) {
      this.deps.log(
        `'${config.name}' could not build (${reason}): ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      this.building.delete(workflowId);
    }
  }
}
