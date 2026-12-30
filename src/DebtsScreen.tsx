import { useEffect, useRef, useState, type FormEvent } from "react";
import { HandCoins, Plus, X } from "lucide-react";
import { debtDirections, maxDebtPartyLength, validateDebtInput, type Debt, type DebtDirection, type DebtInput } from "../shared/debts.ts";
import type { Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { copy, errorMessage, readableDate } from "./copy.ts";
import { useActionFeedback } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { ChoicePills, CurrencyPills } from "./components/ChoicePills.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { Button, Input } from "./components/ui.tsx";
import { DebtRepaymentForm } from "./DebtRepaymentForm.tsx";
import { DebtSaveFeedback, useDebtSave } from "./DebtSaveFeedback.tsx";

function DebtDate({ value, lang }: { value: string; lang: Language }) {
  return <time dir="ltr" className="money" dateTime={value}>
    <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{readableDate(value, lang)}</bdi>
  </time>;
}

function directionChoices(lang: Language) {
  return debtDirections.map(value => ({ value, label: copy[lang].debtDirections[value] }));
}

export function DebtsScreen({ lang, canManage }: { lang: Language; canManage: boolean }) {
  const t = copy[lang];
  const [direction, setDirection] = useState<DebtDirection>("we-owe");
  const [debts, setDebts] = useState<Debt[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [repayingId, setRepayingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api.debts(controller.signal).then(records => {
      if (!controller.signal.aborted) setDebts(records);
    }, failure => {
      if (!controller.signal.aborted) setError(failureCode(failure));
    });
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setError(null);
    setDebts(null);
    setAttempt(previous => previous + 1);
  }

  function showSaved(debt: Debt) {
    setDebts(current => [debt, ...(current ?? []).filter(entry => entry.id !== debt.id)]);
    setDirection(debt.direction);
    setAdding(false);
  }

  function updateDebt(debt: Debt) {
    setDebts(current => current?.map(entry => entry.id === debt.id ? debt : entry) ?? null);
  }

  const repaying = debts?.find(debt => debt.id === repayingId);
  const visibleDebts = debts?.filter(debt => debt.direction === direction);
  return <section className="grid gap-5" aria-labelledby="debts-title">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="debts-title" className="text-3xl font-bold sm:text-4xl">{t.debts}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.debtsSubtitle}</p>
      </div>
      {canManage && <Button className="rounded-full" aria-haspopup="dialog" disabled={!debts} onClick={() => setAdding(true)}>
        <Plus size={18} strokeWidth={1.8} aria-hidden />{t.addDebt}
      </Button>}
    </header>
    <div className="max-w-sm">
      <ChoicePills label={t.debtView} name="debt-view" choices={directionChoices(lang)} value={direction} onChange={setDirection} />
    </div>
    {error != null && <div className="page-card grid gap-3 p-5">
      <p role="alert">{errorMessage(error, lang)}</p>
      <Button variant="outline" className="justify-self-start rounded-full" onClick={reload}>{t.retry}</Button>
    </div>}
    {error == null && !debts && <p role="status">{t.loading}</p>}
    {visibleDebts?.length === 0 && <div className="history-card grid justify-items-center gap-3 p-8 text-center">
      <span className="history-empty-icon grid size-14 place-items-center rounded-2xl"><HandCoins size={24} strokeWidth={1.8} aria-hidden /></span>
      <p className="font-semibold">{t.noDebts}</p>
    </div>}
    {!!visibleDebts?.length && <ul className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {visibleDebts.map(debt => <li key={debt.id} className="history-card grid min-w-0 gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 dir="auto" className="text-lg font-semibold [overflow-wrap:anywhere]">{debt.otherParty}</h2>
          {debt.remainingBalance === "0" && <span className="rounded-full bg-sage-soft px-2.5 py-1 text-xs font-semibold text-primary">{t.debtSettled}</span>}
        </div>
        <dl className="grid gap-2">
          <div><dt className="text-sm text-muted-foreground">{t.debtRemaining}</dt>
            <dd><Amount value={debt.remainingBalance} currency={debt.currency} className="money text-xl font-bold" /></dd></div>
          {debt.dueDate && <div className="flex flex-wrap items-baseline gap-x-2">
            <dt className="text-sm text-muted-foreground">{t.debtDueDate}</dt>
            <dd><DebtDate value={debt.dueDate} lang={lang} /></dd>
          </div>}
        </dl>
        <details id={`debt-history-${debt.id}`} className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer font-semibold">{t.debtHistory}</summary>
          {debt.repayments.length === 0 ? <p className="mt-2 text-muted-foreground">{t.debtNoRepayments}</p>
            : <ul className="mt-2 divide-y divide-border">
              {debt.repayments.map(repayment => <li key={repayment.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                <DebtDate value={repayment.repaidOn} lang={lang} />
                <Amount value={repayment.amount} currency={debt.currency} className="money font-semibold" />
              </li>)}
            </ul>}
        </details>
        {canManage && debt.remainingBalance !== "0" && <Button variant="outline" className="justify-self-start rounded-full motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog"
          onClick={() => setRepayingId(debt.id)}><Plus size={17} strokeWidth={1.8} aria-hidden />{t.addDebtRepayment}</Button>}
      </li>)}
    </ul>}
    {adding && canManage && <DebtForm lang={lang} direction={direction} onSaved={showSaved} onClose={refresh => {
      setAdding(false);
      if (refresh) reload();
    }} />}
    {repaying && canManage && <DebtRepaymentForm key={repaying.id} debt={repaying} lang={lang} onChanged={updateDebt}
      onSaved={saved => {
        updateDebt(saved);
        setRepayingId(null);
        if (saved.remainingBalance === "0") requestAnimationFrame(() => {
          const history = document.getElementById(`debt-history-${saved.id}`);
          if (history instanceof HTMLDetailsElement) {
            history.open = true;
            history.querySelector("summary")?.focus();
          }
        });
      }}
      onClose={refresh => { setRepayingId(null); if (refresh) reload(); }} />}
  </section>;
}

function DebtForm({ lang, direction, onSaved, onClose }: {
  lang: Language; direction: DebtDirection; onSaved: (debt: Debt) => void; onClose: (refresh: boolean) => void;
}) {
  const t = copy[lang];
  const { showSuccess } = useActionFeedback();
  const [draft, setDraft] = useState<DebtInput>({ otherParty: "", amount: "", direction, currency: "USD", dueDate: null });
  const dueDate = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<unknown>(null);
  const operation = useDebtSave({
    submit: api.recordDebt,
    review: async submissionId => (await api.reviewDebtSubmission(submissionId)).debt,
    onSaved(debt) {
      onSaved(debt);
      showSuccess({ title: t.debtSaved, detail: <bdi>{debt.otherParty}</bdi> });
    },
    onClose,
  });
  const { busy, failure, needsReview, close } = operation;
  const dialog = useModalDialog(() => { if (failure == null) close(); });

  function update<K extends keyof DebtInput>(field: K, value: DebtInput[K]) {
    setDraft(current => ({ ...current, [field]: value }));
    setFieldError(null);
  }

  function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!operation.prepare()) return;
    if (dueDate.current?.validity.badInput) {
      setFieldError("debt-due-date");
      return;
    }
    const parsed = validateDebtInput(draft);
    if (parsed.error !== undefined) {
      setFieldError(parsed.error);
      return;
    }
    void operation.save(parsed.value);
  }

  const invalidMessage = (code: string) => fieldError === code && <span id={code} role="alert" className="text-sm text-destructive">{errorMessage(code, lang)}</span>;

  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby="debt-form-title">
      <div className="expense-dialog-body grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="debt-form-title" className="text-xl font-semibold">{t.addDebt}</h2>
          <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={close}><X size={17} strokeWidth={1.8} aria-hidden /></Button>
        </div>
        <form className="grid gap-4" noValidate onSubmit={save}>
          <fieldset className="grid min-w-0 gap-4" disabled={busy || needsReview}>
            <label className="grid gap-1.5 text-sm font-semibold">{t.debtOtherParty}
              <Input autoFocus dir="auto" aria-label={t.debtOtherParty} required maxLength={maxDebtPartyLength} value={draft.otherParty}
                onChange={event => update("otherParty", event.target.value)} aria-invalid={fieldError === "debt-other-party"} aria-describedby={fieldError === "debt-other-party" ? "debt-other-party" : undefined} />
              {invalidMessage("debt-other-party")}
            </label>
            <ChoicePills label={t.debtDirection} name="debt-direction" choices={directionChoices(lang)}
              value={draft.direction} onChange={value => update("direction", value)} />
            <div className="field-grid stack-narrow items-start">
              <CurrencyPills lang={lang} value={draft.currency} onChange={value => update("currency", value)} />
              <label className="grid gap-1.5 text-sm font-semibold">{t.debtAmount}
                <Input dir="ltr" inputMode="decimal" aria-label={t.debtAmount} required maxLength={64} className="money" value={draft.amount}
                  onChange={event => update("amount", event.target.value)} aria-invalid={fieldError === "amount"} aria-describedby={fieldError === "amount" ? "amount" : undefined} />
                {invalidMessage("amount")}
              </label>
            </div>
            <label className="grid gap-1.5 text-sm font-semibold">{t.debtOptionalDueDate}
              <Input ref={dueDate} type="date" dir="ltr" className="money" aria-label={t.debtOptionalDueDate} value={draft.dueDate ?? ""} aria-invalid={fieldError === "debt-due-date"}
                aria-describedby={fieldError === "debt-due-date" ? "debt-due-date" : undefined}
                onChange={event => update("dueDate", event.target.value || null)} />
              {invalidMessage("debt-due-date")}
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" type="button" disabled={busy} onClick={close}>{t.cancel}</Button>
            <Button type="submit" className="flex-1 rounded-full" disabled={busy}>{busy ? t.saving : needsReview ? t.reviewRecords : t.addDebt}</Button>
          </div>
        </form>
      </div>
    </dialog>
    <DebtSaveFeedback lang={lang} kind="debt" operation={operation} retry={() => save()} />
  </>;
}
