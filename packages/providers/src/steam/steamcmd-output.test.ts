import { describe, expect, it } from "vitest";
import { readSteamCmdOutput } from "./steamcmd-output";

describe("readSteamCmdOutput", () => {
  it("reads the percentage out of a redrawn progress bar and drops the noise", () => {
    const chunk = ".\u001b[0m.\u001b[0m.\u001b[0m 626.2MB (92%)\r\u001b[0m";

    expect(readSteamCmdOutput(chunk)).toEqual({ lines: [], percent: 92, startsUploadPass: false });
  });

  it("keeps the last percentage of a chunk and the lines around it", () => {
    const chunk = "Uploading content...\r\n 12.0MB (3%)\r 40.5MB (10%)\r\n";

    expect(readSteamCmdOutput(chunk)).toEqual({
      lines: ["Uploading content..."],
      percent: 10,
      startsUploadPass: true,
    });
  });

  it("returns plain lines without terminal codes and no percentage", () => {
    expect(readSteamCmdOutput("\u001b[1mLogging in user 'pipelab'...OK\u001b[0m\n")).toEqual({
      lines: ["Logging in user 'pipelab'...OK"],
      startsUploadPass: false,
    });
  });

  it("does not take a percentage that is not an upload size", () => {
    expect(readSteamCmdOutput("[  0%] Checking for available updates...").percent).toBeUndefined();
  });

  it("tells where an upload pass starts, since the percentage then counts from 0 again", () => {
    expect(readSteamCmdOutput("\nUploading content...\n").startsUploadPass).toBe(true);
    expect(readSteamCmdOutput(" 43.5MB (11%)\n").startsUploadPass).toBe(false);
  });
});
