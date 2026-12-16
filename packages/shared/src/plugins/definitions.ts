import type { OpenDialogOptions } from "electron";
import type {
  ProviderReleaseDefinition,
  ProviderReleaseDescriptor,
  ReleaseFieldOption,
  ReleaseNotificationEvent,
} from "../release/types";
import type { WorkflowStepProgress, WorkflowTask } from "@pipelab/workflow-runtime";
import type {
  ControlTypeInputOptions,
  ControlTypeSelectOptions,
  ControlTypeArrayOptions,
  IconTypeImage,
  IconTypeIcon,
  PreflightResultVerified,
  PreflightResultUnverifiable,
  PreflightResultFailed,
  MainPluginDefinitionValidators,
} from "./definitions.types";

export type { PreflightFact } from "./definitions.types";

export interface PathOptions {
  filter?: RegExp;
  type?: "file" | "folder";
}

export interface ControlTypeBase {
  type: string;
}

export interface ControlTypeInput extends ControlTypeBase {
  type: "input";
  options: ControlTypeInputOptions;
}

export interface PipelabSelectOption {
  label: string;
  value: string;
}

export interface ControlTypeSelect extends ControlTypeBase {
  type: "select";
  options: ControlTypeSelectOptions;
}

export interface ControlTypeMultiSelect extends ControlTypeBase {
  type: "multi-select";
  options: ControlTypeSelectOptions;
}

export interface ControlTypeBoolean extends ControlTypeBase {
  type: "boolean";
}

export interface ControlTypeCheckbox extends ControlTypeBase {
  type: "checkbox";
}

export interface ControlTypePath extends ControlTypeBase {
  type: "path";
  options: OpenDialogOptions;
  label?: string;
  warnIfBlacklisted?: boolean;
}

export interface ControlTypeJSON extends ControlTypeBase {
  type: "json";
}

export interface ControlTypeArray extends ControlTypeBase {
  type: "array";
  options: ControlTypeArrayOptions;
}

export interface ControlTypeColor extends ControlTypeBase {
  type: "color";
}

export interface ControlTypeElectronConfigureV2 extends ControlTypeBase {
  type: "electron:configure:v2";
}

export type ControlType =
  | ControlTypeInput
  | ControlTypeSelect
  | ControlTypeMultiSelect
  | ControlTypeBoolean
  | ControlTypeCheckbox
  | ControlTypePath
  | ControlTypeJSON
  | ControlTypeArray
  | ControlTypeColor
  | ControlTypeElectronConfigureV2;

export type InputDefinition<T extends ControlType = ControlType> = {
  label: string;
  description?: string;
  validator?: () => unknown;
  required: boolean;
  control: T;
  value: unknown;
  platforms?: NodeJS.Platform[];
  onNodeUpdate?: (value: unknown, settings: InputDefinition) => void;
};

export type InputsDefinition = Record<string, InputDefinition>;
export type IconType = IconTypeImage | IconTypeIcon;
export interface IntegrationField {
  key: string;
  label: string;
  type: "text" | "password" | "file" | "directory";
  placeholder?: string;
  /** Help shown under the field, for what the placeholder cannot explain. */
  description?: string;
  /**
   * Filled in with a random id when the connection is created, kept for its whole life and never
   * shown or edited. Use it to key state that must belong to this connection alone, such as a login.
   */
  generated?: "id";
}

export interface IntegrationDefinition {
  name: string;
  /** Explains the connection under the dialog's Name field. */
  description?: string;
  /** Where to learn how to get these credentials; shown as a link next to the description. */
  helpUrl?: string;
  fields: IntegrationField[];
  /** True when the provider can check this connection's credentials (shows a Test button). */
  testable?: boolean;
  /**
   * A connection of this type is chosen once per project on its Integrations page and only fills
   * the editor's pickers (what the account owns). It is never a workflow field, never part of a
   * run, and never sent to the CLI.
   */
  editorOnly?: boolean;
}

/** Stable identity shared by a provider's main-process and renderer metadata. */
export interface ProviderIdentity {
  id: string;
  name: string;
  icon: IconType;
  description: string;
  isOfficial: boolean;
  packageName: string;
}

/** Renderer-safe provider metadata; native task factories stay in the main process. */
export interface RendererProviderMetadata extends ProviderIdentity {
  integrations?: Array<IntegrationDefinition>;
  release?: ProviderReleaseDescriptor;
}

export type WorkflowTaskFactory<TServices> = (services: TServices) => WorkflowTask<TServices>;

export type WorkflowTaskFactoryRegistry<TServices> = Record<string, WorkflowTaskFactory<TServices>>;

/**
 * Outcome of a read-only check a destination runs before any step starts.
 * Only `failed` blocks a run; `unverifiable` (offline, no cheap check) passes.
 */
export type PreflightResult =
  | PreflightResultVerified
  | PreflightResultUnverifiable
  | PreflightResultFailed;

export interface PreflightContext<TServices> {
  /** The destination step's resolved `with` inputs. */
  inputs: Record<string, unknown>;
  /** Connection fields resolved for this run, keyed by workflow alias. */
  connectionValues: Record<string, Record<string, string>>;
  services: TServices;
  signal?: AbortSignal;
}

/**
 * Must not upload, write provider state, or prompt. Throwing counts as unverifiable. Returns
 * `undefined` when nothing is left to check. The account a step references is checked once, before
 * any preflight check, by the provider's connection test, so a check must not repeat it.
 */
export type PreflightCheck<TServices> = (
  context: PreflightContext<TServices>,
) => Promise<PreflightResult | undefined>;

export type PreflightCheckRegistry<TServices> = Record<string, PreflightCheck<TServices>>;

export interface SourceCheckContext<TServices> {
  /** The source's saved settings, as edited. */
  config: Record<string, unknown>;
  services: TServices;
  signal?: AbortSignal;
}

/**
 * What a source's Test button reports: the state of its settings on this machine, as Pipelab will
 * see it at run time. Read-only; it must not prompt or write provider state.
 */
export type SourceCheck<TServices> = (
  context: SourceCheckContext<TServices>,
) => Promise<PreflightResult>;

export type SourceCheckRegistry<TServices> = Record<string, SourceCheck<TServices>>;

/** What a connection test is doing, for the UI's Test button and the run's preflight step. */
export interface ConnectionTestProgress extends WorkflowStepProgress {
  /** One line naming the current action, such as "Downloading SteamCMD". */
  message: string;
}

/**
 * A question a connection test puts to the person at the screen while it runs: open this link,
 * sign in, then paste the address the browser ends on. Answered through the host's own
 * interface, so a test can sign in without a terminal or a browser on the machine it runs on.
 */
export interface ConnectionTestPromptRequest {
  /** A short heading, such as "Sign in to Poki". */
  title: string;
  /** The link to open in a browser. */
  url: string;
  /** Why the previous answer was refused; set when the same question is asked again. */
  error?: string;
}

/** Asks the person. Resolves with what they pasted and rejects when they cancel or `signal` aborts. */
export type ConnectionTestPrompt = (
  request: ConnectionTestPromptRequest,
  signal?: AbortSignal,
) => Promise<string>;

export interface ConnectionTestContext<TServices> {
  /** The connection's own field values, keyed by integration field key. */
  values: Record<string, string>;
  services: TServices;
  signal?: AbortSignal;
}

export interface ConnectionTestPrepareContext<TServices> {
  /** The connection's own field values, keyed by integration field key. */
  values: Record<string, string>;
  /**
   * True only for the Test button, where a person is at the screen and may be sent to a browser
   * to sign in. A run's preflight is never interactive: it must not open anything.
   */
  interactive: boolean;
  services: TServices;
  /** Only aborts when the user cancels; there is no timeout. */
  signal?: AbortSignal;
  report(progress: ConnectionTestProgress): void;
  /**
   * Present only when the host can ask the person something while the test runs. The Test button
   * in the app and in `pipelab serve` can; a run's preflight never can.
   */
  prompt?: ConnectionTestPrompt;
}

/**
 * Checks one connection from its values alone. It is the Connections page's Test button and also
 * what a run does, once per connection, before any step. Must not upload or prompt.
 */
export type ConnectionTest<TServices> = (
  context: ConnectionTestContext<TServices>,
) => Promise<PreflightResult>;

/**
 * A connection test that first needs something installed. `prepare` is where that happens: it
 * reports progress and is not subject to the check's timeout, which only starts afterwards.
 */
export interface ConnectionTestDefinition<TServices> {
  prepare?: (context: ConnectionTestPrepareContext<TServices>) => Promise<void>;
  test: ConnectionTest<TServices>;
}

/** Connection tests keyed by the connection's plugin name, e.g. "@pipelab/plugin-itch". */
export type ConnectionTestRegistry<TServices> = Record<
  string,
  ConnectionTest<TServices> | ConnectionTestDefinition<TServices>
>;

export interface ConnectionDiscoveryContext<TServices> {
  /** The connection's own field values, keyed by integration field key. */
  values: Record<string, string>;
  /** What is already chosen and narrows the lookup, such as `{ appId }` for the depots of one app. */
  scope: Record<string, string>;
  services: TServices;
  signal?: AbortSignal;
}

/**
 * What a connection can reach, as choices keyed by the destination field they fill. Discovery is
 * only ever a convenience: `unavailable` leaves every field as plain manual entry.
 */
export type ConnectionDiscoveryResult =
  | { status: "ok"; options: Record<string, ReleaseFieldOption[]> }
  | {
      status: "unavailable";
      /** `not-configured`: the connection has no credential for it. `failed`: the provider refused or was unreachable. */
      kind: "not-configured" | "failed";
      /** English explanation, shown next to the fields. */
      reason: string;
    };

export type ConnectionDiscovery<TServices> = (
  context: ConnectionDiscoveryContext<TServices>,
) => Promise<ConnectionDiscoveryResult>;

/** Discovery keyed by the connection's plugin name, e.g. "@pipelab/plugin-steam". */
export type ConnectionDiscoveryRegistry<TServices> = Record<string, ConnectionDiscovery<TServices>>;

export interface NotificationSendContext {
  /** The target's saved config merged with the Connection's field values. */
  values: Record<string, string>;
  /** The rendered message. */
  message: string;
  /** What the run did, with every text already redacted, for senders that format it themselves. */
  event: ReleaseNotificationEvent;
  /** The message again with each substituted value passed through `escape`, for structured bodies. */
  render(escape?: (value: string) => string): string;
  /** Renders any other text of the target, such as an email subject, with the same variables. */
  renderTemplate(template: string, escape?: (value: string) => string): string;
  signal?: AbortSignal;
}

/** Delivers one rendered message. Throws on failure; the engine retries and never fails the run. */
export type NotificationSender = (context: NotificationSendContext) => Promise<void>;

/** Senders keyed by the notification definition ID in `release.notifications`. */
export type NotificationSenderRegistry = Record<string, NotificationSender>;

/** Complete built-in provider contribution consumed by Pipelab hosts. */
export interface ProviderDefinition<TServices = unknown> extends RendererProviderMetadata {
  release?: ProviderReleaseDefinition;
  workflowTasks?: WorkflowTaskFactoryRegistry<TServices>;
  /** Preflight checks keyed by the workflow task ID of the destination step they guard. */
  preflights?: PreflightCheckRegistry<TServices>;
  /** Checks behind a source's Test button, keyed by the source ID. */
  sourceChecks?: SourceCheckRegistry<TServices>;
  /**
   * What a source's Reconnect button does, keyed by the source ID: opens what the person signs in
   * to, then reports what was opened. It must not read or store a credential.
   */
  sourceReconnects?: SourceCheckRegistry<TServices>;
  /** Read-only credential checks keyed by connection plugin name, run from the Connections page. */
  connectionTests?: ConnectionTestRegistry<TServices>;
  /** Read-only lookups of what a connection can reach, keyed by connection plugin name. */
  connectionDiscovery?: ConnectionDiscoveryRegistry<TServices>;
  /** Delivery for each `release.notifications` definition this provider contributes. */
  notificationSenders?: NotificationSenderRegistry;
}

/** Validates provider contributions while preserving the supplied definition's concrete type. */
export const createProviderDefinition = <
  TServices,
  TDefinition extends ProviderDefinition<TServices>,
>(
  definition: TDefinition & ProviderDefinition<TServices>,
): TDefinition => definition;

export interface MainPluginDefinition<TServices = unknown> extends ProviderDefinition<TServices> {
  validators?: Array<MainPluginDefinitionValidators>;
}

export type ParamsToInput<PARAMS extends InputsDefinition> = {
  [index in keyof PARAMS]: PARAMS[index]["required"] extends true
    ? PARAMS[index]["value"]
    : PARAMS[index]["value"] | null;
};

export const createStringParam = (
  value: string,
  definition: Omit<InputDefinition<ControlTypeInput>, "value" | "control">,
) => {
  return {
    ...definition,
    control: {
      type: "input",
      options: {
        kind: "text",
      },
    },
    value: `"${value}"`,
  } satisfies InputDefinition<ControlTypeInput>;
};

export const createPasswordParam = (
  value: string,
  definition: Omit<InputDefinition<ControlTypeInput>, "value" | "control">,
) => {
  return {
    ...definition,
    control: {
      type: "input",
      options: {
        kind: "text",
        password: true,
      },
    },
    value: `"${value}"`,
  } satisfies InputDefinition<ControlTypeInput>;
};

export const createPathParam = (
  value: string | undefined,
  definition: Omit<InputDefinition<ControlTypePath>, "value">,
) => {
  return {
    ...definition,
    value: value ? `"${value}"` : value,
  } satisfies InputDefinition<ControlTypePath>;
};

export const createNumberParam = (
  value: number,
  definition: Omit<InputDefinition<ControlTypeInput>, "value" | "control">,
) => {
  return {
    ...definition,
    control: {
      type: "input",
      options: {
        kind: "number",
      },
    },
    value,
  } satisfies InputDefinition<ControlTypeInput>;
};
