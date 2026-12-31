import type { Language } from "../../shared/expenses.ts";
import { copy } from "../i18n/copy.ts";
import { Button } from "../components/ui.tsx";

export function LanguageSwitch({ lang, toggle }: { lang: Language; toggle: () => void }) {
  return <Button variant="outline" onClick={toggle} lang={lang === "en" ? "ar" : "en"}>{copy[lang].language}</Button>;
}
