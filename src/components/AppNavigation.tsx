import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Ellipsis, Goal, HandCoins, Home, Plus, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import logo from "../../assets/brand/masroufna-logo.png";
import type { Language } from "../../shared/expenses.ts";
import type { TransactionType } from "../../shared/transactions.ts";
import type { OpenDebtCount } from "../../shared/debts.ts";
import { api, openDebtCountInvalidated } from "../api.ts";
import { copy, numberText } from "../copy.ts";
import { Button } from "./ui.tsx";

export const transactionTabs = ["transactions", "history", "income"] as const;
export type TransactionTab = typeof transactionTabs[number];
export type Destination = "month" | TransactionTab | "members" | "settings" | "wallets" | "goals" | "debts";
export type AddTarget = TransactionType | "choose";

export function isTransactionTab(destination: Destination): destination is TransactionTab {
  return transactionTabs.some(tab => tab === destination);
}

const openDebtCountRefreshMs = 30_000;

function useOpenDebtCount(workspaceId: string) {
  const [summary, setSummary] = useState<OpenDebtCount | null>(null);
  useEffect(() => {
    let pending: AbortController | undefined;
    function refresh() {
      pending?.abort();
      if (document.visibilityState !== "visible") return;
      const request = new AbortController();
      pending = request;
      api.openDebtCount(request.signal).then(result => {
        if (!request.signal.aborted) setSummary(result.workspaceId === workspaceId ? result : null);
      }, () => {
        if (!request.signal.aborted) setSummary(null);
      }).finally(() => {
        if (pending === request) pending = undefined;
      });
    }

    refresh();
    window.addEventListener(openDebtCountInvalidated, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    // Other Workspace members can change the count while this tab remains open.
    const timer = window.setInterval(() => {
      if (!pending && document.visibilityState === "visible") refresh();
    }, openDebtCountRefreshMs);
    return () => {
      pending?.abort();
      window.removeEventListener(openDebtCountInvalidated, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
    };
  }, [workspaceId]);
  return summary?.workspaceId === workspaceId ? summary.count : 0;
}

function DebtCountBadge({ number }: { number: string }) {
  return <span aria-hidden="true" dir="ltr" className="money grid min-h-5 min-w-5 shrink-0 place-items-center rounded-full bg-destructive px-1.5 text-xs leading-none font-semibold text-destructive-foreground">
    {number}
  </span>;
}

function NavigationItem({ label, icon: Icon, current, onClick, debtCount }: {
  label: string; icon: LucideIcon; current: boolean; onClick: () => void;
  debtCount?: { number: string; description: string };
}) {
  return <button type="button" className="app-navigation-item" aria-current={current ? "page" : undefined} aria-description={debtCount?.description} onClick={onClick}>
    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
    {label}{debtCount && <DebtCountBadge number={debtCount.number} />}
  </button>;
}

export function AppNavigation({ lang, workspaceId, current, onNavigate, onAdd, addDisabled, isOwner }: {
  lang: Language;
  workspaceId: string;
  current: Destination;
  onNavigate: (destination: Destination) => void;
  onAdd?: (target: AddTarget, trigger: HTMLButtonElement) => void;
  addDisabled?: boolean;
  isOwner: boolean;
}) {
  const t = copy[lang];
  const count = useOpenDebtCount(workspaceId);
  const number = numberText(String(count), {}, lang);
  const debtCount = count > 0 ? { number, description: t.openDebtCountDescription.replace("{count}", number) } : undefined;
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
  const wallets = <NavigationItem label={t.wallets} icon={Wallet} current={current === "wallets"} onClick={() => navigate("wallets")} />;
  const debts = <NavigationItem debtCount={debtCount} label={t.debts} icon={HandCoins} current={current === "debts"} onClick={() => navigate("debts")} />;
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
    <NavigationItem label={t.goals} icon={Goal} current={current === "goals"} onClick={() => navigate("goals")} />
    <div className="hidden lg:contents">
      {wallets}
      {debts}
      {isOwner && <NavigationItem label={t.members} icon={Users} current={current === "members"} onClick={() => navigate("members")} />}
      <NavigationItem label={t.settings} icon={Settings} current={current === "settings"} onClick={() => navigate("settings")} />
    </div>
    <div ref={more} className="relative min-w-0 lg:hidden" onKeyDown={event => {
      if (event.key === "Escape" && moreOpen) { event.preventDefault(); setMoreOpen(false); moreButton.current?.focus(); }
    }}>
      <button ref={moreButton} type="button" className="app-navigation-item w-full" aria-expanded={moreOpen}
        aria-description={moreOpen ? undefined : debtCount?.description}
        aria-controls={moreOpen ? "app-navigation-more" : undefined} aria-current={current === "wallets" || current === "debts" || current === "members" || current === "settings" ? "page" : undefined}
        onClick={() => setMoreOpen(open => !open)}>
        <span className="flex items-center gap-1">
          <Ellipsis size={20} strokeWidth={1.8} aria-hidden />
          {!moreOpen && debtCount && <DebtCountBadge number={debtCount.number} />}
        </span>
        {t.more}
      </button>
      {moreOpen && <div id="app-navigation-more" className="app-navigation-menu absolute end-0 bottom-full mb-3 grid min-w-36 gap-1 rounded-2xl border border-border bg-card p-2 shadow-lg">
        {wallets}
        {debts}
        {isOwner && <NavigationItem label={t.members} icon={Users} current={current === "members"} onClick={() => navigate("members")} />}
        <NavigationItem label={t.settings} icon={Settings} current={current === "settings"} onClick={() => navigate("settings")} />
      </div>}
    </div>
  </nav>;
}
