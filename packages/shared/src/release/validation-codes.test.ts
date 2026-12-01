import { describe, expect, it } from "vitest";
import { de_DE, en_US, es_ES, fr_FR, pt_BR, zh_CN } from "../i18n-utils";
import { validationCodes } from "./validation-codes";

const locales = { en_US, fr_FR, de_DE, es_ES, pt_BR, zh_CN };
const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("validation issue codes", () => {
  for (const [name, messages] of Object.entries(locales)) {
    it(`${name} translates every validation code`, () => {
      const translations: Record<string, string> = messages.validation;
      const missing = validationCodes.filter((code) => !translations[code.replaceAll(".", "-")]);
      expect(missing).toEqual([]);
    });

    for (const namespace of ["validation", "availability"] as const) {
      it(`${name} matches the English ${namespace} keys and placeholders`, () => {
        const translations: Record<string, string> = messages[namespace];
        const reference = Object.entries(en_US[namespace]);
        expect(Object.keys(translations).sort()).toEqual(reference.map(([key]) => key).sort());

        const mismatched = reference
          .filter(
            ([key, text]) => placeholders(translations[key]).join() !== placeholders(text).join(),
          )
          .map(([key]) => key);
        expect(mismatched).toEqual([]);
      });
    }
  }
});
