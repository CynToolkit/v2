export interface WorkflowArtifactInstanceCloud {
  readonly hostedArtifactId: string;
  readonly uploadedAt: string;
  /** Anyone holding this link can download the artifact; the owner can revoke it in Cloud files. */
  readonly shareUrl?: string;
}
