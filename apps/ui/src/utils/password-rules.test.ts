import { describe, expect, it } from "vitest";
import { getPasswordErrorKey } from "./password-rules";

describe("getPasswordErrorKey", () => {
  it("accepts a password meeting every rule", () => {
    expect(getPasswordErrorKey("Str0ng!Passw0rd")).toBeUndefined();
  });

  it.each([
    ["Sh0rt!a", "auth.password-min-length"],
    ["ALLUPPER1!PASS", "auth.password-lowercase"],
    ["alllower1!pass", "auth.password-uppercase"],
    ["NoDigits!Passwd", "auth.password-number"],
    ["NoSymbols1Passwd", "auth.password-symbol"],
  ])("rejects %s", (password, key) => {
    expect(getPasswordErrorKey(password)).toBe(key);
  });
});
