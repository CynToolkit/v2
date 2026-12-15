import { defineStore } from "pinia";
import { ref } from "vue";
import type { Draft } from "mutative";
import { create } from "mutative";
import { klona } from "klona";
import type { FileRepo, ReleaseConfig } from "@pipelab/shared";
import { useAPI } from "@renderer/composables/api";
import { useProjectsConfig } from "@renderer/composables/useConfig";

const SELECTED_PROJECT_KEY = "pipelab:selected-project";

const readStoredProjectId = (): string | undefined => {
  try {
    return localStorage.getItem(SELECTED_PROJECT_KEY) || undefined;
  } catch {
    return undefined;
  }
};

const storeProjectId = (id: string | undefined) => {
  try {
    if (id) localStorage.setItem(SELECTED_PROJECT_KEY, id);
  } catch {
    // Persistence is a convenience; the selection still works in memory.
  }
};

export const useFiles = defineStore("files", () => {
  const api = useAPI();
  const { data: files, load, save, status, error, loaded } = useProjectsConfig();
  const selectedProjectId = ref<string | undefined>(readStoredProjectId());

  const selectProject = (id: string | undefined) => {
    selectedProjectId.value = id;
    storeProjectId(id);
  };

  const update = async (callback: (state: Draft<FileRepo>) => void) => {
    const next = create(klona(files.value), callback);
    await save(klona(next));
  };

  const removeProject = async (id: string) => {
    if ((files.value.workflows || []).some((workflow) => workflow.project === id)) {
      throw new Error(`Project '${id}' cannot be deleted while a release workflow references it.`);
    }
    await update((state) => {
      state.projects = state.projects.filter((project) => project.id !== id);
    });
  };

  /** Chooses (or with an empty id, clears) the connection a project uses for an editor-only integration. */
  const setProjectIntegration = async (
    projectId: string,
    provider: string,
    connectionId: string,
  ) => {
    await update((state) => {
      const project = state.projects.find((candidate) => candidate.id === projectId);
      if (!project) throw new Error(`Project '${projectId}' does not exist.`);
      const next = { ...project.integrations };
      if (connectionId) next[provider] = connectionId;
      else delete next[provider];
      if (Object.keys(next).length) project.integrations = next;
      else delete project.integrations;
    });
  };

  const saveWorkflow = async (flow: ReleaseConfig) => {
    const result = await api.execute("workflow:save", {
      workflowId: flow.id,
      data: flow,
      projectId: flow.project,
    });
    if (result.type === "error") throw new Error(result.ipcError);
    await load(true);
  };

  const removeWorkflow = async (id: string) => {
    const flow = files.value.workflows?.find((item) => item.id === id);
    if (flow) {
      const result = await api.execute("workflow:delete", {
        workflowId: flow.id,
        projectId: flow.project,
      });
      if (result.type === "error") throw new Error(result.ipcError);
      await load(true);
    }
  };

  return {
    files: files,
    status,
    error,
    loaded,
    selectedProjectId,
    selectProject,

    load,
    update,
    removeProject,
    setProjectIntegration,
    saveWorkflow,
    removeWorkflow,
  };
});
