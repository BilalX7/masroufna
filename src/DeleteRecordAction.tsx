import { Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Language } from "../shared/expenses.ts";
import { failureCode } from "./api.ts";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage } from "./copy.ts";

export function DeleteRecordAction({ lang, iconOnly = false, labels, summary, note, onConfirm, onDeleted, onRefresh }: {
  lang: Language; iconOnly?: boolean;
  labels: { action: string; title: string; effect: string; conflict: string; notFound?: string; refresh?: string };
  summary: ReactNode; note: string | null;
  onConfirm: () => Promise<unknown>; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const stale = error === "conflict" || error === "not-found";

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
      await onConfirm();
      dialog.current?.close();
      onDeleted();
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button variant={iconOnly ? "ghost" : "outline"} className={iconOnly ? "size-11 p-0 text-destructive" : "rounded-full text-destructive"}
      aria-label={iconOnly ? labels.action : undefined} title={iconOnly ? labels.action : undefined}
      aria-haspopup="dialog" onClick={open}>
      <Trash2 size={17} aria-hidden />{!iconOnly && labels.action}
    </Button>
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (stale) onRefresh(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45 sm:p-6"
    >
      <h2 id={`${id}-title`} className="text-xl font-semibold">{labels.title}</h2>
      <p id={`${id}-effect`} className="mt-2 text-sm text-muted-foreground">{labels.effect}</p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-muted px-3 py-2">
        {summary}
      </div>
      <form className="mt-4 grid gap-4" noValidate onSubmit={confirm}>
        {note && <p dir="auto" className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{note}</p>}
        {error != null && <p role="alert" className="text-sm text-destructive">
          {error === "conflict" ? labels.conflict : error === "not-found" && labels.notFound ? labels.notFound : errorMessage(error, lang)}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => dialog.current?.close()}>
            {stale && labels.refresh ? labels.refresh : t.cancel}
          </Button>
          <Button type="submit" variant="destructive" className="rounded-full" disabled={busy || stale}>
            {busy ? t.deletingExpense : labels.action}
          </Button>
        </div>
      </form>
    </dialog>
  </>;
}
