import { ArrowLeftRight, Home, Plus, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Language } from "../../shared/expenses.ts";
import type { TransactionType } from "../../shared/transactions.ts";
import { copy } from "../copy.ts";
import { Button } from "./ui.tsx";

export const transactionTabs = ["transactions", "history", "income"] as const;
export type TransactionTab = typeof transactionTabs[number];
export type Destination = "month" | TransactionTab | "members" | "settings" | "wallets";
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
  const addTarget = current === "history" ? "expense" : current === "income" ? "income" : "choose";
  const addLabel = addTarget === "expense" ? t.addExpense : addTarget === "income" ? t.addIncome : t.addTransaction;
  const transactions = <NavigationItem label={t.transactions} icon={ArrowLeftRight} current={isTransactionTab(current)} onClick={() => onNavigate("transactions")} />;
  return <nav className="app-navigation" aria-label={t.navigation} data-can-add={Boolean(onAdd)} data-owner={isOwner}>
    <div className="mb-4 hidden items-center gap-2.5 px-2 py-3 text-base font-bold lg:flex">
      <span className="app-navigation-mark grid size-10 place-items-center rounded-2xl" aria-hidden="true">
        <svg viewBox="0 0 32 32" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 14 16 6l10 8v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
          <circle cx="16" cy="18" r="4" />
        </svg>
      </span>
      {t.app}
    </div>
    {onAdd && <Button className="app-navigation-add mb-3 hidden min-h-12 rounded-full text-base shadow-md motion-safe:transition-transform motion-safe:active:scale-95 lg:inline-flex"
      aria-haspopup="dialog" onClick={event => onAdd(addTarget, event.currentTarget)} disabled={addDisabled}>
      <Plus size={20} strokeWidth={1.8} aria-hidden="true" />{addLabel}
    </Button>}
    <NavigationItem label={t.home} icon={Home} current={current === "month"} onClick={() => onNavigate("month")} />
    {isOwner && transactions}
    {onAdd && <Button className="app-navigation-add -mt-7 size-16 -translate-y-4 justify-self-center rounded-full p-0 shadow-lg ring-4 ring-[var(--shell-background)] motion-safe:transition-transform motion-safe:active:scale-95 lg:hidden"
      aria-label={addLabel} aria-haspopup="dialog" onClick={event => onAdd(addTarget, event.currentTarget)} disabled={addDisabled}>
      <Plus size={28} strokeWidth={1.8} aria-hidden="true" />
    </Button>}
    {!isOwner && transactions}
    <NavigationItem label={t.wallets} icon={Wallet} current={current === "wallets"} onClick={() => onNavigate("wallets")} />
    {isOwner && <NavigationItem label={t.members} icon={Users} current={current === "members"} onClick={() => onNavigate("members")} />}
    <NavigationItem label={t.settings} icon={Settings} current={current === "settings"} onClick={() => onNavigate("settings")} />
  </nav>;
}
