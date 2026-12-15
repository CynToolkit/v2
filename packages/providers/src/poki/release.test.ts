import { describe, expect, it } from "vitest";
import pokiPlugin, { createPokiUploadTask, WORKFLOW_TASK_ID } from "./index";
import { partialDouble } from "@pipelab/shared/test-doubles";

describe("Poki Release registry", () => {
  it("keeps the destination and task without legacy node metadata", () => {
    expect("nodes" in pokiPlugin).toBe(false);
    expect(pokiPlugin.release?.destinations?.map((destination) => destination.id)).toContain(
      "@pipelab/plugin-poki/destination",
    );
    expect(createPokiUploadTask).toBeTypeOf("function");
    expect(WORKFLOW_TASK_ID).toBe("@pipelab/plugin-poki/poki-upload");
    expect(Object.keys(pokiPlugin.workflowTasks ?? {})).toEqual([WORKFLOW_TASK_ID]);
  });

  it("takes the version name and notes from the release details", () => {
    const destination = pokiPlugin.release?.destinations?.[0];
    const compile = (variables: Record<string, unknown>) =>
      destination?.compile(
        partialDouble({ reference: { stepId: "build" } }),
        partialDouble({ id: "d", config: { project: "game" }, slots: [] }),
        partialDouble({ id: "s", config: {} }),
        partialDouble({ host: {}, variables }),
      )[0].with;
    expect(compile({ version: "1.2.0", releaseNotes: "Fixes" })).toMatchObject({
      project: "game",
      name: "1.2.0",
      notes: "Fixes",
    });
    expect(compile({ version: "1.2.0", releaseNotes: " " })).toMatchObject({ notes: "1.2.0" });
  });

  it("requires an account connection and a project", () => {
    const destination = pokiPlugin.release?.destinations?.[0];
    const codes = (config: Record<string, string>) =>
      destination
        ?.validate(
          partialDouble({ id: "d", config, slots: [] }),
          partialDouble({ host: { platform: "linux", architecture: "x64" } }),
        )
        .map((issue) => issue.code);
    expect(codes({})).toEqual(["poki.account.required", "poki.project.required"]);
    expect(codes({ accountConnectionId: "studio", project: "game" })).toEqual([]);
  });
});
