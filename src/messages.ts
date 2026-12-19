import de from "./locales/de.json";
import pl from "./locales/pl.json";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";
export const languages = {
  pl: "Polski",
  en: "English",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  pt: "Português",
};
export type Lang = keyof typeof languages;
export type Messages = typeof de;
export const messages: Record<Lang, Messages> = { de, pl, en, fr, es, pt };
export function languageOf(code: string | null): Lang | undefined {
  const key = code?.toLowerCase().split("-")[0];
  return key && Object.hasOwn(languages, key) ? (key as Lang) : undefined;
}
const pref = "smartrosary.filemanager.language";
export function initialLanguage(): Lang {
  const fromLink = languageOf(new URLSearchParams(location.search).get("lang"));
  if (fromLink) return fromLink;
  try {
    const saved = languageOf(localStorage.getItem(pref));
    if (saved) return saved;
  } catch {
    /* Storage is optional. */
  }
  return (
    [...navigator.languages, navigator.language]
      .map(languageOf)
      .find(Boolean) ?? "en"
  );
}
export function rememberLanguage(lang: Lang) {
  try {
    localStorage.setItem(pref, lang);
  } catch {
    /* Continue in memory. */
  }
  const url = new URL(location.href);
  url.searchParams.set("lang", lang);
  history.replaceState(history.state, "", url);
}
export function fileCount(n: number, lang: Lang) {
  const plural = new Intl.PluralRules(lang).select(n);
  const word =
    lang === "pl" && plural === "few"
      ? "pliki"
      : n === 1
        ? messages[lang].one
        : messages[lang].files;
  return n.toLocaleString(lang) + " " + word;
}
export class Problem extends Error {
  constructor(
    readonly key: keyof Messages,
    readonly detail = "",
  ) {
    super(de[key] + detail);
  }
}
export function errorText(error: unknown, t: Messages) {
  if (error instanceof Problem) return t[error.key] + error.detail;
  if (error instanceof DOMException && error.name === "NotFoundError")
    return t.noPort;
  if (error instanceof Error && error.name === "ZodError") return t.format;
  if (
    error instanceof TypeError ||
    (error instanceof DOMException && error.name === "TimeoutError")
  )
    return t.download;
  return t.again;
}
