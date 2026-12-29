import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Ellipsis, HandCoins, Home, Plus, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import logo from "../../assets/brand/masroufna-logo.png";
import type { Language } from "../../shared/expenses.ts";
import type { TransactionType } from "../../shared/transactions.ts";
import { copy } from "../copy.ts";
import { Button } from "./ui.tsx";

export const transactionTabs = ["transactions", "history", "income"] as const;
export type TransactionTab = typeof transactionTabs[number];
export type Destination = "month" | TransactionTab | "members" | "settings" | "wallets" | "debts";
export type AddTarget = TransactionType | "choose";

export function isTransactionTab(destination: Destination): destination is TransactionTab {
  return transactionTabs.some(tab => tab === destination);
}

function NavigationItem({ label, icon: Icon, current, onClick }: {
  label: string; icon: LucideIcon; current: boolean; onClick: () => void;
}) {
  return <button type="button" className="app-navigation-item" aria-current={current ? "page" : undefined} onClick={onClick}>
    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
    {label}
  </button>;
}

export function AppNavigation({ lang, current, onNavigate, onAdd, addDisabled, isOwner }: {
  lang: Language;
  current: Destination;
  onNavigate: (destination: Destination) => void;
  onAdd?: (target: AddTarget, trigger: HTMLButtonElement) => void;
  addDisabled?: boolean;
  isOwner: boolean;
}) {
  const t = copy[lang];
  const [moreOpen, setMoreOpen] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !more.current?.contains(event.target)) setMoreOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [moreOpen]);
  function navigate(destination: Destination) {
    setMoreOpen(false);
    onNavigate(destination);
  }
  const addTarget = current === "history" ? "expense" : current === "income" ? "income" : "choose";
  const addLabel = addTarget === "expense" ? t.addExpense : addTarget === "income" ? t.addIncome : t.addTransaction;
  const transactions = <NavigationItem label={t.transactions} icon={ArrowLeftRight} current={isTransactionTab(current)} onClick={() => navigate("transactions")} />;
  const debts = <NavigationItem label={t.debts} icon={HandCoins} current={current === "debts"} onClick={() => navigate("debts")} />;
  return <nav className="app-navigation" aria-label={t.navigation} data-can-add={Boolean(onAdd)} data-owner={isOwner}>
    <div className="mb-4 hidden items-center gap-2.5 px-2 py-3 text-base font-bold lg:flex">
      <img src={logo} alt="" width="40" height="40" className="size-10 shrink-0 rounded-md" />
      {t.app}
    </div>
    {onAdd && <Button className="app-navigation-add mb-3 hidden min-h-12 rounded-full text-base shadow-md motion-safe:transition-transform motion-safe:active:scale-95 lg:inline-flex"
      aria-haspopup="dialog" onClick={event => onAdd(addTarget, event.currentTarget)} disabled={addDisabled}>
      <Plus size={20} strokeWidth={1.8} aria-hidden="true" />{addLabel}
    </Button>}
    <NavigationItem label={t.home} icon={Home} current={current === "month"} onClick={() => navigate("month")} />
    {transactions}
    {onAdd && <Button className="app-navigation-add -mt-7 size-16 -translate-y-4 justify-self-center rounded-full p-0 shadow-lg ring-4 ring-[var(--shell-background)] motion-safe:transition-transform motion-safe:active:scale-95 lg:hidden"
      aria-label={addLabel} aria-haspopup="dialog" onClick={event => onAdd(addTarget, event.currentTarget)} disabled={addDisabled}>
      <Plus size={28} strokeWidth={1.8} aria-hidden="true" />
    </Button>}
    <NavigationItem label={t.wallets} icon={Wallet} current={current === "wallets"} onClick={() => navigate("wallets")} />
    <div className="hidden lg:contents">
      {debts}
      {isOwner && <NavigationItem label={t.members} icon={Users} current={current === "members"} onClick={() => navigate("members")} />}
      <NavigationItem label={t.settings} icon={Settings} current={current === "settings"} onClick={() => navigate("settings")} />
    </div>
    <div ref={more} className="relative min-w-0 lg:hidden" onKeyDown={event => {
      if (event.key === "Escape" && moreOpen) { event.preventDefault(); setMoreOpen(false); moreButton.current?.focus(); }
    }}>
      <button ref={moreButton} type="button" className="app-navigation-item w-full" aria-expanded={moreOpen}
        aria-controls={moreOpen ? "app-navigation-more" : undefined} aria-current={current === "debts" || current === "members" || current === "settings" ? "page" : undefined}
        onClick={() => setMoreOpen(open => !open)}><Ellipsis size={20} strokeWidth={1.8} aria-hidden />{t.more}</button>
      {moreOpen && <div id="app-navigation-more" className="app-navigation-menu absolute end-0 bottom-full mb-3 grid min-w-36 gap-1 rounded-2xl border border-border bg-card p-2 shadow-lg">
        {debts}
        {isOwner && <NavigationItem label={t.members} icon={Users} current={current === "members"} onClick={() => navigate("members")} />}
        <NavigationItem label={t.settings} icon={Settings} current={current === "settings"} onClick={() => navigate("settings")} />
      </div>}
    </div>
  </nav>;
}
