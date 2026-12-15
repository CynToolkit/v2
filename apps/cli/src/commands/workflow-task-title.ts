import {
  PREFLIGHT_TASK_ID,
  RELEASE_BEFORE_BUILD_TASK_ID,
  RELEASE_HOOK_TASK_ID,
} from "@pipelab/shared";
import type { WorkflowStep, WorkflowStepProgress } from "@pipelab/workflow-runtime";

const providerNames: Record<string, string> = {
  construct: "Construct",
  electron: "Desktop app",
  itch: "itch.io",
  poki: "Poki",
  steam: "Steam",
};

const titleWords = (value: string) =>
  value
    .replace(/[:/_-]+/g, " ")
    .replace(/\bv\d+\b/gi, (version) => version.toUpperCase())
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();

const providerFromUse = (uses: string) => {
  const packageName = uses.match(/\/plugin-([^/]+)/)?.[1]?.toLowerCase();
  return (
    (packageName && providerNames[packageName]) || (packageName ? titleWords(packageName) : "")
  );
};

export const workflowStepTitle = (
  step: Pick<WorkflowStep, "id" | "uses" | "delivery" | "with">,
) => {
  if (step.uses === PREFLIGHT_TASK_ID) return "Preflight checks";
  if (step.uses === RELEASE_BEFORE_BUILD_TASK_ID) return "Run beforeBuild hook";
  if (step.uses === RELEASE_HOOK_TASK_ID) {
    switch (step.with?.stage) {
      case "afterBuild":
        return "Run after-build hook";
      case "beforeDeploy":
        return "Run before-deployment hook";
      case "afterDeploy":
        return "Run after-deployment hook";
      default:
        return "Run release hook";
    }
  }
  const useName = step.uses.split("/").at(-1) || step.id;
  const provider = providerFromUse(step.uses);

  if (step.delivery || /-destination-.+-(output|upload)$/.test(step.id)) {
    return provider ? `Upload to ${provider}` : "Upload release files";
  }

  if (useName === "export-construct-project") return "Export Construct project";
  if (useName === "unzip") return "Extract build files";
  if (useName.startsWith("electron:package")) {
    const target = step.id.match(/-(linux|windows|macos)-([^-]+)$/i);
    return target
      ? `Build desktop app (${titleWords(target[1])} ${target[2].toLowerCase()})`
      : "Build desktop app";
  }

  const readableUse = titleWords(useName);
  return readableUse || titleWords(step.id);
};

/** What a running step reports, as it reads after the step's title: "Uploading to Steam 92%". */
export const formatWorkflowStepProgress = (progress: WorkflowStepProgress) =>
  [progress.message, progress.percent === undefined ? undefined : `${progress.percent}%`]
    .filter(Boolean)
    .join(" ");
