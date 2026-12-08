import { definePhases, type PhaseIds, type WorkflowPhaseRunner } from "@pipelab/workflow-runtime";

export const electronPhases = definePhases([
  { id: "prepare", title: "Check runtime and stage build" },
  { id: "install", title: "Install dependencies" },
  { id: "package", title: "Package executable" },
  { id: "patch", title: "Patch executable" },
] as const);

type ElectronPhaseId = PhaseIds<typeof electronPhases>;
export type ElectronPhaseRunner = WorkflowPhaseRunner<ElectronPhaseId>;

export const electronPrebuiltPhases = definePhases([
  { id: "prepare", title: "Download and unpack the prebuilt" },
  { id: "apply", title: "Apply the app and settings" },
  { id: "patch", title: "Patch executable" },
] as const);

type ElectronPrebuiltPhaseId = PhaseIds<typeof electronPrebuiltPhases>;
export type ElectronPrebuiltPhaseRunner = WorkflowPhaseRunner<ElectronPrebuiltPhaseId>;
