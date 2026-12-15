import type { BuildHistoryEntry } from "@pipelab/shared";
import { describe, expect, it } from "vitest";
import { aggregateWorkflowArtifacts } from "./workflow-artifacts-state";

const run = (
  values: Pick<BuildHistoryEntry, "id" | "workflowId" | "projectId" | "startTime" | "artifacts"> &
    Partial<BuildHistoryEntry>,
): BuildHistoryEntry => ({
  projectName: "Project",
  status: "completed",
  steps: [],
  totalSteps: 0,
  completedSteps: 0,
  failedSteps: 0,
  cancelledSteps: 0,
  logs: [],
  createdAt: values.startTime,
  updatedAt: values.startTime,
  ...values,
});

describe("aggregateWorkflowArtifacts", () => {
  it("flattens only the selected workflow and project and sorts runs newest first", () => {
    const entries = [
      run({
        id: "older-run",
        workflowId: "flow-1",
        projectId: "project-1",
        startTime: 10,
        version: "1.0.0",
        artifacts: [
          {
            id: "old-artifact",
            path: "/artifacts/old.zip",
            size: 12,
            descriptor: { kind: "files", container: "archive" },
            stepId: "package",
            artifact: "old.zip",
          },
        ],
      }),
      run({
        id: "wrong-project",
        workflowId: "flow-1",
        projectId: "project-2",
        startTime: 30,
        artifacts: [
          {
            id: "wrong-project-artifact",
            path: "/artifacts/ignore",
            size: 1,
            descriptor: { kind: "files", container: "archive" },
            stepId: "package",
            artifact: "ignore",
          },
        ],
      }),
      run({
        id: "newer-run",
        workflowId: "flow-1",
        projectId: "project-1",
        startTime: 20,
        version: "2.0.0",
        artifacts: [
          {
            id: "new-artifact",
            descriptor: {
              kind: "application",
              platform: "windows",
              architecture: "x64",
              container: "archive",
              format: "zip",
            },
            path: "/artifacts/new.zip",
            stepId: "package",
            artifact: "windows-package",
            size: 42,
            cloud: { hostedArtifactId: "hosted-1", uploadedAt: "2026-09-01T00:00:00Z" },
          },
        ],
      }),
      run({
        id: "wrong-workflow",
        workflowId: "flow-2",
        projectId: "project-1",
        startTime: 40,
        artifacts: [
          {
            id: "wrong-workflow-artifact",
            path: "/artifacts/ignore",
            size: 1,
            descriptor: { kind: "files", container: "archive" },
            stepId: "package",
            artifact: "ignore",
          },
        ],
      }),
    ];

    const artifacts = aggregateWorkflowArtifacts(entries, "flow-1", "project-1");

    expect(artifacts.map((artifact) => artifact.runId)).toEqual(["newer-run", "older-run"]);
    expect(artifacts[0]).toMatchObject({
      id: "newer-run:new-artifact",
      runId: "newer-run",
      runDate: 20,
      releaseVersion: "2.0.0",
      displayName: "windows · zip",
      platform: "windows",
      architecture: "x64",
      format: "zip",
      kind: "application",
      size: 42,
      localPath: "/artifacts/new.zip",
      hostedArtifactId: "hosted-1",
    });
  });

  it("names the step that made an artifact when the run recorded it", () => {
    const [artifact] = aggregateWorkflowArtifacts(
      [
        run({
          id: "run-1",
          workflowId: "flow-1",
          projectId: "project-1",
          startTime: 10,
          steps: [
            {
              id: "package-linux",
              name: "package-linux",
              uses: "@pipelab/plugin-electron/package",
              status: "completed",
              logs: [],
              startTime: 0,
            },
          ],
          artifacts: [
            {
              id: "a",
              path: "/artifacts/a",
              descriptor: { kind: "application", platform: "linux", container: "directory" },
              stepId: "package-linux",
              artifact: "output",
            },
          ],
        }),
      ],
      "flow-1",
      "project-1",
    );

    expect(artifact?.sourceStep).toContain("Electron");
  });

  it("names an artifact from its descriptor instead of parsing filenames", () => {
    const [artifact] = aggregateWorkflowArtifacts(
      [
        run({
          id: "run-1",
          workflowId: "flow-1",
          projectId: "project-1",
          startTime: 10,
          artifacts: [
            {
              id: "legacy",
              path: "/artifacts/windows-x64-installer.dmg",
              size: 7,
              descriptor: { kind: "files", container: "archive" },
              stepId: "package",
              artifact: "windows-x64-installer.dmg",
            },
          ],
        }),
      ],
      "flow-1",
      "project-1",
    );

    expect(artifact).toMatchObject({ displayName: "files", kind: "files" });
    expect(artifact).not.toHaveProperty("platform");
    expect(artifact).not.toHaveProperty("architecture");
    expect(artifact).not.toHaveProperty("format");
  });

  it("omits the zero sentinel when an artifact size was not measured", () => {
    const [artifact] = aggregateWorkflowArtifacts(
      [
        run({
          id: "run-1",
          workflowId: "flow-1",
          projectId: "project-1",
          startTime: 10,
          artifacts: [
            {
              id: "runtime-artifact",
              path: "/artifacts/linux-package",
              size: 0,
              descriptor: { kind: "application", container: "directory" },
              stepId: "package",
              artifact: "output",
            },
          ],
        }),
      ],
      "flow-1",
      "project-1",
    );

    expect(artifact).not.toHaveProperty("size");
  });
});
