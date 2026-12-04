import { computed, ref, shallowReactive, type ComputedRef, type Ref } from "vue";
import { findAnchor } from "./anchors";

/** What a step can look at to decide whether the person has done what it asked. */
export interface TourContext {
  path: string;
  /** Is the anchor on screen? */
  has: (anchor: string) => boolean;
}

export interface TourStep {
  /** Unique in the tour. Copy lives at `<tour i18n>.step-<id>-title` and `-body`. */
  id: string;
  /** Anchors to spotlight; the first one on screen wins. None: a centred, text-only step. */
  anchors: string[];
  /** The step completes by itself once the person has done the thing. */
  isDone?: (ctx: TourContext) => boolean;
  /** Undoing the previous step (e.g. closing a dialog) sends the tour back to it. */
  isUndone?: (ctx: TourContext) => boolean;
  /** Outline the anchor? On by default; turn it off for containers such as dialogs. */
  ring?: boolean;
  /** Also offer a Next button. Without `isDone` a step is manual by definition. */
  manual?: boolean;
  /**
   * Where the card sits. Docked at the bottom by default (it hops to the top by itself if the
   * highlighted control is underneath); a step without anchors is a big, centred card.
   */
  placement?: Placement;
}

export type Placement = "bottom" | "top" | "center";

export interface TourDefinition {
  id: string;
  /** i18n prefix of the step copy. */
  i18n: string;
  steps: TourStep[];
  /** Called once when the tour ends, whether it was finished or skipped. */
  onFinish?: (reason: "completed" | "skipped") => void | Promise<void>;
  /**
   * Is this the tour for the screen the person is on? A page tour that holds here gets a
   * beacon (see `TourBeacon`); it never starts by itself.
   */
  appliesTo?: (ctx: TourContext) => boolean;
  /** Anchors the beacon sits on: the control the walkthrough is about. The first on screen wins. */
  beacon?: string[];
  /** Navigation entries that lead to this walkthrough's page; they get a marker while it is new. */
  nav?: string[];
}

export interface Tour {
  definition: TourDefinition;
  isActive: Ref<boolean>;
  index: Ref<number>;
  step: ComputedRef<TourStep | undefined>;
  /** The element the current step points at, if it is on screen. */
  target: ComputedRef<Element | undefined>;
  total: number;
  start: () => void;
  /** Leave the tour early. */
  stop: () => void;
  /** Close without reporting: another tour is taking over. */
  cancel: () => void;
  next: () => void;
  /** Move to wherever the person actually is. Call when the route or anchors change. */
  sync: (ctx: TourContext) => void;
}

/** Is the person expected to act on the page, rather than press Next? */
export const isActionStep = (step: TourStep) => step.isDone !== undefined;
/** Does the step show a Next button? */
export const showsNext = (step: TourStep) => step.manual === true || !isActionStep(step);

/** Where a step's card goes. */
export const placementOf = (step: TourStep): Placement =>
  step.placement ?? (step.anchors.length ? "bottom" : "center");

/** Skips every finished step, and steps back over undone ones. */
export const resolveIndex = (index: number, ctx: TourContext, steps: readonly TourStep[]) => {
  let next = index;
  while (next > 0 && steps[next]?.isUndone?.(ctx)) next -= 1;
  while (next < steps.length - 1 && steps[next]?.isDone?.(ctx)) next += 1;
  return next;
};

// One tour at a time: they would fight over locking the app.
const running = shallowReactive(new Set<Tour>());
/** Is any tour on screen? Reactive. */
export const isAnyTourRunning = () => running.size > 0;

export const createTour = (definition: TourDefinition): Tour => {
  const { steps } = definition;
  const isActive = ref(false);
  const index = ref(0);
  const step = computed(() => steps[index.value]);
  const target = computed(() => (step.value ? findAnchor(step.value.anchors) : undefined));

  const cancel = () => {
    isActive.value = false;
    running.delete(tour);
  };
  const finish = (reason: "completed" | "skipped") => {
    if (!isActive.value) return;
    cancel();
    void Promise.resolve(definition.onFinish?.(reason)).catch(() => undefined);
  };

  const tour: Tour = {
    definition,
    isActive,
    index,
    step,
    target,
    total: steps.length,
    start() {
      // Already running: keep the person's place.
      if (isActive.value) return;
      for (const other of running) if (other !== tour) other.cancel();
      index.value = 0;
      isActive.value = true;
      running.add(tour);
    },
    stop: () => finish("skipped"),
    cancel,
    next() {
      if (index.value >= steps.length - 1) finish("completed");
      else index.value += 1;
    },
    sync(ctx) {
      if (isActive.value) index.value = resolveIndex(index.value, ctx, steps);
    },
  };
  return tour;
};
