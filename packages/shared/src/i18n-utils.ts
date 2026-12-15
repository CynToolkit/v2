import en_US from "./i18n/en_US.json";
import fr_FR from "./i18n/fr_FR.json";
import pt_BR from "./i18n/pt_BR.json";
import zh_CN from "./i18n/zh_CN.json";
import es_ES from "./i18n/es_ES.json";
import de_DE from "./i18n/de_DE.json";

type MessageSchema = typeof en_US;
export type Locales = "en-US" | "fr-FR" | "pt-BR" | "zh-CN" | "es-ES" | "de-DE";
/** The saved language choice: a language, or "auto" to follow the browser or system language. */
export type LocalePreference = Locales | "auto";

export const LOCALES: readonly Locales[] = ["en-US", "fr-FR", "pt-BR", "zh-CN", "es-ES", "de-DE"];

/**
 * The language to display for a saved choice. "auto" picks the first of the user's preferred
 * languages that Pipelab translates, matching on the whole tag (fr-FR) and then on the language
 * alone (fr, fr-CA, pt-PT, zh-TW...), and falls back to English.
 */
export const resolveLocale = (
  preference: LocalePreference | undefined,
  preferredLanguages: readonly string[] = [],
): Locales => {
  if (preference && preference !== "auto") return preference;
  for (const tag of preferredLanguages) {
    const exact = LOCALES.find((locale) => locale.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const language = tag.split(/[-_]/)[0]?.toLowerCase();
    const sameLanguage = LOCALES.find((locale) => locale.split("-")[0].toLowerCase() === language);
    if (sameLanguage) return sameLanguage;
  }
  return "en-US";
};
export { MessageSchema, en_US, fr_FR, pt_BR, zh_CN, es_ES, de_DE };
