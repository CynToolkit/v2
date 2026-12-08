/// <reference path="./declarations.d.ts" />
import { createProviderDefinition } from "@pipelab/shared";
import type { ReleaseProducerDefinition } from "@pipelab/shared";
import { electronWorkflowTaskFactories } from "./package-v2";
import { electronPhases, electronPrebuiltPhases } from "./phases";
import {
  electronMetadata,
  electronPrebuiltProducerDescriptor,
  electronProducerDescriptor,
  electronTargetInputs,
} from "./metadata";
import { ELECTRON_PREBUILT_TASK_ID, electronPrebuiltWorkflowTaskFactories } from "./prebuilt-task";

export { electronTargetInputs };

const electronProducer: ReleaseProducerDefinition = {
  ...electronProducerDescriptor,
  validate: () => [],
  compile: (input, config) => ({
    steps: config.targets
      .filter((target) => target.enabled)
      .map((target) => ({
        id: `${config.id}-${target.id}`,
        uses: "@pipelab/plugin-electron/electron:package:v2",
        phases: electronPhases,
        needs: [input.reference.stepId],
        artifactInputs: { "input-folder": input.reference },
        with: { ...config.config, ...target.config, ...electronTargetInputs(target.id) },
        artifacts: {
          "electron-build": {
            descriptor: electronProducer.targets.find((candidate) => candidate.id === target.id)!
              .output!,
          },
        },
      })),
    artifacts: Object.fromEntries(
      config.targets
        .filter((target) => target.enabled)
        .map((target) => [
          target.id,
          {
            reference: { stepId: `${config.id}-${target.id}`, artifact: "electron-build" },
            descriptor: electronProducer.targets.find((candidate) => candidate.id === target.id)!
              .output!,
          },
        ]),
    ),
  }),
};

const electronPrebuiltProducer: ReleaseProducerDefinition = {
  ...electronPrebuiltProducerDescriptor,
  validate: () => [],
  compile: (input, config) => {
    const enabled = config.targets.filter((target) => target.enabled);
    const outputOf = (id: string) =>
      electronPrebuiltProducerDescriptor.targets.find((candidate) => candidate.id === id)!.output!;
    return {
      steps: enabled.map((target) => ({
        id: `${config.id}-${target.id}`,
        uses: ELECTRON_PREBUILT_TASK_ID,
        phases: electronPrebuiltPhases,
        needs: [input.reference.stepId],
        artifactInputs: { "input-folder": input.reference },
        with: { ...config.config, ...target.config, ...electronTargetInputs(target.id) },
        artifacts: { "electron-build": { descriptor: outputOf(target.id) } },
      })),
      artifacts: Object.fromEntries(
        enabled.map((target) => [
          target.id,
          {
            reference: { stepId: `${config.id}-${target.id}`, artifact: "electron-build" },
            descriptor: outputOf(target.id),
          },
        ]),
      ),
    };
  },
};

export const provider = createProviderDefinition({
  ...electronMetadata,
  release: { producers: [electronProducer, electronPrebuiltProducer] },
  workflowTasks: { ...electronWorkflowTaskFactories, ...electronPrebuiltWorkflowTaskFactories },
});

export { electronWorkflowTaskFactories, electronPrebuiltWorkflowTaskFactories };
export default provider;
