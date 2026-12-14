import { Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { categories, type Expense, type Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { Amount } from "./components/Amount.tsx";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage, readableDate } from "./copy.ts";

export function DeleteExpenseAction({ expense, lang, iconOnly = false, onDeleted, onRefresh }: {
  expense: Expense; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const stale = error === "conflict" || error === "not-found";
  const { payment } = expense;

  function open() {
    setError(null);
    dialog.current?.showModal();
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteExpense(expense.id, expense.revision);
      dialog.current?.close();
      onDeleted();
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button variant={iconOnly ? "ghost" : "outline"} className={iconOnly ? "size-11 p-0 text-destructive" : "text-destructive"}
      aria-label={iconOnly ? t.deleteExpense : undefined} title={iconOnly ? t.deleteExpense : undefined} onClick={open}>
      <Trash2 size={17} aria-hidden />{!iconOnly && t.deleteExpense}
    </Button>
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (stale) onRefresh(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45"
    >
      <h2 id={`${id}-title`} className="text-2xl font-bold">{t.deleteConfirm}</h2>
      <p id={`${id}-effect`} className="mt-2 text-sm text-muted-foreground">{t.deleteEffect}</p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-muted px-3 py-2">
        <div>
          <p className="font-semibold">{categories[expense.category][lang]}</p>
          <p className="text-sm text-muted-foreground">{readableDate(payment.paidOn, lang)}</p>
        </div>
        <Amount value={payment.originalAmount} currency={payment.currency} className="font-semibold" />
      </div>
      <form className="mt-4 grid gap-4" noValidate onSubmit={confirm}>
        {expense.note && <p dir="auto" className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{expense.note}</p>}
        {error != null && <p role="alert" className="text-sm text-destructive">
          {error === "conflict" ? t.deleteConflict : errorMessage(error, lang)}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => dialog.current?.close()}>{t.cancel}</Button>
          <Button type="submit" variant="destructive" disabled={busy || stale}>{busy ? t.deletingExpense : t.deleteExpense}</Button>
        </div>
      </form>
    </dialog>
  </>;
}
