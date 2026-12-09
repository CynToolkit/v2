import type { ConstructExportType } from "./export-types";
import type { ArtifactDescriptor } from "@pipelab/shared";
import type { Availability } from "@pipelab/shared";

export interface ConstructTargets {
  id: string;
  buildType: "web" | "desktop";
  exportType: ConstructExportType;
  /** Folder of the unzipped export that holds this target's build; see `ConstructExportDefinition`. */
  archiveSubdirectory?: string;
  output: ArtifactDescriptor;
  isAvailable: () => Availability;
}
