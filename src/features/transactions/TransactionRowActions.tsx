import { Pencil } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { ExpenseTransaction, IncomeTransaction, Transaction } from "../../../shared/transactions.ts";
import { Button } from "../../components/ui.tsx";
import { copy } from "../../i18n/copy.ts";
import { DeleteExpenseAction } from "../expenses/DeleteExpenseAction.tsx";
import { DeleteIncomeAction } from "../income/DeleteIncomeAction.tsx";
import { DeleteTransferAction } from "../wallet-movements/TransferScreen.tsx";
import { DeleteAdjustmentAction } from "../wallet-movements/AdjustmentScreen.tsx";

type SourceRecord = Pick<ExpenseTransaction, "type" | "source"> | Pick<IncomeTransaction, "type" | "source" | "revision"> |
  Extract<Transaction, { category: null }>;

export function TransactionRowActions({ record, lang, onEdit, onChanged }: {
  record: SourceRecord; lang: Language; onEdit: () => void; onChanged: () => void;
}) {
  const t = copy[lang];
  if (record.type !== "income" && record.type !== "expense") {
    const editLabel = record.type === "adjustment" ? t.editAdjustment : record.type === "exchange" ? t.editExchange : t.editTransfer;
    return <>
      <Button variant="ghost" className="size-11 p-0" aria-label={editLabel} title={editLabel} onClick={onEdit}><Pencil size={17} aria-hidden /></Button>
      {record.type === "adjustment" ? <DeleteAdjustmentAction entry={record.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} /> :
        <DeleteTransferAction entry={record.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />}
    </>;
  }
  const income = record.type === "income";
  const editLabel = income ? t.editIncomeAction : t.editAction;
  return <>
    {(income || !record.source.voided) && <Button variant="ghost" className="size-11 p-0 motion-safe:transition-transform motion-safe:active:scale-95"
      aria-label={editLabel} title={editLabel} aria-haspopup={income ? "dialog" : undefined} onClick={onEdit}><Pencil size={17} strokeWidth={1.8} aria-hidden /></Button>}
    {income ? <DeleteIncomeAction income={record.source} revision={record.revision} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />
      : <DeleteExpenseAction expense={record.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />}
  </>;
}
