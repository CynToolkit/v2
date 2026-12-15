import { describe, expect, it } from "vitest";
import { ConnectionTestPrompts } from "./connection-test-prompts";

const setup = () => {
  const prompts = new ConnectionTestPrompts();
  const opened: Array<{ id: string; url: string }> = [];
  const closed: string[] = [];
  const ask = prompts.promptFor({
    open: (prompt) => void opened.push(prompt),
    close: (id) => void closed.push(id),
  });
  return { prompts, opened, closed, ask };
};

describe("ConnectionTestPrompts", () => {
  it("hands the person's answer to the test that asked", async () => {
    const { prompts, opened, ask } = setup();
    const answer = ask({ title: "Sign in", url: "https://sign.in" });
    expect(opened).toEqual([expect.objectContaining({ title: "Sign in", url: "https://sign.in" })]);
    expect(prompts.answer({ id: opened[0].id, value: "pasted" })).toBe(true);
    await expect(answer).resolves.toBe("pasted");
  });

  it("rejects when the person cancels", async () => {
    const { prompts, opened, closed, ask } = setup();
    const answer = ask({ title: "Sign in", url: "https://sign.in" });
    prompts.answer({ id: opened[0].id });
    await expect(answer).rejects.toThrow("Sign-in cancelled.");
    expect(closed).toEqual([opened[0].id]);
  });

  it("closes the question when the test withdraws it", async () => {
    const { prompts, opened, closed, ask } = setup();
    const controller = new AbortController();
    const answer = ask({ title: "Sign in", url: "https://sign.in" }, controller.signal);
    controller.abort();
    await expect(answer).rejects.toThrow();
    expect(closed).toEqual([opened[0].id]);
    expect(prompts.answer({ id: opened[0].id, value: "late" })).toBe(false);
  });

  it("ignores an answer to a question nobody is waiting on", () => {
    expect(new ConnectionTestPrompts().answer({ id: "gone", value: "x" })).toBe(false);
  });

  it("gives each question its own id and cancels them all on shutdown", async () => {
    const { prompts, opened, ask } = setup();
    const first = ask({ title: "A", url: "a" });
    const second = ask({ title: "B", url: "b" });
    expect(new Set(opened.map(({ id }) => id)).size).toBe(2);
    prompts.cancelAll();
    await expect(first).rejects.toThrow();
    await expect(second).rejects.toThrow();
  });
});
