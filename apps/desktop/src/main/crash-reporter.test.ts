import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createCrashReporter, redactHomeDirectory, type CrashReportClient } from "./crash-reporter";

const createClient = (flush: () => Promise<void> = async () => {}) => {
  const captured: Parameters<CrashReportClient["capture"]>[0][] = [];
  const calls = { flush: 0, shutdown: 0 };
  const client: CrashReportClient = {
    capture: (message) => captured.push(message),
    flush: () => {
      calls.flush++;
      return flush();
    },
    shutdown: () => {
      calls.shutdown++;
      return flush();
    },
  };
  return { client, captured, calls };
};

describe("redactHomeDirectory", () => {
  it("replaces every occurrence of the home directory", () => {
    assert.equal(redactHomeDirectory("/home/me/a and /home/me/b", "/home/me"), "~/a and ~/b");
  });
});

describe("createCrashReporter", () => {
  it("captures a redacted event and awaits the flush", async () => {
    const { client, captured, calls } = createClient();
    const reporter = createCrashReporter({
      client,
      distinctId: "desktop-server-process",
      version: "1.2.3",
      platform: "linux",
      homeDirectory: "/home/me",
    });
    const error = new Error("cannot open /home/me/secret.txt");
    error.stack = "Error: boom\n    at /home/me/project/file.js:1:1";

    await reporter.report("uncaught_exception", error);

    assert.equal(captured.length, 1);
    assert.deepEqual(captured[0], {
      distinctId: "desktop-server-process",
      event: "uncaught_exception",
      properties: {
        message: "cannot open ~/secret.txt",
        stack: "Error: boom\n    at ~/project/file.js:1:1",
        platform: "linux",
        version: "1.2.3",
      },
    });
    assert.equal(calls.flush, 1);
  });

  it("reports non-Error rejection reasons", async () => {
    const { client, captured } = createClient();
    const reporter = createCrashReporter({
      client,
      distinctId: "x",
      version: "1",
      homeDirectory: "/home/me",
    });
    await reporter.report("unhandled_rejection", "failed in /home/me");
    assert.equal(captured[0]?.properties.message, "failed in ~");
    assert.equal(captured[0]?.properties.stack, "");
  });

  it("does not wait longer than the timeout when the network hangs", async () => {
    const { client } = createClient(() => new Promise(() => {}));
    const reporter = createCrashReporter({ client, distinctId: "x", version: "1", timeoutMs: 20 });
    const start = Date.now();
    await reporter.report("uncaught_exception", new Error("x"));
    await reporter.shutdown();
    assert.ok(Date.now() - start < 1000);
  });

  it("swallows client failures", async () => {
    const { client } = createClient(async () => {
      throw new Error("offline");
    });
    const reporter = createCrashReporter({ client, distinctId: "x", version: "1" });
    await reporter.report("uncaught_exception", new Error("x"));
    await reporter.shutdown();
  });

  it("shuts the client down on quit", async () => {
    const { client, calls } = createClient();
    await createCrashReporter({ client, distinctId: "x", version: "1" }).shutdown();
    assert.equal(calls.shutdown, 1);
  });

  it("does nothing when PostHog is disabled", async () => {
    const reporter = createCrashReporter({ client: undefined, distinctId: "x", version: "1" });
    await reporter.report("uncaught_exception", new Error("x"));
    await reporter.shutdown();
  });

  it("sends nothing while reporting is not allowed, and re-checks on every report", async () => {
    const { client, captured, calls } = createClient();
    let allowed = false;
    const reporter = createCrashReporter({
      client,
      isEnabled: () => allowed,
      distinctId: "x",
      version: "1",
    });

    await reporter.report("uncaught_exception", new Error("first"));
    assert.equal(captured.length, 0);
    assert.equal(calls.flush, 0);

    allowed = true;
    await reporter.report("uncaught_exception", new Error("second"));
    assert.equal(captured.length, 1);

    allowed = false;
    await reporter.report("uncaught_exception", new Error("third"));
    assert.equal(captured.length, 1);
  });

  it("treats a failing consent check as not allowed", async () => {
    const { client, captured } = createClient();
    const reporter = createCrashReporter({
      client,
      isEnabled: () => {
        throw new Error("unreadable");
      },
      distinctId: "x",
      version: "1",
    });

    await reporter.report("uncaught_exception", new Error("x"));
    assert.equal(captured.length, 0);
  });
});
