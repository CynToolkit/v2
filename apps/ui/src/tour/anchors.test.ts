// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { firstWorkflowTour } from "./tours/first-workflow";
import { pageTours } from "./tours/pages";

const srcDir = fileURLToPath(new URL("..", import.meta.url));

const vueFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : vueFiles(path);
    return name.endsWith(".vue") ? [path] : [];
  });

/** Every anchor name written in a `v-tour="..."` in the app, and the prefixes of computed ones. */
const declared = () => {
  const names = new Set<string>();
  const prefixes = new Set<string>();
  for (const file of vueFiles(srcDir)) {
    for (const [, value] of readFileSync(file, "utf8").matchAll(/v-tour=\s*"([^"]*)"/gs)) {
      for (const [, name] of value!.matchAll(/'([a-z][a-z0-9-]*)'/g)) names.add(name!);
      for (const [, prefix] of value!.matchAll(/`([a-z][a-z0-9-]*-)\$\{/g)) prefixes.add(prefix!);
    }
  }
  return { names, prefixes };
};

describe("tour anchors", () => {
  it("every anchor a tour points at is still declared with v-tour in the app", () => {
    const { names, prefixes } = declared();
    const used = new Set<string>();
    for (const { definition } of [firstWorkflowTour, ...pageTours]) {
      for (const step of definition.steps) step.anchors.forEach((anchor) => used.add(anchor));
      definition.beacon?.forEach((anchor) => used.add(anchor));
      definition.nav?.forEach((anchor) => used.add(anchor));
    }
    const missing = [...used].filter(
      (anchor) => !names.has(anchor) && ![...prefixes].some((prefix) => anchor.startsWith(prefix)),
    );
    // A renamed or removed control must keep its anchor, or the tour must change with it
    // (see .agents/skills/guided-tours/SKILL.md, "When you change the app").
    expect(missing).toEqual([]);
  });
});
