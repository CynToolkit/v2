import type { Data } from "@pipelab/shared";
import type { ExecuteWorkflowOptions } from "@pipelab/core-node";

/** Classify every IPC execution input so new UI inputs trigger review and a parity test. */
export const executionInputPolicy = {
  name: "shared workflow identifier",
  destinations: "shared run scope; CLI exposes --destination, the editor's Ship menu sends it",
  release: "UI-specific release metadata; CLI currently uses engine defaults",
  env: "UI forwards its initiating environment; CLI uses its process environment",
  connectionValues: "UI identity-backed connections; CLI has no implicit account identity",
  connectionOverrides: "shared run-scoped overrides; CLI exposes --connection",
  skipPreflight: "shared preflight policy; CLI exposes --skip-preflight",
} satisfies Record<keyof Data<"workflow:execute">, string>;

/** Classify every engine input so new execution policy must be considered across both hosts. */
export const engineExecutionOptionPolicy = {
  release: "shared release metadata; CLI exposes --release-version and --release-notes",
  workflowConfig: "CLI portable-file input; UI loads the saved workflow in the engine",
  destinations: "shared run scope the engine applies before planning; CLI exposes --destination",
  env: "UI initiating environment versus CLI process environment",
  connectionValues: "UI identity-backed connection values; CLI has no implicit account identity",
  connectionOverrides: "shared run-scoped override behavior",
  persist: "CLI-only temporary-run option; UI persists runs",
  signal: "both hosts cancel through the shared engine; CLI also accepts terminal signals",
  replay:
    "CLI portable workflow path and previous attempt; both hosts store a workflow fingerprint",
  onEvent: "host-specific event presentation over shared runtime events",
  onRunCreated: "both hosts expose the run ID when execution starts",
  logger: "host-specific logging over shared workflow diagnostics",
  skipPreflight: "shared preflight behavior; CLI exposes --skip-preflight",
} satisfies Record<keyof ExecuteWorkflowOptions, string>;

/** These Release inputs are saved in the workflow and evaluated by the same compiler in both hosts. */
export const releaseHookInputPolicy = {
  beforeBuild: "build profile input preparation",
  afterBuild: "build target output preparation",
  beforeDeploy: "deployment slot copy preparation with destination defaults",
  beforeDeployMode: "inherit defaults, run slot commands, or skip preparation hooks",
  afterDeploy: "destination follow-up after all slots publish",
  holdUploadsForHooks: "workflow-wide publish ordering",
} satisfies Record<
  | import("@pipelab/shared").ReleaseHookStage
  | keyof Pick<import("@pipelab/shared").ReleaseDestinationSlot, "beforeDeployMode">
  | keyof Pick<import("@pipelab/shared").ReleaseWorkflowSettings, "holdUploadsForHooks">,
  string
>;
