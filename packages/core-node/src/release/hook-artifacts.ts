import { RELEASE_HOOK_TASK_ID } from "@pipelab/shared";
import type {
  Workflow,
  WorkflowArtifactInstance,
  WorkflowArtifactReference,
} from "@pipelab/workflow-runtime";

const artifactKey = ({ stepId, artifact }: WorkflowArtifactReference) =>
  JSON.stringify([stepId, artifact]);

/** Keep the shipped versions of hooked outputs, or the last completed build version if nothing shipped. */
export function selectReleaseHookArtifacts(
  workflow: Workflow,
  artifacts: WorkflowArtifactInstance[],
  completedSteps: ReadonlySet<string>,
): WorkflowArtifactInstance[] {
  const lineage = new Map<string, string>();
  const buildOutputs = new Map<string, string>();
  const hidden = new Set<string>();
  for (const step of workflow.steps) {
    if (step.uses !== RELEASE_HOOK_TASK_ID || !step.artifactInputs?.input) continue;
    const input = artifactKey(step.artifactInputs.input);
    const output = artifactKey({ stepId: step.id, artifact: "output" });
    const root = lineage.get(input) ?? input;
    lineage.set(input, root);
    lineage.set(output, root);
    hidden.add(output);
    if (step.with?.stage === "afterBuild") buildOutputs.set(root, output);
  }
  if (!lineage.size) return artifacts;

  const shipped = new Set<string>();
  const shippedRoots = new Set<string>();
  for (const step of workflow.steps) {
    if (!step.delivery || !completedSteps.has(step.id)) continue;
    const output = artifactKey(step.delivery.artifact);
    const root = lineage.get(output);
    if (!root) continue;
    shipped.add(output);
    shippedRoots.add(root);
  }

  const available = new Set(artifacts.map(artifactKey));
  for (const [root, finalBuild] of buildOutputs) {
    if (!available.has(finalBuild)) continue;
    hidden.add(root);
    if (!shippedRoots.has(root)) hidden.delete(finalBuild);
  }
  for (const root of shippedRoots) hidden.add(root);
  return artifacts.filter((artifact) => {
    const key = artifactKey(artifact);
    return shipped.has(key) || !hidden.has(key);
  });
}
