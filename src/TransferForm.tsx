import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { dateToday } from "../shared/calendar.ts";
import { expenseNoteMaxLength, type Currency, type Language } from "../shared/expenses.ts";
import { latinDigits, parseAmount } from "../shared/money.ts";
import { transferEffects, type Transfer, type TransferInput } from "../shared/transfers.ts";
import { balanceAfterEffects, type ProjectedWalletBalance, type Wallet } from "../shared/wallets.ts";
import { api, balanceWarning, failureCode } from "./api.ts";
import { copy, displayLocale, errorMessage } from "./copy.ts";
import { ActionErrorDialog, useActionFeedback } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { Button, Input, Select, Textarea } from "./components/ui.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { WalletBalanceReview } from "./WalletBalanceReview.tsx";

type Draft = Omit<TransferInput, "confirmedBalances" | "note" | "afterOpeningCounts"> & { note: string; afterOpeningCounts: boolean };

function draftFrom(entry?: Transfer): Draft {
  return { fromWalletId: entry?.from.id ?? "", toWalletId: entry?.to.id ?? "", amount: entry?.originalAmount ?? "",
    effectiveDate: entry?.effectiveDate ?? dateToday(), note: entry?.note ?? "", afterOpeningCounts: Boolean(entry) };
}

async function getWallets(entry?: Transfer, signal?: AbortSignal) {
  const { wallets } = await api.wallets(signal);
  if (!entry) return wallets;
  const missing = [entry.from.id, entry.to.id].filter(id => !wallets.some(wallet => wallet.id === id));
  return [...wallets, ...await Promise.all(missing.map(id => api.wallet(id, signal)))];
}

function matchesDraft(entry: Transfer, draft: Draft) {
  return entry.from.id === draft.fromWalletId && entry.to.id === draft.toWalletId && entry.originalAmount === parseAmount(draft.amount) &&
    entry.effectiveDate === draft.effectiveDate && entry.note === (draft.note.trim() || null);
}

export function TransferForm({ lang, entry, onClose, onSaved }: {
  lang: Language; entry?: Transfer; onClose: () => void; onSaved: (entry: Transfer) => void;
}) {
  const t = copy[lang];
  const [baseline, setBaseline] = useState(entry);
  const [draft, setDraft] = useState(() => draftFrom(entry));
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [reviewedRecord, setReviewedRecord] = useState<Transfer | null>(null);
  const [recovered, setRecovered] = useState<Transfer | null>(null);
  const [draftAmountCurrency, setDraftAmountCurrency] = useState<Currency | null>(null);
  const [confirmedAmountCurrency, setConfirmedAmountCurrency] = useState<Currency | null>(null);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<ProjectedWalletBalance[] | null>(null);
  const pending = useRef(false);
  const key = useRef(crypto.randomUUID());
  const { showSuccess } = useActionFeedback();
  const dialog = useModalDialog(() => { if (!pending.current && !failure && !warning) onClose(); });

  useEffect(() => {
    const controller = new AbortController();
    void getWallets(entry, controller.signal).then(result => {
      if (!controller.signal.aborted) { setWallets(result); setLoadError(null); }
    }, cause => { if (!controller.signal.aborted) setLoadError(failureCode(cause)); });
    return () => controller.abort();
  }, [entry, attempt]);

  const from = wallets?.find(wallet => wallet.id === draft.fromWalletId);
  const to = wallets?.find(wallet => wallet.id === draft.toWalletId);
  const openingDate = from && to && (from.openingDate > to.openingDate ? from.openingDate : to.openingDate);
  const needsOpening = openingDate && openingDate === draft.effectiveDate;
  const needsAmountReview = from && draftAmountCurrency && draftAmountCurrency !== from.currency;
  const amount = parseAmount(draft.amount);
  const fromOptions = (wallets ?? []).filter(wallet => !wallet.archived || wallet.id === baseline?.from.id);
  const toOptions = (wallets ?? []).filter(wallet => wallet.id !== from?.id && wallet.currency === from?.currency &&
    (!wallet.archived || wallet.id === baseline?.to.id));
  const hasPair = wallets?.some(wallet => !wallet.archived && wallets.some(other => !other.archived && other.id !== wallet.id && other.currency === wallet.currency));
  const previousEffects = transferEffects(baseline);
  const nextEffects = from && to && from.id !== to.id && from.currency === to.currency && amount ? transferEffects({ from, to, originalAmount: amount }) : [];

  function set<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft(previous => ({ ...previous, [field]: value, ...(["fromWalletId", "toWalletId", "effectiveDate"].includes(field) && { afterOpeningCounts: false }) }));
    if (field === "amount") { setDraftAmountCurrency(null); setConfirmedAmountCurrency(null); }
    setError(null);
  }

  function finish(saved: Transfer & { restoredWallets?: string[] }) {
    showSuccess({ title: entry ? t.transferCorrected : t.transferSaved,
      detail: <><Amount value={saved.originalAmount} currency={saved.currency} className="money" />
        {!!saved.restoredWallets?.length && <> · {t.walletRestored} <bdi>{saved.restoredWallets.join(" · ")}</bdi></>}</> });
    onSaved(saved);
  }

  async function save(confirmedBalances?: ProjectedWalletBalance[]) {
    if (pending.current || !wallets) return;
    if (needsReview) { setFailure("unavailable"); return; }
    if (!from || !to || from.id === to.id) { setError("transfer-pair"); return; }
    if (from.currency !== to.currency) { setError("transfer-currency"); return; }
    if (needsAmountReview && confirmedAmountCurrency !== from.currency) return;
    if (!amount) { setError("amount"); return; }
    if (!draft.effectiveDate || (openingDate && draft.effectiveDate < openingDate) || draft.effectiveDate > dateToday()) { setError("transfer-date"); return; }
    if (needsOpening && !draft.afterOpeningCounts) { setError("transfer-opening"); return; }
    pending.current = true;
    setBusy(true);
    setReviewError(null);
    try {
      const input = { ...draft, amount, note: draft.note.trim() || null, confirmedBalances };
      finish(baseline ? await api.correctTransfer(baseline.id, { ...input, revision: baseline.revision }) : await api.recordTransfer(input, key.current));
    } catch (cause) {
      const balances = balanceWarning(cause);
      setWarning(balances);
      if (balances) return;
      const code = failureCode(cause);
      if (["transfer-pair", "transfer-currency", "transfer-date", "transfer-opening", "amount", "note"].includes(String(code))) setError(code);
      else {
        setFailure(code);
        setReviewed(false);
        setReviewedRecord(null);
        setNeedsReview(!["forbidden", "sign-in", "request", "not-found", "wallet-tracking-inactive", "transfer-submission-gone"].includes(String(code)));
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function review() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setReviewError(null);
    try {
      let latest: Transfer | undefined;
      try { latest = baseline ? await api.transfer(baseline.id) : await api.lookupTransferSubmission(key.current); }
      catch (cause) { if (baseline || failureCode(cause) !== "not-found") throw cause; }
      if (latest && (!baseline || (latest.revision > baseline.revision && matchesDraft(latest, draft)))) {
        setRecovered(latest);
        return;
      }
      const refreshed = await getWallets(latest);
      setWallets(refreshed);
      if (baseline && latest && baseline.revision !== latest.revision) {
        const before = draftFrom(baseline);
        const current = draftFrom(latest);
        if (draft.amount !== before.amount) setDraftAmountCurrency(draftAmountCurrency ?? from?.currency ?? baseline.currency);
        setConfirmedAmountCurrency(null);
        setDraft(previous => ({
          fromWalletId: previous.fromWalletId === before.fromWalletId ? current.fromWalletId : previous.fromWalletId,
          toWalletId: previous.toWalletId === before.toWalletId ? current.toWalletId : previous.toWalletId,
          amount: previous.amount === before.amount ? current.amount : previous.amount,
          effectiveDate: previous.effectiveDate === before.effectiveDate ? current.effectiveDate : previous.effectiveDate,
          note: previous.note === before.note ? current.note : previous.note, afterOpeningCounts: false,
        }));
        setBaseline(latest);
        setReviewedRecord(latest);
      }
      setReviewed(true);
      setNeedsReview(false);
    } catch (cause) {
      setReviewError(failureCode(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  const fieldError = (...codes: string[]) => codes.includes(String(error)) && <span role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</span>;
  const title = entry ? t.editTransfer : t.addTransfer;
  const reviewedTransfer = recovered ?? reviewedRecord;
  return <><dialog {...dialog} className="expense-dialog" aria-labelledby="transfer-form-title">
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="transfer-form-title" className="text-xl font-semibold">{title}</h2>
        <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={onClose}><X size={18} aria-hidden /></Button>
      </div>
      {loadError != null ? <div className="grid gap-2"><p role="alert">{errorMessage(loadError, lang)}</p>
        <Button variant="outline" onClick={() => { setLoadError(null); setAttempt(previous => previous + 1); }}>{t.retry}</Button></div> :
        !wallets ? <p role="status">{t.loading}</p> : !entry && !hasPair ? <p>{t.transferUnavailable}</p> :
        <form noValidate className="grid gap-4" onSubmit={submit}>
          <fieldset disabled={busy || needsReview} className="grid min-w-0 gap-4">
            <div className="field-grid stack-narrow">
              <label className="grid gap-1.5 text-sm font-semibold">{t.transferFrom}
                <Select aria-label={t.transferFrom} value={draft.fromWalletId} onChange={event => {
                  const id = event.target.value;
                  setDraft(previous => ({ ...previous, fromWalletId: id, afterOpeningCounts: false, toWalletId: id === to?.id || wallets.find(wallet => wallet.id === id)?.currency !== to?.currency ? "" : previous.toWalletId }));
                  setConfirmedAmountCurrency(null);
                  setError(null);
                }}><option value="">{t.chooseTransferWallet}</option>
                  {fromOptions.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name} · {wallet.currency}</option>)}
                </Select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">{t.transferTo}
                <Select aria-label={t.transferTo} value={draft.toWalletId} onChange={event => set("toWalletId", event.target.value)} disabled={!from}>
                  <option value="">{t.chooseTransferWallet}</option>
                  {toOptions.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name} · {wallet.currency}</option>)}
                </Select>
              </label>
            </div>
            {needsAmountReview && <div className="grid gap-2 rounded-xl bg-gold-soft p-3 text-sm">
              <p>{t.transferRecheckAmount}</p>
              <label className="flex items-center gap-2"><input type="checkbox" className="size-5 shrink-0 accent-primary"
                checked={confirmedAmountCurrency === from.currency} onChange={event => setConfirmedAmountCurrency(event.target.checked ? from.currency : null)} />
                {t.transferConfirmAmount} <bdi>{from.currency}</bdi>
              </label>
            </div>}
            {fieldError("transfer-pair", "transfer-currency")}
            <div className="field-grid stack-narrow">
              <label className="grid gap-1.5 text-sm font-semibold">{t.transferAmount}
                <Input dir="ltr" className="money" inputMode="decimal" maxLength={64} value={draft.amount} onChange={event => set("amount", latinDigits(event.target.value))} />
                {fieldError("amount")}
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">{t.transferDate}
                <Input type="date" dir="ltr" className="money" lang={displayLocale(lang)} max={dateToday()} min={openingDate || undefined}
                  value={draft.effectiveDate} onChange={event => set("effectiveDate", event.target.value)} />
                {fieldError("transfer-date")}
              </label>
            </div>
            {needsOpening && <label className="flex items-center gap-2 rounded-xl bg-gold-soft p-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={draft.afterOpeningCounts} onChange={event => set("afterOpeningCounts", event.target.checked)} />
              {t.transferAfterOpening}
            </label>}
            {fieldError("transfer-opening")}
            <label className="grid gap-1.5 text-sm font-semibold">{t.optionalNote}
              <Textarea dir="auto" maxLength={expenseNoteMaxLength} value={draft.note} onChange={event => set("note", event.target.value)} />
              {fieldError("note")}
            </label>
          </fieldset>
          {nextEffects.length > 0 && <section className="grid gap-2 rounded-xl bg-muted p-3 text-sm" aria-label={t.walletProjectedBalances}>
            <h3 className="font-semibold">{t.walletProjectedBalances}</h3>
            {wallets.filter(wallet => [...previousEffects, ...nextEffects].some(effect => effect.id === wallet.id)).map(wallet => {
              const next = nextEffects.find(effect => effect.id === wallet.id);
              return <div key={wallet.id} className="flex flex-wrap justify-between gap-2">
                <bdi className="[overflow-wrap:anywhere]">{wallet.name}</bdi>
                <span className="flex flex-wrap gap-2">
                  {next && <Amount value={next.amount} currency={wallet.currency} signDisplay="always" className="money font-semibold" />}
                  <span>{t.walletProjectedBalance} <Amount value={balanceAfterEffects(wallet, previousEffects, nextEffects)} currency={wallet.currency} className="money font-semibold" /></span>
                </span>
              </div>;
            })}
          </section>}
          <p className="text-sm text-muted-foreground">{t.transferFeeHelp}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy} onClick={onClose}>{t.cancel}</Button>
            <Button type="submit" className="flex-1 rounded-full" disabled={busy || Boolean(needsAmountReview && confirmedAmountCurrency !== from.currency)}>
              {busy ? t.saving : needsReview ? t.refreshTransfer : entry ? t.saveCorrection : t.addTransfer}
            </Button>
          </div>
        </form>}
    </div>
  </dialog>
    {warning && <WalletBalanceReview lang={lang} balances={warning} busy={busy} onConfirm={() => void save(warning)} onCancel={() => setWarning(null)} />}
    {failure != null && <ActionErrorDialog lang={lang} title={recovered ? t.transferFound : t.transferSaveFailed} resolved={recovered !== null}
      description={recovered ? t.transferReviewConfirmed : needsReview ? t.transferReviewHelp : reviewed && !baseline ? t.transferAbsent : errorMessage(failure, lang)}
      pending={busy} onDismiss={() => setFailure(null)} actions={<>
        <Button variant="outline" disabled={busy} onClick={() => setFailure(null)}>{t.backToDraft}</Button>
        {recovered ? <Button onClick={() => onSaved(recovered)}>{t.viewSavedTransfer}</Button> :
          needsReview && <Button disabled={busy} onClick={() => void review()}>{t.refreshTransfer}</Button>}
      </>}>
      {reviewedTransfer && <ReviewedTransfer entry={reviewedTransfer} />}
      {reviewError != null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionErrorDialog>}
  </>;
}

function ReviewedTransfer({ entry }: { entry: Transfer }) {
  return <div className="mt-3 grid gap-1 rounded-xl border border-border p-3 text-start text-sm">
    <p><bdi>{entry.from.name}</bdi> <span aria-hidden className="inline-block rtl:rotate-180">→</span> <bdi>{entry.to.name}</bdi></p>
    <Amount value={entry.originalAmount} currency={entry.currency} className="money font-semibold" />
    <bdi dir="ltr" className="money">{entry.effectiveDate}</bdi>
    {entry.note && <p dir="auto" className="[overflow-wrap:anywhere]">{entry.note}</p>}
  </div>;
}
