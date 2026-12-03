import type { UserDataOptions } from "./options.types";

export interface HistoryCommandOptions extends UserDataOptions {
  get?: string;
  limit?: number;
}
