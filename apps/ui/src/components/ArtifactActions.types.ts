export interface ArtifactActionsProps {
  /** Names the artifact for assistive technology. */
  name: string;
  /** Where the artifact is on this machine, when it is. */
  path?: string;
  /** The Pipelab Cloud copy, when there is one. */
  hostedArtifactId?: string;
}
