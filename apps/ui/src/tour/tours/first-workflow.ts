import { createTour, type TourStep } from "../engine";
import { rememberTours } from "../seen";
import { pageTourIds } from "./pages";
import { workflowOverviewSteps } from "./steps";

const isWorkflowPage = (path: string) => /^\/workflows\/[^/]+\/[^/]+/.test(path);

/** A first workflow, end to end: each step waits for the real action in the app. */
export const firstWorkflowSteps: TourStep[] = [
  // Set the scene before pointing at anything.
  { id: "welcome", anchors: [] },
  { id: "project", anchors: ["project-selector"], manual: true },
  { id: "sidebar", anchors: ["sidebar-nav"], manual: true },
  {
    id: "workflows",
    anchors: ["nav-workflows"],
    isDone: ({ path }) => path === "/workflows" || isWorkflowPage(path),
  },
  {
    id: "new-workflow",
    anchors: ["new-workflow"],
    isDone: ({ path, has }) => has("new-workflow-wizard") || isWorkflowPage(path),
    isUndone: ({ path }) => path !== "/workflows",
  },
  {
    id: "wizard",
    anchors: ["new-workflow-wizard"],
    ring: false,
    isDone: ({ path }) => isWorkflowPage(path),
    isUndone: ({ path, has }) => path === "/workflows" && !has("new-workflow-wizard"),
  },
  // The workflow just created: read-only orientation, one thing at a time.
  ...workflowOverviewSteps,
  { id: "done", anchors: [] },
];

/**
 * Record that the person is past onboarding. Someone who declines (or leaves) the tour does not
 * want walkthroughs either, so every page tour counts as seen and its beacon stays quiet.
 * Finishing leaves them new: they show a pulsing beacon on their page.
 */
export const finishOnboarding = (declined: boolean) =>
  rememberTours(declined ? pageTourIds : [], { onboarded: true });

export const firstWorkflowTour = createTour({
  id: "first-workflow",
  i18n: "onboarding",
  steps: firstWorkflowSteps,
  onFinish: (reason) => finishOnboarding(reason === "skipped"),
});
