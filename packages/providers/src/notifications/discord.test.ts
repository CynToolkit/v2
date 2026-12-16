import { describe, expect, it } from "vitest";
import type { ReleaseNotificationEvent } from "@pipelab/shared";
import { buildDiscordRunEmbed } from "./discord";

const event = (patch: Partial<ReleaseNotificationEvent> = {}): ReleaseNotificationEvent => ({
  workflow: "Under The Red Sky",
  status: "success",
  version: "1.0.0",
  durationMs: 488_000,
  destinations: [],
  ...patch,
});
const now = new Date("2026-12-15T16:00:00.000Z");

describe("buildDiscordRunEmbed", () => {
  it("shows a green card with the run time and no destinations field when nothing shipped", () => {
    const embed = buildDiscordRunEmbed(event(), "", now);
    expect(embed).toMatchObject({
      title: "✅ Under The Red Sky 1.0.0",
      color: 0x2ecc71,
      footer: { text: "Pipelab" },
      timestamp: "2026-12-15T16:00:00.000Z",
    });
    expect(embed.description).toBeUndefined();
    expect(embed.fields.map((field) => field.name)).toEqual(["Status", "Duration"]);
    expect(embed.fields[1]!.value).toBe("8m 8s");
  });

  it("puts a failure's error in a code block that it cannot close", () => {
    const embed = buildDiscordRunEmbed(
      event({ status: "failure", error: "ConstructExport failed ``` oops" }),
      "",
      now,
    );
    expect(embed).toMatchObject({ title: "❌ Under The Red Sky 1.0.0", color: 0xe74c3c });
    expect(embed.description).toBe("```\nConstructExport failed ''' oops\n```");
  });

  it("cuts a long error to its first lines and characters", () => {
    const lines = Array.from({ length: 20 }, (_, index) => `line ${index}`).join("\n");
    const byLines = buildDiscordRunEmbed(event({ status: "failure", error: lines }), "", now);
    expect(byLines.description).toBe("```\nline 0\nline 1\nline 2\nline 3\nline 4\nline 5\n…\n```");

    const byLength = buildDiscordRunEmbed(
      event({ status: "failure", error: "x".repeat(5000) }),
      "",
      now,
    );
    expect(byLength.description).toBe(`\`\`\`\n${"x".repeat(599)}…\n\`\`\``);
  });

  it("groups identical deliveries and marks failed ones with their reason", () => {
    const embed = buildDiscordRunEmbed(
      event({
        status: "failure",
        destinations: [
          { name: "Steam prod", status: "completed" },
          { name: "Steam prod", status: "completed" },
          { name: "Steam prod", status: "completed" },
          { name: "Poki", status: "failed", error: "upload\nrejected" },
        ],
      }),
      "",
      now,
    );
    expect(embed.fields.at(-1)).toEqual({
      name: "Destinations",
      value: "✅ **Steam prod** ×3\n❌ **Poki** — upload rejected",
    });
  });

  it("keeps the destinations inside Discord's field limit", () => {
    const destinations = Array.from({ length: 200 }, (_, index) => ({
      name: `Destination ${index}`,
      status: "completed" as const,
    }));
    const value = buildDiscordRunEmbed(event({ destinations }), "", now).fields.at(-1)!.value;
    expect(value.length).toBeLessThanOrEqual(1024);
    expect(value).toMatch(/…and \d+ more$/);
  });

  it("shows the target's own text above the error", () => {
    const embed = buildDiscordRunEmbed(
      event({ status: "failure", error: "boom" }),
      "Ping @team",
      now,
    );
    expect(embed.description).toBe("Ping @team\n\n```\nboom\n```");
  });
});
