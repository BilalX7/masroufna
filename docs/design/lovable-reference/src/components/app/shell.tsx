import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BarChart3, Goal, HandCoins, Home, Moon, Plus, Receipt, Settings, Sparkles, Sun, Wallet, MoreHorizontal } from "lucide-react";
import { useApp } from "@/i18n/app-context";
import { formatRate } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo } from "./bits";
import { ExpenseDialog } from "./add-expense";
import { cn } from "@/lib/utils";
import type { StringKey } from "@/i18n/strings";

const NAV: { to: "/" | "/expenses" | "/ask" | "/goals" | "/debts" | "/receipts" | "/reports" | "/settings"; key: StringKey; icon: typeof Home }[] = [
  { to: "/", key: "nav_dashboard", icon: Home },
  { to: "/expenses", key: "nav_expenses", icon: Wallet },
  { to: "/ask", key: "nav_ask", icon: Sparkles },
  { to: "/goals", key: "nav_goals", icon: Goal },
  { to: "/debts", key: "nav_debts", icon: HandCoins },
  { to: "/receipts", key: "nav_receipts", icon: Receipt },
  { to: "/reports", key: "nav_reports", icon: BarChart3 },
  { to: "/settings", key: "nav_settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang, theme, setTheme, rate, addOpen, setAddOpen, openAdd, members, currentMember, setCurrentMember, memberName } = useApp();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const me = members.find((m) => m.id === currentMember);
  const active = (to: string) => (to === "/" ? path === "/" : path.startsWith(to));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e bg-sidebar p-4 lg:flex">
        <div className="px-2 py-3"><Logo /></div>
        <Button onClick={openAdd} className="my-4 h-12 rounded-full text-base shadow-soft"><Plus className="size-5" />{t("addExpense")}</Button>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground", active(n.to) && "bg-sidebar-accent text-primary")}>
              <n.icon className="size-5" strokeWidth={1.8} />{t(n.key)}
            </Link>
          ))}
        </nav>
        <p className="px-3 text-xs text-muted-foreground">{t("tagline")}</p>
      </aside>

      <div className="lg:ps-64">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b bg-background/85 px-4 py-3 backdrop-blur sm:px-6 lg:px-10">
          <div className="lg:hidden"><Logo compact /></div>
          <span dir="ltr" className="money rounded-full bg-gold-soft px-3 py-1.5 text-xs font-semibold text-accent-foreground">{formatRate(rate, lang)}</span>
          <div className="ms-auto flex items-center gap-1">
            <Button variant="ghost" className="rounded-full px-3 text-sm font-semibold" onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label={t("language")}>{lang === "ar" ? "EN" : "ع"}</Button>
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={t("theme")}>{theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full" aria-label={t("profile")}>
                  <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{me?.initials}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {members.map((m) => (
                  <DropdownMenuItem key={m.id} onClick={() => setCurrentMember(m.id)}>{m.id === currentMember ? `${t("signedInAs")}: ` : ""}{memberName(m.id)}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main>{children}</main>
      </div>

      {!path.startsWith("/ask") && (
        <Link to="/ask" className="fixed bottom-24 end-4 z-30 flex items-center gap-2 rounded-full bg-hero px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lift lg:bottom-8 lg:end-8">
          <Sparkles className="size-4 text-gold" /><span className="hidden sm:inline">{t("nav_ask")}</span>
        </Link>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur lg:hidden">
        {NAV.slice(0, 2).map((n) => <MobileItem key={n.to} to={n.to} label={t(n.key)} icon={n.icon} active={active(n.to)} />)}
        <div className="flex justify-center">
          <button onClick={openAdd} aria-label={t("addExpense")} className="-mt-7 grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-lift ring-4 ring-background active:scale-95"><Plus className="size-7" /></button>
        </div>
        <MobileItem to="/goals" label={t("nav_goals")} icon={Goal} active={active("/goals")} />
        <DropdownMenu>
          <DropdownMenuTrigger className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground"><MoreHorizontal className="size-5" />{t("nav_more")}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top">
            {NAV.slice(3).filter((n) => n.to !== "/goals").concat(NAV[2]!).map((n) => (
              <DropdownMenuItem key={n.to} asChild><Link to={n.to} className="flex items-center gap-2"><n.icon className="size-4" />{t(n.key)}</Link></DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      <ExpenseDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}

function MobileItem({ to, label, icon: Icon, active }: { to: "/" | "/expenses" | "/goals"; label: string; icon: typeof Home; active: boolean }) {
  return (
    <Link to={to} className={cn("flex flex-col items-center gap-1 py-1 text-[11px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
      <Icon className="size-5" />{label}
    </Link>
  );
}
