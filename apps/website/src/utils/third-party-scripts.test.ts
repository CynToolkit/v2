import { afterEach, expect, it } from "vitest";
import { loadThirdPartyScripts } from "./third-party-scripts";

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

it("loads only the Umami analytics script", () => {
  loadThirdPartyScripts();

  expect(document.scripts).toHaveLength(1);
  expect(document.scripts[0].src).toBe("https://cloud.umami.is/script.js");
  expect(document.scripts[0].dataset.websiteId).toBe("909d6f0d-eb16-42bc-a490-167097dc56a1");
});
