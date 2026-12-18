import { describe, expect, it } from "vitest";
import { getPasswordError } from "@pipelab/constants";

describe("getPasswordError", () => {
  it("accepts a password meeting every rule", () => {
    expect(getPasswordError("Str0ng!Passw0rd")).toBeUndefined();
  });

  it.each([
    ["Sh0rt!a", "at least 10 characters"],
    ["ALLUPPER1!PASS", "lowercase"],
    ["alllower1!pass", "uppercase"],
    ["NoDigits!Passwd", "number"],
    ["NoSymbols1Passwd", "symbol"],
  ])("rejects %s", (password, fragment) => {
    expect(getPasswordError(password)).toContain(fragment);
  });
});
