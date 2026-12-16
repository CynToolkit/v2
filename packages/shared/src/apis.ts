import type {
  ConnectionDiscoveryResult,
  ConnectionTestPromptRequest,
  ConnectionTestProgress,
  PreflightResult,
} from "./plugins/definitions";
import type { AuthError } from "@supabase/supabase-js";
import type { AppConfig, ConnectionsConfig } from "./config.schema";
import type { FileRepo } from "./config/projects-definition";
import type {
  ReleaseCatalog,
  ReleaseConfig,
  ReleasePlan,
  ProducerInspection,
  ReleaseFieldOption,
  ValidationIssue,
} from "./release/types";
import type { BuildHistoryResponse, BuildHistoryStorageInfo, DashboardRun } from "./build-history";
export interface ReleaseSourceInspection {
  version?: string;
  issues?: ValidationIssue[];
  fieldOptions?: Record<string, ReleaseFieldOption[]>;
}

/** A question a running connection test is waiting on; answer it with `connection:test:answer`. */
export interface ConnectionTestPromptEvent extends ConnectionTestPromptRequest {
  id: string;
}

export interface ConnectionTestAnswerInput {
  id: string;
  /** What the person pasted; leave it out to cancel the question (and so the test). */
  value?: string;
}

export interface AuthErrorResult {
  error: AuthError | null;
}

export interface AuthInvokeError {
  message?: string;
}

export interface AuthInvokeResult {
  data: unknown;
  error: AuthInvokeError | null;
}

/**
 * `visitor`: Construct accepted the profile but as nobody, on its free licence. `not-authenticated`:
 * it gave no session at all.
 */
export type BrowserProfileAuthStatus =
  | "authenticated"
  | "visitor"
  | "not-authenticated"
  | "unknown";

export interface BrowserProfileCandidate {
  browser: string;
  profileName: string;
  path: string;
  isDefault: boolean;
  addonCount: number | null;
  authStatus: BrowserProfileAuthStatus;
  lastUpdatedAt: number | null;
  score: number | null;
  usable: boolean;
  reason?: string;
}

import type { EndEvent } from "./ipc.types";

export type ReleaseChannel = "stable" | "beta" | "dev";
export type IpcDefinition = {
  "fs:read": [
    // input
    FsReadInput,
    EndEvent<FsReadEvent>,
  ];
  "fs:remove": [
    // input
    FsReadInput,
    EndEvent<boolean>,
  ];
  "fs:write": [
    // input
    FsWriteInput,
    EndEvent<FsWriteEvent>,
  ];
  "fs:rm": [
    // input
    FsRmInput,
    EndEvent<FsWriteEvent>,
  ];
  "fs:listDirectory": [
    // input
    FsReadInput,
    EndEvent<FsListDirectoryEvent>,
  ];
  "fs:createDirectory": [FsReadInput, EndEvent<FsWriteEvent>];
  "fs:getRoots": [void, EndEvent<FsGetRootsEvent>];
  "fs:isPathBlacklisted": [FsReadInput, EndEvent<FsIsPathBlacklistedEvent>];
  "fs:checkCleanup": [FsReadInput, EndEvent<FsCleanupCheckEvent>];
  "fs:getHomeDirectory": [void, EndEvent<FsReadInput>];
  "shell:openPath": [FsReadInput, EndEvent<void>];
  "dialog:showOpenDialog": [
    // input
    Electron.OpenDialogOptions,
    EndEvent<OpenDialogResult>,
  ];
  "dialog:showSaveDialog": [
    // input
    Electron.SaveDialogOptions,
    EndEvent<SaveDialogResult>,
  ];
  "providers:metadata:get": [void, EndEvent<ProvidersMetadataGetEvent>];

  "settings:load": [void, EndEvent<AppConfig>];
  "settings:save": [SettingsSaveInput, EndEvent<"ok">];
  "settings:reset": [SettingsResetInput, EndEvent<"ok">];

  "connections:load": [void, EndEvent<ConnectionsConfig>];
  "connections:save": [ConnectionsSaveInput, EndEvent<ConnectionsSaveResult>];
  "connections:reset": [SettingsResetInput, EndEvent<"ok">];
  "construct:profiles:discover": [
    ConstructProfilesDiscoverInput,
    EndEvent<BrowserProfileCandidate[]>,
  ];

  "projects:load": [void, EndEvent<FileRepo>];
  "projects:save": [ProjectsSaveInput, EndEvent<"ok">];
  "projects:reset": [SettingsResetInput, EndEvent<"ok">];

  "workflow:load": [WorkflowLoadInput, EndEvent<ReleaseConfig>];
  "release:catalog:get": [void, EndEvent<ReleaseCatalog>];
  "release:source:inspect": [ReleaseSourceInspectInput, EndEvent<ReleaseSourceInspection>];
  /** Reports the state of a source's settings on this machine; never throws. */
  "release:source:test": [ReleaseSourceTestInput, EndEvent<PreflightResult>];
  /** Opens what a source's settings sign in to, for the person to sign in again; never throws. */
  "release:source:reconnect": [ReleaseSourceTestInput, EndEvent<PreflightResult>];
  "release:producer:inspect": [ReleaseProducerInspectInput, EndEvent<ProducerInspection>];
  "release:validate": [ReleaseValidateInput, EndEvent<ReleaseValidateEvent>];
  "release:plan": [ReleasePlanInput, EndEvent<ReleasePlan>];
  "release:resolve-defaults": [ReleaseValidateInput, EndEvent<ReleaseConfig>];
  /** Read-only credential check for a connection; never throws, unsupported types are unverifiable. */
  "connection:test": [
    ConnectionTestInput,
    (
      | { type: "progress"; data: ConnectionTestProgress }
      /** The test waits for the person to answer; a new prompt replaces the previous one. */
      | { type: "prompt"; data: ConnectionTestPromptEvent }
      /** The prompt no longer needs an answer: it was answered elsewhere or the test moved on. */
      | { type: "prompt-closed"; data: { id: string } }
      | EndEvent<PreflightResult>
    ),
  ];
  /** Answers (or cancels) the question a running `connection:test` is waiting on. */
  "connection:test:answer": [ConnectionTestAnswerInput, EndEvent<"ok">];
  /** Read-only lookup of what a connection can reach; never throws, failures are `unavailable`. */
  "connection:discover": [ConnectionDiscoverInput, EndEvent<ConnectionDiscoveryResult>];
  /**
   * The last verified or failed result for each requested hash, from the Test button or a run's
   * preflight. Results never expire: a newer test or preflight of the same values replaces them.
   */
  "connection:test-states": [
    ConnectionTestStatesInput,
    EndEvent<Record<string, ConnectionTestState>>,
  ];
  "workflow:save": [WorkflowSaveInput, EndEvent<"ok">];
  "workflow:delete": [WorkflowLoadInput, EndEvent<"ok">];
  /** Applies the workflow's saved retention policy now; returns what was removed. */
  "workflow:retention:apply": [WorkflowLoadInput, EndEvent<WorkflowRetentionApplyEvent>];
  "workflow:execute": [
    WorkflowExecuteInput,
    (
      | WorkflowExecuteEventWorkflowEvent
      | WorkflowExecuteEventWorkflowRun
      | EndEvent<WorkflowExecuteEvent>
    ),
  ];
  "workflow:cancel": [WorkflowExecuteEventWorkflowRunData, EndEvent<WorkflowCancelEvent>];
  "pipelab-cloud:artifact-download-url": [
    PipelabCloudArtifactDownloadUrlInput,
    EndEvent<PipelabCloudArtifactDownloadUrlEvent>,
  ];

  // Build History APIs
  "build-history:save": [BuildHistorySaveInput, EndEvent<WorkflowCancelEvent>];
  "build-history:get": [BuildHistoryGetInput, EndEvent<BuildHistoryGetEvent>];
  "build-history:get-all": [BuildHistoryGetAllInput, EndEvent<BuildHistoryResponse>];
  "build-history:update": [BuildHistoryUpdateInput, EndEvent<WorkflowCancelEvent>];
  "build-history:delete": [BuildHistoryGetInput, EndEvent<WorkflowCancelEvent>];
  "build-history:clear": [void, EndEvent<WorkflowCancelEvent>];
  "dashboard:get-runs": [{ projectId: string }, EndEvent<{ runs: DashboardRun[] }>];
  "build-history:clear-by-project": [
    BuildHistoryClearByProjectInput,
    EndEvent<WorkflowCancelEvent>,
  ];
  "build-history:get-storage-info": [void, EndEvent<BuildHistoryStorageInfo>];
  "agents:get": [void, EndEvent<AgentsGetEvent>];
  "auth:getUser": [void, EndEvent<AuthGetUserEvent>];
  "auth:getCloudAccessToken": [void, EndEvent<AuthGetCloudAccessTokenEvent>];
  "auth:signInWithPassword": [AuthSignInWithPasswordInput, EndEvent<AuthPasswordResult>];
  "auth:signUp": [AuthSignInWithPasswordInput, EndEvent<AuthPasswordResult>];
  "auth:signOut": [void, EndEvent<void>];
  "auth:resetPasswordForEmail": [AuthResetPasswordForEmailInput, EndEvent<AuthErrorResult>];
  "auth:invoke": [AuthInvokeInput, EndEvent<AuthInvokeResult>];
  "agent:version:get": [void, EndEvent<AgentVersionGetEvent>];
  "system:packages:cleanup": [void, EndEvent<boolean>];
  "startup:progress": [void, StartupProgressEventProgress | StartupProgressEventDone];
};

export type Channels = keyof IpcDefinition;

/** Channels the Electron shell can answer natively instead of the agent. */
export type ShellChannel = "dialog:showOpenDialog" | "dialog:showSaveDialog" | "shell:openPath";

export type Data<KEY extends Channels> = IpcDefinition[KEY][0];
export type Events<KEY extends Channels> = IpcDefinition[KEY][1];
export type End<KEY extends Channels> = Extract<IpcDefinition[KEY][1], EndEventShape>["data"];

export type { RequestId } from "./ipc.types";
export type {
  ConnectionDiscoverInput,
  ConnectionTestInput,
  ConnectionTestState,
  ConnectionTestStatesInput,
  FsDirectoryEntry,
  FsRoot,
  ReleaseSourceTestInput,
  ConnectionsSaveResult,
} from "./apis.types";
import type {
  FsReadInput,
  FsReadEvent,
  FsWriteInput,
  FsWriteEvent,
  FsRmInput,
  FsListDirectoryEvent,
  FsGetRootsEvent,
  FsIsPathBlacklistedEvent,
  FsCleanupCheckEvent,
  ProvidersMetadataGetEvent,
  SettingsSaveInput,
  SettingsResetInput,
  ConnectionsSaveInput,
  ConnectionsSaveResult,
  ConstructProfilesDiscoverInput,
  ProjectsSaveInput,
  WorkflowLoadInput,
  ReleaseSourceInspectInput,
  ReleaseSourceTestInput,
  ReleaseProducerInspectInput,
  ReleaseValidateInput,
  ReleasePlanInput,
  ReleaseValidateEvent,
  ConnectionDiscoverInput,
  ConnectionTestInput,
  ConnectionTestState,
  ConnectionTestStatesInput,
  WorkflowSaveInput,
  WorkflowRetentionApplyEvent,
  WorkflowExecuteInput,
  WorkflowExecuteEventWorkflowEvent,
  WorkflowExecuteEventWorkflowRunData,
  WorkflowExecuteEventWorkflowRun,
  WorkflowExecuteEvent,
  WorkflowCancelEvent,
  PipelabCloudArtifactDownloadUrlInput,
  PipelabCloudArtifactDownloadUrlEvent,
  BuildHistorySaveInput,
  BuildHistoryGetInput,
  BuildHistoryGetEvent,
  BuildHistoryGetAllInput,
  BuildHistoryUpdateInput,
  BuildHistoryClearByProjectInput,
  AgentsGetEvent,
  AuthGetUserEvent,
  AuthGetCloudAccessTokenEvent,
  AuthSignInWithPasswordInput,
  AuthPasswordResult,
  AuthResetPasswordForEmailInput,
  AuthInvokeInput,
  AgentVersionGetEvent,
  StartupProgressEventProgress,
  StartupProgressEventDone,
  EndEventShape,
} from "./apis.types";
import type { OpenDialogResult } from "./preload.types";
import type { SaveDialogResult } from "./preload.types";

// type Output = End<'fs:openFolder'>
