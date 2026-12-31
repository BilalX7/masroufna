import { useEffect, useState, type KeyboardEvent, type MouseEventHandler } from "react";
import { Plus } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { TransactionKind, TransactionType } from "../../../shared/transactions.ts";
import { transactionTabs, type TransactionTab } from "../../app/app-routes.ts";
import { Button } from "../../components/ui.tsx";
import { copy } from "../../i18n/copy.ts";
import { ExpensesHistory } from "../expenses/ExpensesHistory.tsx";
import { IncomeHistory } from "../income/IncomeHistory.tsx";
import { AllTransactionsHistory } from "./AllTransactionsHistory.tsx";

export function TransactionsScreen({ lang, tab, version, canManage, onTabChange, onOpen, onEdit, onChanged, onAddIncome }: {
  lang: Language; tab: TransactionTab; version: number; canManage: boolean;
  onTabChange: (tab: TransactionTab) => void;
  onOpen: (type: TransactionKind, id: string) => void;
  onEdit: (type: TransactionKind, id: string) => void;
  onChanged: () => void; onAddIncome: MouseEventHandler<HTMLButtonElement>;
}) {
  const t = copy[lang];
  const labels = { transactions: t.allTransactionsTab, history: t.expenses, income: t.income };
  const [visited, setVisited] = useState<TransactionTab[]>([tab]);
  useEffect(() => {
    setVisited(previous => previous.includes(tab) ? previous : [...previous, tab]);
  }, [tab]);

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const index = transactionTabs.indexOf(tab);
    const forward = lang === "ar" ? "ArrowLeft" : "ArrowRight";
    const backward = lang === "ar" ? "ArrowRight" : "ArrowLeft";
    let next: TransactionTab;
    if (event.key === "Home") next = transactionTabs[0];
    else if (event.key === "End") next = transactionTabs[transactionTabs.length - 1];
    else if (event.key === forward || event.key === backward) {
      next = transactionTabs[(index + (event.key === forward ? 1 : -1) + transactionTabs.length) % transactionTabs.length];
    } else return;
    event.preventDefault();
    onTabChange(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`#transaction-tab-${next}`)?.focus();
  }

  const open = (type: TransactionType) => (id: string) => onOpen(type, id);
  const edit = (type: TransactionType) => (id: string) => onEdit(type, id);
  return <section aria-labelledby="transactions-title" className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 id="transactions-title" className="text-3xl font-bold sm:text-4xl">{t.transactions}</h1>
        <p className="mt-1 text-muted-foreground">{t.transactionsSubtitle}</p>
      </div>
      {tab === "income" && canManage && <Button className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog" onClick={onAddIncome}><Plus size={18} strokeWidth={1.8} aria-hidden />{t.addIncome}</Button>}
    </header>
    <div role="tablist" aria-label={t.transactions} onKeyDown={moveTab} className="grid grid-cols-3 gap-1 rounded-full border border-border bg-muted p-1 sm:w-fit sm:min-w-80">
      {transactionTabs.map(item => <Button key={item} id={`transaction-tab-${item}`} role="tab" variant="ghost" tabIndex={tab === item ? 0 : -1}
        aria-selected={tab === item} aria-controls={`transaction-panel-${item}`} onClick={() => onTabChange(item)}
        className="min-w-0 rounded-full px-2 text-sm text-muted-foreground aria-selected:bg-card aria-selected:text-primary aria-selected:shadow-sm motion-safe:transition-transform motion-safe:active:scale-95 sm:px-5">{labels[item]}</Button>)}
    </div>
    {transactionTabs.map(item => <div key={item} id={`transaction-panel-${item}`} role="tabpanel" aria-labelledby={`transaction-tab-${item}`} hidden={item !== tab} className="min-w-0">
      {(item === tab || visited.includes(item)) && <>
        {item === "transactions" && <AllTransactionsHistory lang={lang} version={version} canManage={canManage} onOpen={onOpen} onEdit={onEdit} onChanged={onChanged} />}
        {item === "history" && <ExpensesHistory lang={lang} version={version} canManage={canManage} onOpen={open("expense")} onEdit={edit("expense")} onChanged={onChanged} />}
        {item === "income" && <IncomeHistory lang={lang} version={version} canManage={canManage} onOpen={open("income")} onEdit={edit("income")} onChanged={onChanged} />}
      </>}
    </div>)}
  </section>;
}
