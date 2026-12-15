import type { BuildHistoryEntry, ExecutionStep, LogEntry } from "@pipelab/shared";
import { nanoid } from "nanoid";
import type { WorkflowEvent } from "./run-events";
import type {
  WorkflowArtifactsArtifacts,
  RunLogGroups,
  WorkflowCancellationFeedbackResult,
  FailureFixStep,
} from "./run-detail-state.types";

export type RunDetailTranslate = (key: string, values?: Record<string, unknown>) => string;

const workflowArtifacts = (
  artifacts: Extract<WorkflowEvent, WorkflowArtifactsArtifacts>["result"]["artifacts"],
): NonNullable<BuildHistoryEntry["artifacts"]> =>
  artifacts.map((artifact) => {
    return {
      id: artifact.id,
      path: artifact.path,
      ...(typeof artifact.size === "number" && artifact.size > 0 ? { size: artifact.size } : {}),
      descriptor: artifact.descriptor,
      version: artifact.version,
      stepId: artifact.stepId,
      artifact: artifact.artifact,
      checksum: artifact.checksum,
      cloud: artifact.cloud,
    };
  });

export interface RunStepSelectionState {
  selectedStepId: string | null;
  initialSelectionMade: boolean;
  userSelectedStep: boolean;
}

export const createRunStepSelectionState = (): RunStepSelectionState => ({
  selectedStepId: null,
  initialSelectionMade: false,
  userSelectedStep: false,
});

export const resetRunStepSelectionState = (state: RunStepSelectionState) => {
  state.selectedStepId = null;
  state.initialSelectionMade = false;
  state.userSelectedStep = false;
};

/**
 * Until the reader picks a step, the selection follows the work: the step that is running, else
 * the one that failed, else the first step.
 */
export const autoSelectInitialRunStep = (state: RunStepSelectionState, steps: ExecutionStep[]) => {
  if (state.userSelectedStep || !steps.length) return;
  const active =
    steps.find((step) => step.status === "running") ??
    steps.find((step) => step.status === "failed");
  if (active) {
    state.selectedStepId = active.id;
    state.initialSelectionMade = true;
    return;
  }
  if (state.initialSelectionMade) return;
  state.selectedStepId = steps[0].id;
  state.initialSelectionMade = true;
};

export const selectRunStep = (state: RunStepSelectionState, stepId: string | null) => {
  state.selectedStepId = stepId;
  state.userSelectedStep = true;
};

export const isRunContextValid = (
  entry: Pick<BuildHistoryEntry, "projectId" | "workflowId">,
  flowId: string,
  projectId: string,
) => entry.projectId === projectId && entry.workflowId === flowId;

const mergeLogs = (current: BuildHistoryEntry["logs"], persisted: BuildHistoryEntry["logs"]) => {
  const groups = new Map<string, RunLogGroups>();
  for (const [logs, side] of [
    [current, "current"],
    [persisted, "persisted"],
  ] as const) {
    for (const log of logs) {
      const key = `${log.timestamp}:${log.source || ""}:${log.message}:${log.level}`;
      const group = groups.get(key) || { current: [], persisted: [] };
      group[side].push(log);
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .flatMap(({ current: live, persisted: stored }) => [...live, ...stored.slice(live.length)])
    .toSorted((left, right) => left.timestamp - right.timestamp);
};

const terminalStepStatuses = new Set(["completed", "failed", "skipped", "cancelled"]);

export const reconcileRunEntry = (
  current: BuildHistoryEntry,
  persisted: BuildHistoryEntry,
): BuildHistoryEntry => {
  const keepCurrentTerminal = current.status !== "running" && persisted.status === "running";
  const currentSteps = new Map(current.steps.map((step) => [step.id, step]));
  const steps = persisted.steps.map((step) => {
    const currentStep = currentSteps.get(step.id);
    if (!currentStep) return { ...step, logs: [...step.logs] };
    const currentIsTerminal = terminalStepStatuses.has(currentStep.status);
    const persistedIsTerminal = terminalStepStatuses.has(step.status);
    const currentIsNewer =
      currentIsTerminal && !persistedIsTerminal
        ? true
        : (currentStep.error?.timestamp ?? currentStep.endTime ?? 0) >
          (step.error?.timestamp ?? step.endTime ?? 0);
    const preferred = currentIsNewer ? currentStep : step;
    return {
      ...preferred,
      error: preferred.error || currentStep.error,
      phases: mergePhases(currentStep.phases, step.phases),
      logs: mergeLogs(currentStep.logs, step.logs),
    };
  });
  const base = keepCurrentTerminal ? current : persisted;
  return {
    ...base,
    status: keepCurrentTerminal ? current.status : persisted.status,
    ...(keepCurrentTerminal
      ? { endTime: current.endTime, duration: current.duration, error: current.error }
      : {}),
    steps,
    logs: mergeLogs(current.logs, persisted.logs),
  };
};

const mergePhases = (
  current: ExecutionStep["phases"],
  persisted: ExecutionStep["phases"],
): ExecutionStep["phases"] => {
  if (!current) return persisted;
  if (!persisted) return current;
  const currentById = new Map(current.map((phase) => [phase.id, phase]));
  return persisted.map((phase) => {
    const live = currentById.get(phase.id);
    if (!live) return phase;
    const liveIsTerminal = !["pending", "running"].includes(live.status);
    const persistedIsTerminal = !["pending", "running"].includes(phase.status);
    const preferred =
      liveIsTerminal && !persistedIsTerminal
        ? live
        : (live.completedAt ?? live.startedAt ?? 0) > (phase.completedAt ?? phase.startedAt ?? 0)
          ? live
          : phase;
    return {
      ...preferred,
      warnings: [...new Set([...live.warnings, ...phase.warnings])],
    };
  });
};

export const workflowCancellationFeedback = (
  result: WorkflowCancellationFeedbackResult,
  t: RunDetailTranslate,
) =>
  result.type === "success" && result.result?.result === "ko"
    ? t("run-detail.run-no-longer-active")
    : "";

/** A short path from a failure to the view where it can be fixed. */
export interface RunFailureFix {
  kind: "connections" | "deployment" | "builds" | "configuration";
  label: string;
  destinationId?: string;
  slotId?: string;
}

export interface RunFailureDiagnostic {
  id: string;
  title: string;
  category: string;
  summary: string;
  nextAction: string;
  stepId?: string;
  destination?: string;
  slotId?: string;
  rawMessage?: string;
  rawStack?: string;
  errorCode?: string;
  fix?: RunFailureFix;
}

export const runFailureArtifactSummary = (entry: BuildHistoryEntry, t: RunDetailTranslate) => {
  const count = entry.artifacts?.length ?? 0;
  return count === 0
    ? t("run-detail.no-artifacts-recorded")
    : t(count === 1 ? "run-detail.one-artifact-available" : "run-detail.artifacts-available", {
        count,
      });
};

const failureGuidance = (message: string, t: RunDetailTranslate) => {
  if (/\bEACCES\b|\bEPERM\b|access is denied/i.test(message)) {
    return {
      category: t("run-detail.category-permission"),
      summary: t("run-detail.local-access-failure"),
      nextAction: t("run-detail.check-file-permissions"),
    };
  }
  if (
    /\b403\b|forbidden|permission denied|insufficient (?:permission|scope)|not allowed/i.test(
      message,
    )
  ) {
    return {
      category: t("run-detail.category-permission"),
      summary: t("run-detail.destination-permission-failure"),
      nextAction: t("run-detail.check-destination-permissions"),
    };
  }
  if (/auth|credential|unauthori[sz]ed|\b401\b|login|sign.?in/i.test(message)) {
    return {
      category: t("run-detail.category-authentication"),
      summary: t("run-detail.authentication-failure"),
      nextAction: t("run-detail.sign-in-again"),
    };
  }
  if (/\bENOSPC\b|no space left|disk full|not enough disk space/i.test(message)) {
    return {
      category: t("run-detail.category-disk-space"),
      summary: t("run-detail.disk-space-failure"),
      nextAction: t("run-detail.free-disk-space"),
    };
  }
  if (
    /\bENOENT\b|not found|missing (?:file|tool|command)|could not find|does not exist/i.test(
      message,
    )
  ) {
    return {
      category: t("run-detail.category-missing-tool"),
      summary: t("run-detail.missing-tool-failure"),
      nextAction: t("run-detail.install-or-correct-tool"),
    };
  }
  if (
    /\bECONN|\bENOTFOUND\b|\bETIMEDOUT\b|network|fetch failed|offline|connection refused/i.test(
      message,
    ) ||
    /\b5\d{2}\b|service unavailable/i.test(message)
  ) {
    return {
      category: t("run-detail.category-connection"),
      summary: t("run-detail.connection-failure"),
      nextAction: t("run-detail.check-connection"),
    };
  }
  return {
    category: t("run-detail.category-step-failed"),
    summary: t("run-detail.step-failure"),
    nextAction: t("run-detail.review-step-logs"),
  };
};

const AUTH_PATTERN =
  /api key|credential|token|authenticat|unauthori[sz]ed|\b401\b|pipelab login|log(?:ged)? ?in|sign(?:ed)? ?in|expired|invalid (?:key|token|password|secret)|was rejected|access denied/i;
const DEPLOYMENT_SETTING_PATTERN =
  /\b(?:app ?id|depot|channel|project|branch|game|slug|username|namespace)\b|not configured|is required|missing|invalid .*\bid\b|does not exist|not found/i;

/** Picks where a failure is best fixed from what the step and message reveal. */
export const failureFix = (
  message: string,
  step: FailureFixStep | undefined,
  t: RunDetailTranslate,
): RunFailureFix | undefined => {
  if (/choose an output/i.test(message)) {
    return step?.destinationId
      ? {
          kind: "deployment",
          label: t("run-detail.choose-output"),
          destinationId: step.destinationId,
          ...(step.slotId ? { slotId: step.slotId } : {}),
        }
      : { kind: "configuration", label: t("run-detail.choose-output") };
  }
  if (AUTH_PATTERN.test(message))
    return {
      kind: "connections",
      label: t("run-detail.fix-connection"),
      ...(step?.destinationId ? { destinationId: step.destinationId } : {}),
    };
  if (step?.destinationId) {
    return DEPLOYMENT_SETTING_PATTERN.test(message)
      ? {
          kind: "deployment",
          label: step.destinationName
            ? t("run-detail.open-destination-settings", { name: step.destinationName })
            : t("run-detail.open-settings"),
          destinationId: step.destinationId,
          ...(step.slotId ? { slotId: step.slotId } : {}),
        }
      : undefined;
  }
  if (step && DEPLOYMENT_SETTING_PATTERN.test(message))
    return { kind: "builds", label: t("run-detail.review-builds") };
  return undefined;
};

export const buildRunFailureDiagnostics = (
  entry: BuildHistoryEntry,
  t: RunDetailTranslate,
): RunFailureDiagnostic[] => {
  if (entry.status !== "failed" && entry.status !== "completed-with-errors") return [];

  const diagnostics: RunFailureDiagnostic[] = [];
  const failedSteps = entry.steps.filter((step) => step.status === "failed");
  for (const step of failedSteps) {
    const delivery =
      entry.deliveries?.find((candidate) => candidate.id === step.id) ||
      entry.deliveries?.find(
        (candidate) =>
          candidate.status === "failed" &&
          candidate.destinationId === step.destinationId &&
          (!step.slotId || candidate.slotId === step.slotId),
      );
    const rawMessage = step.error?.message || delivery?.error;
    if (!rawMessage) continue;
    // A failed preflight check already names the problem; show it as is.
    const preflight = step.error?.code === "PREFLIGHT_FAILED";
    const guidance = preflight
      ? {
          category: t("run-detail.category-preflight"),
          summary: rawMessage,
          nextAction: t("run-detail.fix-destination-account"),
        }
      : failureGuidance(rawMessage, t);
    const loginCommand = rawMessage.match(/pipelab login\s+\S+/i)?.[0];
    // A message that already tells the user what to run is clearer than generic advice.
    const selfExplanatory = !loginCommand && /`[^`]+`/.test(rawMessage);
    diagnostics.push({
      id: step.id,
      title: step.name || step.id,
      category: guidance.category,
      summary: selfExplanatory ? rawMessage : guidance.summary,
      nextAction: loginCommand
        ? t("run-detail.run-command", { command: loginCommand })
        : selfExplanatory
          ? ""
          : guidance.nextAction,
      stepId: step.id,
      ...(delivery?.destinationName ||
      delivery?.destinationId ||
      step.destinationName ||
      step.destinationId
        ? {
            destination:
              delivery?.destinationName ||
              delivery?.destinationId ||
              step.destinationName ||
              step.destinationId,
          }
        : {}),
      ...(delivery?.slotId || step.slotId ? { slotId: delivery?.slotId || step.slotId } : {}),
      ...((fix) => (fix ? { fix } : {}))(
        failureFix(
          rawMessage,
          {
            destinationId: step.destinationId ?? delivery?.destinationId,
            slotId: step.slotId ?? delivery?.slotId,
            destinationName: step.destinationName ?? delivery?.destinationName,
            uses: step.uses,
          },
          t,
        ),
      ),
      ...(preflight ? {} : { rawMessage }),
      ...(step.error?.stack ? { rawStack: step.error.stack } : {}),
      ...(step.error?.code && !preflight ? { errorCode: step.error.code } : {}),
    });
  }

  // A failed preflight is already shown on its own step, with the check that failed.
  if (entry.error?.code === "PREFLIGHT_FAILED" && failedSteps.length) return diagnostics;
  if (entry.error && !failedSteps.some((step) => step.error?.message === entry.error?.message)) {
    const guidance = failureGuidance(entry.error.message, t);
    // A message that already tells the user what to run is clearer than generic advice.
    const selfExplanatory = /`[^`]+`/.test(entry.error.message);
    diagnostics.unshift({
      id: "run-setup",
      title: t("run-detail.run-setup"),
      category: guidance.category,
      summary: selfExplanatory ? entry.error.message : guidance.summary,
      nextAction: selfExplanatory ? "" : guidance.nextAction,
      ...((fix) => (fix ? { fix } : {}))(failureFix(entry.error.message, undefined, t)),
      rawMessage: entry.error.message,
      ...(entry.error.stack ? { rawStack: entry.error.stack } : {}),
      ...(entry.error.code ? { errorCode: entry.error.code } : {}),
    });
  }

  return diagnostics;
};

export const applyWorkflowEventToRunEntry = (entry: BuildHistoryEntry, event: WorkflowEvent) => {
  if (event.type === "workflow.completed") {
    const previousSteps = new Map(entry.steps.map((step) => [step.id, step]));
    entry.steps = Object.values(event.result.steps).map((resultStep) => {
      const previous = previousSteps.get(resultStep.id);
      return Object.assign(
        {
          id: resultStep.id,
          name: previous?.name || resultStep.id,
          uses: resultStep.uses,
          status: resultStep.status,
          startTime: resultStep.startedAt,
          endTime: resultStep.completedAt,
          duration: resultStep.duration,
          phases: resultStep.phases,
          diagnostics: resultStep.diagnostics,
        },
        resultStep.blockedBy?.length ? { blockedBy: resultStep.blockedBy } : {},
        { logs: previous?.logs || [], output: resultStep.outputs },
        resultStep.error
          ? {
              error: {
                message: resultStep.error.message,
                code: resultStep.error.name,
                timestamp: resultStep.completedAt,
              },
            }
          : {},
        resultStep.delivery
          ? { destinationId: resultStep.delivery.destinationId, slotId: resultStep.delivery.slotId }
          : {},
      );
    });
    entry.status = event.result.status;
    entry.endTime = event.timestamp;
    entry.duration = event.duration;
    entry.output = event.result.outputs;
    entry.artifacts = workflowArtifacts(event.result.artifacts);
    entry.deliveries = event.result.deliveries;
    entry.totalSteps = entry.steps.length;
    entry.completedSteps = entry.steps.filter((step) => step.status === "completed").length;
    entry.failedSteps = entry.steps.filter(
      (step) => step.status === "failed" || step.status === "skipped",
    ).length;
    entry.cancelledSteps = entry.steps.filter((step) => step.status === "cancelled").length;
    entry.updatedAt = event.timestamp;
    return;
  }
  if (event.type === "workflow.failed") {
    entry.status = "failed";
    entry.endTime = event.timestamp;
    entry.duration = event.duration;
    entry.error = {
      message: event.error.message,
      code: event.error.name,
      timestamp: event.timestamp,
    };
    entry.completedSteps = entry.steps.filter((step) => step.status === "completed").length;
    entry.failedSteps = entry.steps.filter(
      (step) => step.status === "failed" || step.status === "skipped",
    ).length;
    entry.cancelledSteps = entry.steps.filter((step) => step.status === "cancelled").length;
    entry.updatedAt = event.timestamp;
    return;
  }
  const step =
    "stepId" in event ? entry.steps.find((candidate) => candidate.id === event.stepId) : undefined;
  if (!step) return;

  switch (event.type) {
    case "step.started":
      step.status = "running";
      step.startTime = event.timestamp;
      return;
    case "phase.started":
    case "phase.completed":
    case "phase.skipped":
    case "phase.failed":
    case "phase.warning":
    case "phase.not-reached":
    case "phase.not-reported": {
      if (event.type === "phase.warning" && event.diagnostic) {
        step.diagnostics ??= [];
        step.diagnostics.push(event.message);
      }
      const phase = step.phases?.find((candidate) => candidate.id === event.phaseId);
      if (!phase) return;
      switch (event.type) {
        case "phase.started":
          phase.status = "running";
          phase.startedAt = event.timestamp;
          break;
        case "phase.completed":
          phase.status = "completed";
          phase.completedAt = event.timestamp;
          phase.duration = event.duration;
          if (event.message !== undefined) phase.message = event.message;
          break;
        case "phase.skipped":
          phase.status = "skipped";
          phase.completedAt = event.timestamp;
          phase.duration = event.duration;
          phase.message = event.reason;
          break;
        case "phase.failed":
          phase.status = "failed";
          phase.completedAt = event.timestamp;
          phase.duration = event.duration;
          phase.error = event.error;
          break;
        case "phase.warning":
          phase.warnings.push(event.message);
          break;
        case "phase.not-reached":
          phase.status = "not-reached";
          phase.title = event.title;
          phase.completedAt = event.timestamp;
          break;
        case "phase.not-reported":
          phase.status = "not-reported";
          phase.title = event.title;
          phase.completedAt = event.timestamp;
          break;
      }
      return;
    }
    case "step.progress": {
      const { message, percent } = event;
      // A report with neither field clears the progress.
      if (message === undefined && percent === undefined) delete step.progress;
      else
        step.progress = {
          ...(message !== undefined ? { message } : {}),
          ...(percent !== undefined ? { percent } : {}),
        };
      return;
    }
    case "step.log": {
      if (
        step.logs.some((log) => log.timestamp === event.timestamp && log.message === event.message)
      )
        return;
      const log = {
        id: nanoid(),
        timestamp: event.timestamp,
        level: event.stream === "stderr" ? ("error" as const) : ("info" as const),
        message: event.message,
        source: event.stepId,
      };
      step.logs.push(log);
      entry.logs.push(log);
      return;
    }
    case "step.completed":
      delete step.progress;
      step.status = "completed";
      step.endTime = event.timestamp;
      step.duration = event.duration;
      step.output = event.outputs;
      return;
    case "step.failed":
      delete step.progress;
      step.status = "failed";
      step.endTime = event.timestamp;
      step.duration = event.duration;
      step.error = {
        message: event.error.message,
        code: event.error.name,
        timestamp: event.timestamp,
      };
      return;
    case "step.skipped":
      delete step.progress;
      step.status = "skipped";
      step.endTime = event.timestamp;
      step.duration = 0;
      return;
  }
};

export const artifactDisplayDescription = (
  artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number],
  steps: ExecutionStep[],
  t: RunDetailTranslate,
) => steps.find((step) => step.id === artifact.stepId)?.name || t("run-detail.generated-artifact");

export const deliveryDisplayMetadata = (
  delivery: NonNullable<BuildHistoryEntry["deliveries"]>[number],
) => {
  return {
    id: delivery.destinationId,
    serviceId: delivery.destinationId,
    name: delivery.destinationName || delivery.destinationId,
  };
};

/**
 * A step that failed before it wrote anything (a hook that could not start, say) has its reason
 * only in its error. The log shows it as a line, unless the log already says it.
 */
export const stepErrorLogs = (step: ExecutionStep): LogEntry[] => {
  const message = step.error?.message;
  if (!message || step.logs.some((log) => log.level === "error" && log.message.includes(message)))
    return [];
  return [
    {
      id: `${step.id}-error`,
      timestamp: step.error?.timestamp ?? step.endTime ?? step.startTime,
      level: "error",
      message,
      source: step.id,
    },
  ];
};
