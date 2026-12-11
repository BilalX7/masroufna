import { useRef, useState, type FormEvent } from "react";
import { categories, type Expense, type Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { Amount } from "./components/Amount.tsx";
import { Button, Textarea } from "./components/ui.tsx";
import { copy, errorMessage, readableDate } from "./copy.ts";

export function VoidExpenseAction({ expense, lang, onVoided, onRefresh }: {
  expense: Expense; lang: Language; onVoided: (expense: Expense) => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const stale = error === "conflict" || error === "voided";
  const { payment } = expense;

  function open() {
    setReason("");
    setError(null);
    dialog.current?.showModal();
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    if (!reason.trim()) {
      setError("void-reason");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await api.voidExpense(expense.id, { reason, revision: expense.revision });
      dialog.current?.close();
      onVoided(updated);
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button variant="outline" className="text-destructive" onClick={open}>{t.voidExpense}</Button>
    <dialog
      ref={dialog}
      aria-labelledby="void-title"
      aria-describedby="void-effect"
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (stale) onRefresh(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45"
    >
      <h2 id="void-title" className="text-2xl font-bold">{t.voidConfirm}</h2>
      <p id="void-effect" className="mt-2 text-sm text-muted-foreground">{t.voidEffect}</p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-muted px-3 py-2">
        <div>
          <p className="font-semibold">{categories[expense.category][lang]}</p>
          <p className="text-sm text-muted-foreground">{readableDate(payment.paidOn, lang)}</p>
        </div>
        <Amount value={payment.originalAmount} currency={payment.currency} lang={lang} className="font-semibold" />
      </div>
      <form className="mt-4 grid gap-4" noValidate onSubmit={confirm}>
        <label className="grid grid-cols-[minmax(0,1fr)] gap-1.5 text-sm font-semibold">
          {t.voidReason}
          <Textarea
            rows={3} value={reason} dir="auto" required disabled={busy || stale} className="min-w-0 resize-y"
            aria-invalid={error === "void-reason" || undefined}
            aria-describedby={error === "void-reason" ? "void-error" : undefined}
            onChange={event => { setReason(event.target.value); setError(null); }}
          />
        </label>
        {error != null && <p id="void-error" role="alert" className="text-sm text-destructive">
          {stale ? t.voidConflict : errorMessage(error, lang)}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => dialog.current?.close()}>{t.cancel}</Button>
          <Button type="submit" variant="destructive" disabled={busy || stale}>{busy ? t.saving : t.voidExpense}</Button>
        </div>
      </form>
    </dialog>
  </>;
}
