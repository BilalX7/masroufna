import { X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { Currency, Language } from "../shared/expenses.ts";
import { latinDigits, parseOpeningBalance } from "../shared/money.ts";
import { validateWalletInput, walletCorrectionReasonMaxLength, walletNameMaxLength, walletTypes,
  type Wallet, type WalletInput, type WalletEditInput, type ProjectedWalletBalance } from "../shared/wallets.ts";
import { balanceWarning, failureCode } from "./api.ts";
import { copy, errorMessage } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { CurrencyPills } from "./components/ChoicePills.tsx";
import { Button, Input, Select } from "./components/ui.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { WalletBalanceReview } from "./WalletBalanceReview.tsx";

type EditReview = Omit<WalletEditInput, keyof WalletInput>;

function editableDetails({ name, currency, type, openingBalance, isDefault }: Wallet): WalletInput {
  return { name, currency, type, openingBalance, isDefault };
}

export function WalletForm({ lang, initial, editing, initialCurrency = "USD", preparing, onSave, onReview, onClose }: {
  lang: Language; initial?: WalletInput; editing?: Wallet; initialCurrency?: Currency; preparing: boolean;
  onSave: (input: WalletInput, submissionId: string, editReview?: EditReview) => Promise<void>;
  onReview: (name: string) => Promise<Wallet | null>;
  onClose: () => void;
}) {
  const t = copy[lang];
  const [draft, setDraft] = useState<WalletInput>(editing ? editableDetails(editing) :
    initial ?? { name: "", currency: initialCurrency, type: "cash", openingBalance: "0", isDefault: false });
  const [current, setCurrent] = useState(editing);
  const [reason, setReason] = useState("");
  const [reviewedCurrency, setReviewedCurrency] = useState(false);
  const [warning, setWarning] = useState<ProjectedWalletBalance[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [failure, setFailure] = useState<{ code: unknown; uncertain: boolean } | null>(null);
  const [reviewed, setReviewed] = useState<Wallet | null | undefined>(undefined);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);
  const submission = useRef(crypto.randomUUID());
  const editSubmission = useRef<{ payload: string; key: string } | null>(null);
  const submitting = useRef(false);
  const dialog = useModalDialog(() => { if (!submitting.current && !failure && !warning) onClose(); });
  const currencyChanged = current !== undefined && current.currency !== draft.currency;
  const openingChanged = current !== undefined && current.openingBalance !== parseOpeningBalance(draft.openingBalance);
  const currencyConflict = currencyChanged && (current?.hasFinancialReferences || current?.hasSavingsEarmarks);

  function set<K extends keyof WalletInput>(key: K, value: WalletInput[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
    if (key === "currency" || key === "openingBalance") setReviewedCurrency(false);
    setError(null);
  }

  async function save(confirmedBalances?: ProjectedWalletBalance[]) {
    if (submitting.current) return;
    if (reviewRequired) { setFailure({ code: "unavailable", uncertain: true }); return; }
    const result = validateWalletInput(draft);
    if ("error" in result) { setError(result.error); return; }
    if (currencyConflict) return;
    if (currencyChanged && !reviewedCurrency) { setError("wallet-currency-review"); return; }
    if (openingChanged && !reason.trim()) { setError("wallet-opening-reason"); return; }
    const editReview = current && { revision: current.revision, reason: openingChanged ? reason.trim() : "", reviewedCurrency };
    if (editReview) {
      const payload = JSON.stringify({ ...result.wallet, ...editReview });
      if (editSubmission.current?.payload !== payload) editSubmission.current = { payload, key: crypto.randomUUID() };
    }
    submitting.current = true;
    setBusy(true);
    try {
      await onSave(result.wallet, editSubmission.current?.key ?? submission.current, editReview && { ...editReview, confirmedBalances });
      setWarning(null);
      onClose();
    } catch (cause) {
      const balances = balanceWarning(cause);
      setWarning(balances);
      if (balances) return;
      const code = failureCode(cause);
      if (["wallet-name", "wallet-name-taken", "currency", "wallet-type", "wallet-opening-balance", "wallet-default-taken", "wallet-currency-review", "wallet-opening-reason"].includes(String(code))) {
        setError(code);
      } else {
        const uncertain = !["request", "forbidden", "sign-in", "wallet-tracking-inactive", "wallet-submission-used"].includes(String(code));
        setFailure({ code, uncertain });
        setReviewRequired(uncertain);
        setReviewed(undefined);
        setReviewError(null);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function review() {
    setReviewing(true);
    setReviewError(null);
    try {
      const latest = await onReview(draft.name);
      setReviewed(latest);
      if (current && latest && (failure?.code === "conflict" || failure?.code === "wallet-currency-referenced")) {
        setDraft(previous => {
          const currencySettingsChanged = previous.currency !== current.currency ||
            previous.openingBalance !== current.openingBalance || previous.isDefault !== current.isDefault;
          // Keep amounts and default choices in the currency where the Owner made them.
          const currencySettings = latest.currency !== current.currency && currencySettingsChanged ? previous : {
            currency: previous.currency === current.currency ? latest.currency : previous.currency,
            openingBalance: previous.openingBalance === current.openingBalance && previous.currency === current.currency
              ? latest.openingBalance : previous.openingBalance,
            isDefault: previous.isDefault === current.isDefault && previous.currency === current.currency
              ? latest.isDefault : previous.isDefault,
          };
          return {
            currency: currencySettings.currency, openingBalance: currencySettings.openingBalance, isDefault: currencySettings.isDefault,
            name: previous.name === current.name ? latest.name : previous.name,
            type: previous.type === current.type ? latest.type : previous.type,
          };
        });
        setCurrent(latest);
        setReviewedCurrency(false);
      }
      setReviewRequired(false);
    } catch (cause) {
      setReviewError(failureCode(cause));
    } finally {
      setReviewing(false);
    }
  }

  const fieldError = (...codes: string[]) => codes.includes(String(error)) && <span role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</span>;
  const title = editing ? t.walletEdit : initial ? t.walletEditDraft : t.walletAdd;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }
  return <><dialog {...dialog} className="expense-dialog" aria-labelledby="wallet-form-title">
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="wallet-form-title" className="text-xl font-semibold">{title}</h2>
        <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={onClose}><X size={17} aria-hidden /></Button>
      </div>
      <form noValidate className="grid gap-4" onSubmit={submit}>
        <fieldset disabled={busy || reviewRequired} className="grid min-w-0 gap-4">
          <label className="grid gap-1.5 text-sm font-semibold">{t.walletName}
            <Input aria-label={t.walletName} autoFocus dir="auto" maxLength={walletNameMaxLength} value={draft.name} onChange={event => set("name", event.target.value)} aria-invalid={error === "wallet-name" || error === "wallet-name-taken"} className="font-normal" />
            {fieldError("wallet-name", "wallet-name-taken")}
          </label>
          <div className="field-grid stack-narrow items-start">
            <fieldset disabled={current?.hasFinancialReferences || current?.hasSavingsEarmarks} className="min-w-0">
              <CurrencyPills lang={lang} value={draft.currency} onChange={value => set("currency", value)} invalid={error === "currency"} />
              {(current?.hasFinancialReferences || current?.hasSavingsEarmarks) && <p className="mt-1 text-sm text-muted-foreground">{t.walletCurrencyLocked}</p>}
              {fieldError("currency")}
            </fieldset>
            <label className="grid gap-1.5 text-sm font-semibold">{t.walletType}
              <Select aria-label={t.walletType} value={draft.type} onChange={event => set("type", event.target.value as WalletInput["type"])} className="font-normal">
                {walletTypes.map(type => <option key={type} value={type}>{t.walletTypes[type]}</option>)}
              </Select>{fieldError("wallet-type")}
            </label>
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">{t.openingBalance}
            <Input aria-label={t.openingBalance} dir="ltr" className="money font-normal" inputMode="decimal" value={draft.openingBalance} maxLength={64}
              onChange={event => set("openingBalance", latinDigits(event.target.value))} aria-invalid={error === "wallet-opening-balance"} />
            {fieldError("wallet-opening-balance")}
          </label>
          {currencyConflict && current && <div className="grid gap-2 rounded-xl bg-gold-soft p-3 text-sm">
            <p role="alert">{t.walletCurrencyLocked}</p>
            <span>{t.openingBalance} <Amount value={current.openingBalance} currency={current.currency} className="money font-semibold" /></span>
            <Button variant="outline" className="justify-self-start rounded-full" onClick={() => {
              setDraft(previous => ({ ...previous, currency: current.currency, openingBalance: current.openingBalance, isDefault: current.isDefault }));
              setReason("");
              setError(null);
            }}>{t.walletUseCurrentCurrency}</Button>
          </div>}
          {currencyChanged && !currencyConflict && <div className="grid gap-2 rounded-xl bg-gold-soft p-3 text-sm">
            <Amount value={parseOpeningBalance(draft.openingBalance) ?? "0"} currency={draft.currency} className="money font-semibold" />
            <label className="flex items-center gap-2"><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={reviewedCurrency}
              onChange={event => { setReviewedCurrency(event.target.checked); setError(null); }} />{t.walletReviewCurrency}</label>
            {fieldError("wallet-currency-review")}
          </div>}
          {openingChanged && <label className="grid gap-1.5 text-sm font-semibold">{t.walletOpeningReason}
            <Input dir="auto" value={reason} maxLength={walletCorrectionReasonMaxLength} aria-invalid={error === "wallet-opening-reason"}
              onChange={event => { setReason(event.target.value); setError(null); }} className="font-normal" />
            {fieldError("wallet-opening-reason")}
          </label>}
          {!editing && <p className="rounded-xl bg-gold-soft p-3 text-sm text-muted-foreground">{t.walletFundingHelp}</p>}
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-primary" checked={draft.isDefault} onChange={event => set("isDefault", event.target.checked)} />{t.setDefaultWallet}
          </label>
          {fieldError("wallet-default-taken")}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>{t.cancel}</Button>
          <Button type="submit" className="flex-1 rounded-full" disabled={busy || currencyConflict}>{busy ? t.saving : reviewRequired ? t.walletReview : editing ? t.walletSaveEdit : preparing ? t.walletPrepare : t.walletSave}</Button>
        </div>
      </form>
    </div>
  </dialog>{warning && <WalletBalanceReview lang={lang} balances={warning} busy={busy}
    onConfirm={() => void save(warning)} onCancel={() => setWarning(null)} />}
  {failure && <ActionErrorDialog lang={lang} title={editing ? t.walletEditFailed : t.walletCreationFailed}
    description={failure.code === "conflict" && editing ? t.walletEditConflict :
      failure.code === "wallet-currency-referenced" ? errorMessage(failure.code, lang) :
        failure.uncertain ? t.walletReviewDetail : errorMessage(failure.code, lang)} pending={reviewing}
    onDismiss={() => setFailure(null)} actions={<>
      <Button variant="outline" disabled={reviewing} onClick={() => setFailure(null)}>{t.backToDraft}</Button>
      {failure.uncertain && reviewed === undefined && <Button disabled={reviewing} onClick={() => void review()}>{reviewing ? t.loading : t.walletReview}</Button>}
    </>}>
    {reviewError != null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    {reviewed !== undefined && <div role="status" className="mt-3 grid gap-1 rounded-xl border border-border p-3 text-start text-sm">
      {reviewed ? <><p className="font-semibold"><bdi>{reviewed.name}</bdi></p><p>{t.walletTypes[reviewed.type]}</p>
        <p>{t.openingBalance} <Amount value={reviewed.openingBalance} currency={reviewed.currency} className="money font-semibold" /></p>
        <p>{t.walletBalance} <Amount value={reviewed.balance} currency={reviewed.currency} className="money font-semibold" /></p>
        {reviewed.isDefault && <p>{t.defaultWallet}</p>}</> : <p>{t.walletNotInOverview}</p>}
    </div>}
  </ActionErrorDialog>}</>;
}
