// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { spotlight } from "./spotlight";

const setup = () => {
  document.body.innerHTML = `
    <div id="app">
      <aside id="sidebar"><a id="link-a">A</a><a id="link-b">B</a></aside>
      <main id="main"><button id="cta">Go</button></main>
    </div>
    <div id="dialog"><input id="field" /></div>`;
  const el = (id: string) => document.getElementById(id)!;
  return { root: el("app"), el };
};

afterEach(() => (document.body.innerHTML = ""));

describe("spotlight", () => {
  it("locks everything beside the target and leaves the target usable", () => {
    const { root, el } = setup();
    const release = spotlight(el("link-b"), { interactive: true, root });
    expect(el("link-a").hasAttribute("inert")).toBe(true);
    expect(el("main").hasAttribute("inert")).toBe(true);
    expect(el("link-b").hasAttribute("inert")).toBe(false);
    expect(el("sidebar").hasAttribute("inert")).toBe(false);
    expect(el("link-b").hasAttribute("data-tour-target")).toBe(true);
    release();
    expect(document.querySelectorAll("[inert], [data-tour-dim], [data-tour-target]")).toHaveLength(
      0,
    );
  });

  it("shows but locks a target the person should not use", () => {
    const { root, el } = setup();
    spotlight(el("cta"), { interactive: false, root });
    expect(el("cta").hasAttribute("inert")).toBe(true);
    expect(el("cta").hasAttribute("data-tour-dim")).toBe(false);
  });

  it("locks the whole app for a target outside it, such as a dialog", () => {
    const { root, el } = setup();
    spotlight(el("field"), { interactive: true, root });
    expect(root.hasAttribute("inert")).toBe(true);
    expect(el("dialog").hasAttribute("inert")).toBe(false);
  });

  it("locks and dims the app when there is nothing to point at", () => {
    const { root } = setup();
    spotlight(undefined, { interactive: false, root });
    expect(root.hasAttribute("inert")).toBe(true);
    expect(root.hasAttribute("data-tour-dim")).toBe(true);
  });
});
