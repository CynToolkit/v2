/**
 * Guided tours.
 *
 * To add one:
 *  1. Give the things it points at an anchor: `<Button v-tour="'new-workflow'" />`
 *     (`import { vTour } from "@renderer/tour"`).
 *  2. Describe the steps with `createTour({ id, i18n, steps })` in `tours/` (see
 *     `first-workflow.ts`) and add the copy under `<i18n>.step-<id>-title` / `-body`
 *     in every locale.
 *  3. Mount `<TourHost :tour="myTour" />` once, inside the router, and call `myTour.start()`
 *     (or give it `appliesTo` and add it to `tours/pages.ts`: `TourBeacon` then offers it from a
 *     small pulsing badge on the control it is about).
 */
export { vTour, hasAnchor, findAnchor } from "./anchors";
export { createTour, isAnyTourRunning, resolveIndex, isActionStep, showsNext } from "./engine";
export type { Tour, TourContext, TourDefinition, TourStep } from "./engine";
export { spotlight } from "./spotlight";
export { default as TourBeacon } from "./TourBeacon.vue";
export { default as TourHost } from "./TourHost.vue";
