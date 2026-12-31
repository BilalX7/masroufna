import { X } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { TransactionType } from "../../../shared/transactions.ts";
import { Button } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { copy } from "../../i18n/copy.ts";

export function TransactionChooser({ lang, onChoose, onClose }: {
  lang: Language; onChoose: (type: TransactionType) => void; onClose: () => void;
}) {
  const t = copy[lang];
  const dialog = useModalDialog(onClose);

  return <dialog {...dialog} className="expense-dialog max-w-sm" aria-labelledby="transaction-chooser-title">
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="transaction-chooser-title" className="text-xl font-semibold">{t.chooseTransaction}</h2>
        <Button variant="ghost" className="size-11 shrink-0 rounded-full p-0 text-muted-foreground" aria-label={t.close} onClick={onClose}><X size={18} strokeWidth={1.8} aria-hidden /></Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button autoFocus variant="outline" className="h-auto min-w-0 flex-col gap-2 rounded-[1.25rem] border-border bg-card px-2 py-4 text-primary motion-safe:transition-transform motion-safe:active:scale-95" onClick={() => onChoose("income")}>
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-sage-soft text-2xl">💰</span>
          <span className="text-base font-semibold">{t.income}</span>
          <span className="text-xs font-normal text-muted-foreground">{t.moneyReceived}</span>
        </Button>
        <Button variant="outline" className="h-auto min-w-0 flex-col gap-2 rounded-[1.25rem] border-border bg-card px-2 py-4 text-destructive motion-safe:transition-transform motion-safe:active:scale-95" onClick={() => onChoose("expense")}>
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-coral-soft text-2xl">💸</span>
          <span className="text-base font-semibold">{t.expense}</span>
          <span className="text-xs font-normal text-muted-foreground">{t.moneySpent}</span>
        </Button>
      </div>
    </div>
  </dialog>;
}
