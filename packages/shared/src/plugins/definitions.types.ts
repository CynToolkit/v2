import type { PipelabSelectOption } from "./definitions";

export interface ControlTypeInputOptions {
  kind: "number" | "text";
  validator?: string;
  placeholder?: string;
  password?: boolean;
}

export interface ControlTypeSelectOptions {
  options: Array<PipelabSelectOption>;
  placeholder: string;
}

export interface ControlTypeArrayOptions {
  kind: "number" | "text";
}

export interface IconTypeImage {
  type: "image";
  /**
   * base64 image
   */
  image: string;
}

export interface IconTypeIcon {
  type: "icon";
  icon: string;
}

/** One thing a check found, shown as a chip: `Edition` `Free`. The description is its tooltip. */
export interface PreflightFact {
  label: string;
  value: string;
  description?: string;
}

export interface PreflightResultVerified {
  status: "verified";
  facts?: PreflightFact[];
  /** What was confirmed, one short line each, such as "Signed in as pipelab". */
  details?: string[];
}

export interface PreflightResultUnverifiable {
  status: "unverifiable";
  reason: string;
  facts?: PreflightFact[];
}

export interface PreflightResultFailed {
  status: "failed";
  message: string;
  facts?: PreflightFact[];
}

export interface MainPluginDefinitionValidators {
  id: string;
  description: string;
  validator: (options: Record<string, unknown>) => unknown;
}
