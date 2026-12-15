import type { ShareLink } from "./share-links.types";

interface ArtifactWithCloud {
  artifact: string;
  cloud?: { shareUrl?: string };
}

/** The Pipelab Cloud share links a finished run created, one per uploaded artifact. */
export const shareLinksOf = (artifacts: readonly ArtifactWithCloud[]): ShareLink[] =>
  artifacts.flatMap(({ artifact, cloud }) =>
    cloud?.shareUrl ? [{ artifact, url: cloud.shareUrl }] : [],
  );
