import { shallowReactive, type Directive } from "vue";

/**
 * Elements a tour can point at, registered by name with `v-tour="'name'"`.
 *
 * Tours never query the DOM by class or id: components opt in with a stable anchor, and the
 * registry is reactive, so a tour reacts when an anchor appears (a dialog opens) or goes away.
 * If two live elements share a name, the last one mounted wins.
 */
const anchors = shallowReactive(new Map<string, Element>());

export const vTour: Directive<Element, string | undefined> = {
  mounted(el, { value }) {
    if (value) anchors.set(value, el);
  },
  updated(el, { value, oldValue }) {
    if (value === oldValue) return;
    if (oldValue && anchors.get(oldValue) === el) anchors.delete(oldValue);
    if (value) anchors.set(value, el);
  },
  unmounted(el, { value }) {
    if (value && anchors.get(value) === el) anchors.delete(value);
  },
};

// A kept-alive page keeps its anchors registered while detached; ignore those.
const live = (name: string) => {
  const el = anchors.get(name);
  return el?.isConnected ? el : undefined;
};

export const hasAnchor = (name: string) => live(name) !== undefined;

/** The first of `names` that is on screen. */
export const findAnchor = (names: readonly string[]) =>
  names.map(live).find((el): el is Element => el !== undefined);

/** Changes whenever an anchor is added or removed: a reactive source for watchers. */
export const anchorsSignature = () => [...anchors.keys()].join(" ");
