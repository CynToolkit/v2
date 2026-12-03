const LOCKED = "data-tour-locked";
const DIMMED = "data-tour-dim";
const TARGET = "data-tour-target";

export interface SpotlightOptions {
  /** May the person use the target? Otherwise it is shown but locked like the rest. */
  interactive: boolean;
  /** Outline the target. */
  ring?: boolean;
  /** The app's root; everything inside it is locked except the target. */
  root?: Element | null;
}

/**
 * Locks the app except for `target`, using the native `inert` attribute: no overlay, no
 * z-index games. Modals and menus rendered outside `root` (PrimeVue teleports them to the body)
 * are not affected, so a dialog opened on top of the app stays usable.
 *
 * Returns a function that undoes everything.
 */
export const spotlight = (
  target: Element | undefined,
  { interactive, ring = true, root = document.getElementById("app") }: SpotlightOptions,
): (() => void) => {
  if (!root) return () => undefined;
  const touched: Element[] = [];
  const lock = (el: Element, dim: boolean) => {
    el.setAttribute("inert", "");
    el.setAttribute(LOCKED, "");
    if (dim) el.setAttribute(DIMMED, "");
    touched.push(el);
  };

  if (target && root.contains(target)) {
    // Lock every sibling along the path from the target up to the root.
    for (
      let node: Element = target;
      node !== root && node.parentElement;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node) lock(sibling, true);
      }
    }
    if (!interactive) lock(target, false);
  } else {
    // Nothing in the app to point at, or the target is a dialog on top of it.
    lock(root, !target);
  }

  if (target) {
    if (ring) target.setAttribute(TARGET, "");
    target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  return () => {
    for (const el of touched) {
      el.removeAttribute("inert");
      el.removeAttribute(LOCKED);
      el.removeAttribute(DIMMED);
    }
    target?.removeAttribute(TARGET);
  };
};
