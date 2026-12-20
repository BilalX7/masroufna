import { Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Language } from "../shared/expenses.ts";
import { failureCode } from "./api.ts";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage } from "./copy.ts";
import { cn } from "./lib/utils.ts";

const actionMotion = "motion-safe:transition-transform motion-safe:active:scale-95";

export function DeleteRecordAction({ lang, iconOnly = false, disabled = false, triggerLabel, labels, summary, note, onConfirm, onDeleted, onRefresh }: {
  lang: Language; iconOnly?: boolean; disabled?: boolean; triggerLabel?: string;
  labels: { action: string; title: string; effect: string; conflict: string; notFound?: string; refresh?: string };
  summary: ReactNode; note: string | null;
  onConfirm: () => Promise<unknown>; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reviewed, setReviewed] = useState<{ summary: ReactNode; note: string | null; confirm: () => Promise<unknown> } | null>(null);
  const stale = error === "conflict" || error === "not-found";
  const reviewedNote = reviewed ? reviewed.note : note;

  function open() {
    setError(null);
    setReviewed({ summary, note, confirm: onConfirm });
    dialog.current?.showModal();
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || disabled || !reviewed) return;
    setBusy(true);
    setError(null);
    try {
      await reviewed.confirm();
      dialog.current?.close();
      onDeleted();
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button variant={iconOnly ? "ghost" : "outline"} className={cn(actionMotion, "text-destructive", iconOnly ? "size-11 p-0" : "rounded-full")}
      aria-label={triggerLabel ?? (iconOnly ? labels.action : undefined)} title={iconOnly ? labels.action : undefined} disabled={disabled}
      aria-haspopup="dialog" onClick={open}>
      <Trash2 size={17} strokeWidth={1.8} aria-hidden />{!iconOnly && labels.action}
    </Button>
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => {
        if (dialog.current?.open) return;
        setReviewed(null);
        if (stale) onRefresh();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border border-border bg-background p-5 text-foreground shadow-xl backdrop:bg-foreground/80 sm:p-6"
    >
      <h2 id={`${id}-title`} className="text-center text-xl font-semibold sm:text-start">{labels.title}</h2>
      <p id={`${id}-effect`} className="mt-2 text-center text-sm text-muted-foreground sm:text-start">{labels.effect}</p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-muted px-3 py-2">
        {reviewed?.summary ?? summary}
      </div>
      <form className="mt-4 grid gap-4" noValidate onSubmit={confirm}>
        {reviewedNote && <p dir="auto" className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{reviewedNote}</p>}
        {error != null && <p role="alert" className="text-sm text-destructive">
          {error === "conflict" ? labels.conflict : error === "not-found" && labels.notFound ? labels.notFound : errorMessage(error, lang)}
        </p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button variant="outline" className={cn("rounded-full", actionMotion)} disabled={busy} onClick={() => dialog.current?.close()}>
            {stale && labels.refresh ? labels.refresh : t.cancel}
          </Button>
          <Button type="submit" variant="destructive" className={cn("rounded-full", actionMotion)} disabled={busy || stale || disabled}>
            {busy ? t.deleting : labels.action}
          </Button>
        </div>
      </form>
    </dialog>
  </>;
}
