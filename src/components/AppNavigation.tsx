import { Home, Wallet } from "lucide-react";
import type { Language } from "../../shared/expenses.ts";
import { copy } from "../copy.ts";

export type Destination = "month" | "history";

const destinations = [
  { screen: "month", label: "home", icon: Home },
  { screen: "history", label: "expenses", icon: Wallet },
] as const;

export function AppNavigation({ lang, current, onNavigate }: {
  lang: Language;
  current: Destination;
  onNavigate: (destination: Destination) => void;
}) {
  const t = copy[lang];
  return <nav className="app-navigation" aria-label={t.navigation}>
    <div className="mb-4 hidden items-center gap-2.5 px-2 py-3 text-base font-bold lg:flex">
      <span className="app-navigation-mark grid size-10 place-items-center rounded-full" aria-hidden="true"><Home size={19} strokeWidth={1.8} /></span>
      {t.app}
    </div>
    {destinations.map(({ screen, label, icon: Icon }) => <button key={screen} type="button" className="app-navigation-item"
      aria-current={current === screen ? "page" : undefined} onClick={() => onNavigate(screen)}>
      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      {t[label]}
    </button>)}
  </nav>;
}
