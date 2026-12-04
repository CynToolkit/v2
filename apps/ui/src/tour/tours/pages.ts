import { createTour, type TourContext, type TourStep } from "../engine";
import { rememberTours } from "../seen";

const workflowTab = (tab: string) => (path: string) =>
  new RegExp(`^/workflows/[^/]+/[^/]+/${tab}/?$`).test(path);
const isConfiguration = (path: string) => /^\/workflows\/[^/]+\/[^/]+\/?$/.test(path);

type Has = TourContext["has"];

/**
 * A walkthrough of one page, offered from a beacon on the control it is about (`beacon`) and from
 * Help & Support. A string step is a read-only card on the anchor of the same name.
 */
const pageTour = (
  id: string,
  where: { beacon: string; nav?: string },
  appliesTo: (path: string, has: Has) => boolean,
  steps: Array<TourStep | string>,
) =>
  createTour({
    id: `page-${id}`,
    i18n: "onboarding",
    steps: steps.map((step) =>
      typeof step === "string" ? { id: step, anchors: [step], manual: true } : step,
    ),
    appliesTo: ({ path, has }) => appliesTo(path, has),
    beacon: [where.beacon],
    nav: where.nav ? [where.nav] : undefined,
    onFinish: () => rememberTours([`page-${id}`]),
  });

/**
 * Create an account. The two dialogs are told apart by their anchors: the person is on the
 * integration list, then on the credentials form, then back on the page with a saved account.
 */
const connections = pageTour(
  "connections",
  { beacon: "connections-add", nav: "nav-connections" },
  (path) => path.startsWith("/connections"),
  [
    {
      id: "connections-add",
      anchors: ["connections-add"],
      isDone: ({ has }) => has("add-connection-dialog") || has("connect-dialog"),
    },
    {
      id: "add-connection-dialog",
      anchors: ["add-connection-dialog"],
      ring: false,
      isDone: ({ has }) => has("connect-dialog"),
      isUndone: ({ has }) => !has("add-connection-dialog") && !has("connect-dialog"),
    },
    {
      id: "connect-dialog",
      anchors: ["connect-dialog"],
      ring: false,
      isDone: ({ has }) =>
        !has("connect-dialog") && !has("add-connection-dialog") && has("connections-first"),
      // Cancelling goes back to the list; closing it with nothing saved leaves nothing to show.
      isUndone: ({ has }) =>
        !has("connect-dialog") && (has("add-connection-dialog") || !has("connections-first")),
    },
    { id: "connections-first", anchors: ["connections-first"], manual: true },
  ],
);

/** Add a build, see that it is unused, then wire a destination to it. */
const builds = pageTour(
  "builds",
  { beacon: "builds-add", nav: "tab-builds" },
  (path, has) => workflowTab("builds")(path) && has("builds-first"),
  [
    { id: "builds-first", anchors: ["builds-first"], manual: true },
    {
      id: "builds-add",
      anchors: ["builds-add"],
      isDone: ({ has }) => has("add-build-dialog"),
    },
    {
      id: "add-build-dialog",
      anchors: ["add-build-dialog"],
      ring: false,
      isDone: ({ has }) => has("builds-new") && !has("add-build-dialog"),
      // Cancelled: nothing was added, so go back to the button.
      isUndone: ({ has }) => !has("add-build-dialog") && !has("builds-new"),
    },
    // A Bundle opens its settings by itself, to choose what it zips; other builds skip this step.
    {
      id: "build-settings-dialog",
      anchors: ["build-settings-dialog"],
      ring: false,
      isDone: ({ has }) => !has("build-settings-dialog"),
    },
    {
      id: "builds-new",
      anchors: ["builds-new"],
      manual: true,
      isUndone: ({ has }) => has("build-settings-dialog"),
    },
    {
      id: "tab-configuration",
      anchors: ["tab-configuration"],
      isDone: ({ path }) => isConfiguration(path),
    },
    { id: "workflow-destinations", anchors: ["workflow-destinations"], manual: true },
  ],
);

/** Add a destination, open it, and choose which output it publishes. */
const destinations = pageTour(
  "workflow-configuration",
  { beacon: "add-destination", nav: "tab-configuration" },
  (path) => isConfiguration(path),
  [
    {
      id: "add-destination",
      anchors: ["add-destination"],
      isDone: ({ has }) => has("add-destination-dialog") || has("destination-new"),
    },
    {
      id: "add-destination-dialog",
      anchors: ["add-destination-dialog"],
      ring: false,
      isDone: ({ has }) => has("destination-new") && !has("add-destination-dialog"),
      isUndone: ({ has }) => !has("add-destination-dialog") && !has("destination-new"),
    },
    {
      id: "destination-toggle",
      anchors: ["destination-toggle"],
      isDone: ({ has }) => has("slot-output"),
      isUndone: ({ has }) => !has("destination-toggle") && !has("slot-output"),
    },
    {
      id: "slot-output",
      anchors: ["slot-output"],
      // The picker disappears once an output is chosen.
      isDone: ({ has }) => !has("slot-output"),
      manual: true,
    },
    { id: "destination-new", anchors: ["destination-new"], manual: true },
  ],
);

export const pageTours = [
  pageTour(
    "dashboard",
    { beacon: "dashboard-attention", nav: "nav-dashboard" },
    (path, has) => path === "/dashboard" && has("dashboard-attention"),
    ["dashboard-attention", "dashboard-stats", "dashboard-workflows"],
  ),
  connections,
  destinations,
  builds,
  // Only worth explaining once there is a run to look at; it then points at the latest one.
  pageTour(
    "runs",
    { beacon: "runs-first" },
    (path, has) => workflowTab("runs")(path) && has("runs-first"),
    ["runs-first", "runs-switch"],
  ),
];

export const pageTourIds = pageTours.map(({ definition }) => definition.id);

/** The page tour for the screen the person is on, if there is one. */
export const pageTourFor = (ctx: TourContext) =>
  pageTours.find(({ definition }) => definition.appliesTo?.(ctx));
