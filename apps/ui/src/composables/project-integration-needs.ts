import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import type { ReleaseConfig } from "@pipelab/shared";
import { useAPI } from "./api";
import { useAppStore } from "../store/app";
import { useFiles } from "../store/files";
import { useConnectionsStore } from "../store/connections";
import { providerOwning } from "../utils/provider-icons";

/**
 * Which providers the selected project's workflows use that have an editor-only integration (Steam
 * and its publisher key). It reads each workflow of the project once and again only when the
 * project's workflow list changes, so the navigation can say when an integration is missing
 * without every page loading every workflow.
 */
const used = ref<Set<string>>(new Set());
let signature = "";

export const useProjectIntegrationNeeds = () => {
  const api = useAPI();
  const appStore = useAppStore();
  const fileStore = useFiles();
  const connectionsStore = useConnectionsStore();
  const { files, selectedProjectId } = storeToRefs(fileStore);

  /** The providers (by package name) whose destinations the project's workflows contain. */
  const providers = computed(() => used.value);

  const refresh = async () => {
    const projectId = selectedProjectId.value;
    const workflows = (files.value.workflows ?? []).filter((flow) => flow.project === projectId);
    const key = `${projectId}:${workflows.map((flow) => `${flow.id}@${flow.lastModified}`).join(",")}`;
    if (key === signature) return;
    signature = key;
    const editorOnly = appStore.providerDefinitions.filter((provider) =>
      provider.integrations?.some((integration) => integration.editorOnly),
    );
    const found = new Set<string>();
    await Promise.all(
      workflows.map(async (flow) => {
        try {
          const response = await api.execute("workflow:load", {
            workflowId: flow.id,
            projectId: flow.project,
          });
          if (response.type === "error") return;
          const config: ReleaseConfig = response.result;
          for (const destination of config.destinations ?? []) {
            const owner = providerOwning(editorOnly, destination.provider);
            if (owner) found.add(owner.packageName);
          }
        } catch {
          // A workflow that cannot be read just does not count.
        }
      }),
    );
    used.value = found;
  };

  /** Whether the selected project uses an editor-only integration it has no connection for. */
  const missing = computed(() => {
    const project = files.value.projects.find((item) => item.id === selectedProjectId.value);
    const connections = connectionsStore.connections?.connections ?? [];
    return [...used.value].filter((provider) => {
      const chosen = project?.integrations?.[provider];
      return !chosen || !connections.some((connection) => connection.id === chosen);
    });
  });

  watch(
    () => [selectedProjectId.value, files.value.workflows],
    () => void refresh(),
    { deep: true },
  );

  return { providers, missing, refresh };
};
