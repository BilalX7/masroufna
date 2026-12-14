import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { STRINGS, type StringKey } from "./strings";
import { DEFAULT_CATEGORIES, type Category } from "@/data/categories";
import { MEMBERS } from "@/data/mock";
import type { Member, MemberId } from "@/data/types";
import { DEFAULT_RATE } from "@/lib/money";

export type Lang = "ar" | "en";
export type Theme = "light" | "dark";

interface AppState {
  lang: Lang; setLang: (l: Lang) => void; dir: "rtl" | "ltr";
  theme: Theme; setTheme: (t: Theme) => void;
  t: (k: StringKey, vars?: Record<string, string | number>) => string;
  rate: number; setRate: (r: number) => void;
  categories: Category[]; setCategories: (c: Category[]) => void;
  catById: (id: string) => Category;
  catName: (id: string) => string;
  members: Member[]; setMembers: (m: Member[]) => void;
  memberName: (id: MemberId) => string;
  currentMember: MemberId; setCurrentMember: (m: MemberId) => void;
  addOpen: boolean; openAdd: () => void; setAddOpen: (o: boolean) => void;
  totalBudget: number;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ar");
  const [theme, setThemeState] = useState<Theme>("light");
  const [rate, setRate] = useState(DEFAULT_RATE);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [members, setMembers] = useState<Member[]>(MEMBERS);
  const [currentMember, setCurrentMember] = useState<MemberId>("p1");
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    const l = localStorage.getItem("masroufna.lang");
    if (l === "ar" || l === "en") setLangState(l);
    const th = localStorage.getItem("masroufna.theme");
    if (th === "light" || th === "dark") setThemeState(th);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setLang = useCallback((l: Lang) => { setLangState(l); localStorage.setItem("masroufna.lang", l); }, []);
  const setTheme = useCallback((th: Theme) => { setThemeState(th); localStorage.setItem("masroufna.theme", th); }, []);

  const value = useMemo<AppState>(() => {
    const dict = STRINGS[lang];
    const fallback = categories[categories.length - 1] ?? DEFAULT_CATEGORIES[13]!;
    const catById = (id: string) => categories.find((c) => c.id === id) ?? fallback;
    return {
      lang, setLang, dir: lang === "ar" ? "rtl" : "ltr", theme, setTheme,
      t: (k, vars) => {
        let s = dict[k];
        if (vars) for (const [vk, vv] of Object.entries(vars)) s = s.replace(`{${vk}}`, String(vv));
        return s;
      },
      rate, setRate, categories, setCategories, catById,
      catName: (id) => { const c = catById(id); return lang === "ar" ? c.ar : c.en; },
      members, setMembers,
      memberName: (id) => { const m = members.find((x) => x.id === id); return m ? (lang === "ar" ? m.nameAr : m.name) : id; },
      currentMember, setCurrentMember,
      addOpen, openAdd: () => setAddOpen(true), setAddOpen,
      totalBudget: categories.filter((c) => c.id !== "savings").reduce((s, c) => s + c.budget, 0),
    };
  }, [lang, theme, rate, categories, members, currentMember, addOpen, setLang, setTheme]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppProvider");
  return v;
}
