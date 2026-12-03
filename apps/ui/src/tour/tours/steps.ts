import type { TourStep } from "../engine";

/** The workflow page, one area at a time, for the first-workflow tour. */
export const workflowOverviewSteps: TourStep[] = [
  { id: "source", anchors: ["workflow-source"], manual: true },
  { id: "destinations", anchors: ["workflow-destinations"], manual: true },
  { id: "ship", anchors: ["ship-button"], manual: true },
];
