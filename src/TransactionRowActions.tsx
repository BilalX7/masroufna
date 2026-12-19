import { Pencil } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import type { ExpenseTransaction, IncomeTransaction } from "../shared/transactions.ts";
import { Button } from "./components/ui.tsx";
import { copy } from "./copy.ts";
import { DeleteExpenseAction } from "./DeleteExpenseAction.tsx";
import { DeleteIncomeAction } from "./DeleteIncomeAction.tsx";

type SourceRecord = Pick<ExpenseTransaction, "type" | "source"> | Pick<IncomeTransaction, "type" | "source" | "revision">;

export function TransactionRowActions({ record, lang, onEdit, onChanged }: {
  record: SourceRecord; lang: Language; onEdit: () => void; onChanged: () => void;
}) {
  const t = copy[lang];
  const income = record.type === "income";
  const editLabel = income ? t.editIncomeAction : t.editAction;
  return <>
    {(income || !record.source.voided) && <Button variant="ghost" className="size-11 p-0 motion-safe:transition-transform motion-safe:active:scale-95"
      aria-label={editLabel} title={editLabel} aria-haspopup={income ? "dialog" : undefined} onClick={onEdit}><Pencil size={17} strokeWidth={1.8} aria-hidden /></Button>}
    {income ? <DeleteIncomeAction income={record.source} revision={record.revision} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />
      : <DeleteExpenseAction expense={record.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />}
  </>;
}
