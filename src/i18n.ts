import { createContext, useContext } from "react";
import { messages, type Lang } from "./messages";
export * from "./messages";
export const Locale = createContext<Lang>("de");
export function useLanguage() {
  const lang = useContext(Locale);
  return { lang, t: messages[lang] };
}
