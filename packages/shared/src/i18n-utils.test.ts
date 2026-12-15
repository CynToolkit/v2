import { describe, expect, it } from "vitest";
import { resolveLocale } from "./i18n-utils";

describe("resolveLocale", () => {
  it("keeps an explicit choice whatever the browser says", () => {
    expect(resolveLocale("de-DE", ["fr-FR"])).toBe("de-DE");
  });

  it("follows the preferred languages when automatic", () => {
    expect(resolveLocale("auto", ["fr-FR", "en-US"])).toBe("fr-FR");
    expect(resolveLocale(undefined, ["fr"])).toBe("fr-FR");
  });

  it("matches a regional variant on its language", () => {
    expect(resolveLocale("auto", ["fr-CA"])).toBe("fr-FR");
    expect(resolveLocale("auto", ["pt-PT"])).toBe("pt-BR");
    expect(resolveLocale("auto", ["zh-TW"])).toBe("zh-CN");
    expect(resolveLocale("auto", ["es-MX"])).toBe("es-ES");
  });

  it("skips languages Pipelab does not translate, then falls back to English", () => {
    expect(resolveLocale("auto", ["ja-JP", "de-AT"])).toBe("de-DE");
    expect(resolveLocale("auto", ["ja-JP"])).toBe("en-US");
    expect(resolveLocale("auto", [])).toBe("en-US");
  });
});
