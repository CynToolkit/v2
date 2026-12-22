import { test, expect } from "@playwright/test";

test("Construct shares the macOS folder and bundles all three desktop builds", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
    "Make the game. We do the shipping.",
  );
  await expect(page.locator("#features .wide > path[data-from=web][data-to=poki]")).toHaveCount(1);
  await expect(page.locator("#features .electron")).toContainText("Electron");
  await expect(page.locator("#features .steam")).toContainText("Main game");
  await expect(page.locator("#features .itch")).toContainText("Playtest");
  const ship = page.getByRole("button", { name: "Ship the selected example" });
  await ship.press("Enter");
  await expect(page.locator(".trail path")).not.toHaveAttribute("d");
  await expect(page.getByRole("status")).toContainText("Running example release. Construct 3");
  const expand = page.getByRole("button", { name: "Full plan" });
  await expand.press("Enter");
  const graph = page.getByRole("dialog");
  await expect(graph.locator(".node")).toHaveCount(17);
  await expect(graph.locator(".delivery")).toHaveCount(9);
  await expect(graph.locator(".bank")).toHaveText(["Steam prod", "Steam Demo"]);
  const routes = await graph
    .locator(".wide > path")
    .evaluateAll((paths) =>
      paths
        .map((path) => path.getAttribute("data-from") + "->" + path.getAttribute("data-to"))
        .sort(),
    );
  expect(routes).toEqual(
    [
      "source->build",
      "build->poki",
      "build->electron",
      "electron->windows",
      "electron->linux",
      "electron->mac",
      "mac->macFolder",
      "windows->prodWin",
      "linux->prodLinux",
      "macFolder->prodMac",
      "windows->demoWin",
      "linux->demoLinux",
      "macFolder->demoMac",
      "windows->bundle",
      "linux->bundle",
      "mac->bundle",
      "bundle->itch",
      "bundle->local",
    ].sort(),
  );
  await graph.getByRole("button", { name: /Replay example/ }).press("Enter");
  await page.clock.runFor(2000);
  await expect(graph.locator(".poki .pi-check")).toBeVisible();
  await expect(graph.locator(".itch .pi-check")).toHaveCount(0);
  await page.clock.runFor(3000);
  await expect(graph.locator(".pi-check")).toHaveCount(9);
  await expect(graph.locator(".bundle")).toContainText("3 inputs");
  await expect(graph.locator(".itch")).toContainText("playtest");
  await page.keyboard.press("Escape");
  await expect(graph).not.toBeVisible();
  await expect(expand).toBeFocused();
  await page.getByRole("link", { name: "Download the beta" }).click();
  await expect(page.getByRole("heading", { name: /Download Pipelab/ })).toBeVisible();
});

test("switches from a running Godot release to a web ZIP on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto("/");
  const source = page.getByRole("radiogroup", { name: "Game source" });
  await expect(source.getByRole("radio", { name: "Construct 3" })).toBeChecked();
  await source.getByRole("radio", { name: "Godot" }).click();
  await expect(page.locator("#features .graph .delivery")).toHaveCount(3);
  await expect(page.locator("#features .phone > path[data-to=bundle]")).toHaveCount(2);
  await expect(page.locator("#features .electron")).toHaveCount(0);
  await source.getByRole("radio", { name: "Godot" }).press("ArrowRight");
  await expect(page.locator("#features .phone > path")).toHaveCount(3);
  await source.getByRole("radio", { name: "Web game" }).press("ArrowLeft");
  await page.getByRole("button", { name: "Full plan" }).click();
  const graph = page.getByRole("dialog");
  await expect(graph.locator(".phone > path")).toHaveCount(7);
  await expect(graph.locator(".phone > path[data-to=build]")).toHaveCount(2);
  await expect(graph.getByText("Godot preset")).toHaveCount(2);
  await expect(graph.locator(".node").filter({ hasText: "Steam" })).toHaveCount(2);
  await expect(graph.getByText("Bundle ZIP")).toBeVisible();
  await page.clock.runFor(1500);
  const godot = graph.getByRole("radio", { name: "Godot" });
  await expect(godot).toBeChecked();
  await godot.press("ArrowRight");
  await expect(graph.getByRole("radio", { name: "Web game" })).toBeChecked();
  await expect(graph.locator(".phone > path")).toHaveCount(3);
  await expect(graph.locator(".node")).toHaveCount(4);
  await expect(graph.getByText("Extract ZIP")).toBeVisible();
  await expect(graph.locator(".node").filter({ hasText: "Steam" })).toHaveCount(0);
  await page.clock.runFor(1450);
  await expect(graph.getByRole("status")).toContainText("Running example release. Web game");
  await page.clock.runFor(600);
  await expect(graph.locator(".pi-check")).toHaveCount(2);
  await expect(graph.getByRole("status")).toContainText("Example complete.");
  await graph.getByRole("button", { name: "Close plan" }).click();
  await expect(source.getByRole("radio", { name: "Web game" })).toBeChecked();
  await expect(page.locator("#features .source")).toContainText("Web app ZIP");
  await expect(page.locator("#features .graph .delivery")).toHaveCount(2);
  await page.getByRole("button", { name: /Replay example/ }).press("Enter");
  await expect(page.getByRole("status")).toContainText("Running example release. Web game");
  await page.clock.runFor(2300);
  await expect(page.getByRole("status")).toContainText("Example complete.");
  await page.getByRole("link", { name: "Download the beta" }).click();
  await expect(page).toHaveURL(/\/download$/);
});

test("launch hands off to the selected example and switching cancels the flight", async ({
  page,
}) => {
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Ship the selected example" });
  const trail = launcher.locator("path[pathLength]");
  await launcher.hover();
  await expect(trail).toHaveAttribute("d", /M/);
  await page.getByRole("radio", { name: "Godot" }).click();
  await expect(trail).not.toHaveAttribute("d");
  await expect(page.getByRole("status")).toContainText("Example complete.");
  await launcher.press("Space");
  await expect(trail).toHaveAttribute("d", /M/);
  await expect(page.getByRole("status")).toContainText("Running example release. Godot");
  await expect(trail).not.toHaveAttribute("d");
  await expect(page.locator("#features .pi-check-circle")).toHaveCount(3);
});

test("the download page links to desktop beta installers and skips updater files", async ({
  page,
}) => {
  const files = [
    "elevate.exe",
    "pipelab-desktop-v2.0.0-beta.50-win-x64.exe.blockmap",
    "pipelab-desktop-v2.0.0-beta.50-win-x64.exe",
    "pipelab-desktop-v2.0.0-beta.50-mac-arm64.dmg",
    "pipelab-desktop-v2.0.0-beta.50-linux-x86_64.AppImage",
  ];
  await page.route("https://api.github.com/repos/CynToolkit/v2/releases?*", (route) =>
    route.fulfill({
      json: [
        { tag_name: "@pipelab/cli@2.0.0", draft: false, assets: [] },
        {
          tag_name: "@pipelab/app@2.0.0-beta.50",
          draft: false,
          prerelease: true,
          assets: files.map((name) => ({
            name,
            browser_download_url: "https://example.com/" + name,
          })),
        },
      ],
    }),
  );
  await page.goto("/download");
  await expect(page.getByRole("link", { name: "Download Windows x64 · EXE" })).toHaveAttribute(
    "href",
    /-win-x64\.exe$/,
  );
  await expect(
    page.getByRole("link", { name: "Download macOS Apple silicon · DMG" }),
  ).toHaveAttribute("href", /-mac-arm64\.dmg$/);
  await expect(page.getByRole("link", { name: "Download Linux x64 · AppImage" })).toHaveAttribute(
    "href",
    /-linux-x86_64\.AppImage$/,
  );
  await expect(page.getByLabel("Download macOS Intel · DMG")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});
