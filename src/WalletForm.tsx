import { X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { Currency, Language } from "../shared/expenses.ts";
import { latinDigits } from "../shared/money.ts";
import { validateWalletInput, walletNameMaxLength, walletTypes, type Wallet, type WalletInput } from "../shared/wallets.ts";
import { failureCode } from "./api.ts";
import { copy, errorMessage } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { CurrencyPills } from "./components/ChoicePills.tsx";
import { Button, Input, Select } from "./components/ui.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";

export function WalletForm({ lang, initial, initialCurrency = "USD", preparing, onSave, onReview, onClose }: {
  lang: Language; initial?: WalletInput; initialCurrency?: Currency; preparing: boolean;
  onSave: (input: WalletInput, submissionId: string) => Promise<void>;
  onReview: (name: string) => Promise<Wallet | null>;
  onClose: () => void;
}) {
  const t = copy[lang];
  const [draft, setDraft] = useState<WalletInput>(initial ?? { name: "", currency: initialCurrency, type: "cash", openingBalance: "0", isDefault: false });
  const [error, setError] = useState<unknown>(null);
  const [failure, setFailure] = useState<{ code: unknown; uncertain: boolean } | null>(null);
  const [reviewed, setReviewed] = useState<Wallet | null | undefined>(undefined);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);
  const submission = useRef(crypto.randomUUID());
  const submitting = useRef(false);
  const dialog = useModalDialog(() => { if (!submitting.current && !failure) onClose(); });

  function set<K extends keyof WalletInput>(key: K, value: WalletInput[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (reviewRequired) { setFailure({ code: "unavailable", uncertain: true }); return; }
    const result = validateWalletInput(draft);
    if ("error" in result) { setError(result.error); return; }
    submitting.current = true;
    setBusy(true);
    try {
      await onSave(result.wallet, submission.current);
      onClose();
    } catch (cause) {
      const code = failureCode(cause);
      if (["wallet-name", "wallet-name-taken", "currency", "wallet-type", "wallet-opening-balance", "wallet-default-taken"].includes(String(code))) {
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
      setReviewed(await onReview(draft.name));
      setReviewRequired(false);
    } catch (cause) {
      setReviewError(failureCode(cause));
    } finally {
      setReviewing(false);
    }
  }

  const fieldError = (...codes: string[]) => codes.includes(String(error)) && <span role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</span>;
  const title = initial ? t.walletEditDraft : t.walletAdd;
  return <><dialog {...dialog} className="expense-dialog" aria-labelledby="wallet-form-title">
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="wallet-form-title" className="text-xl font-semibold">{title}</h2>
        <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={onClose}><X size={17} aria-hidden /></Button>
      </div>
      <form noValidate className="grid gap-4" onSubmit={save}>
        <fieldset disabled={busy || reviewRequired} className="grid min-w-0 gap-4">
          <label className="grid gap-1.5 text-sm font-semibold">{t.walletName}
            <Input aria-label={t.walletName} autoFocus dir="auto" maxLength={walletNameMaxLength} value={draft.name} onChange={event => set("name", event.target.value)} aria-invalid={error === "wallet-name" || error === "wallet-name-taken"} className="font-normal" />
            {fieldError("wallet-name", "wallet-name-taken")}
          </label>
          <div className="field-grid stack-narrow">
            <div><CurrencyPills lang={lang} value={draft.currency} onChange={value => set("currency", value)} invalid={error === "currency"} />{fieldError("currency")}</div>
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
          <p className="rounded-xl bg-gold-soft p-3 text-sm text-muted-foreground">{t.walletFundingHelp}</p>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-primary" checked={draft.isDefault} onChange={event => set("isDefault", event.target.checked)} />{t.setDefaultWallet}
          </label>
          {fieldError("wallet-default-taken")}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>{t.cancel}</Button>
          <Button type="submit" className="flex-1 rounded-full" disabled={busy}>{busy ? t.saving : reviewRequired ? t.walletReview : preparing ? t.walletPrepare : t.walletSave}</Button>
        </div>
      </form>
    </div>
  </dialog>{failure && <ActionErrorDialog lang={lang} title={t.walletCreationFailed}
    description={failure.uncertain ? t.walletReviewDetail : errorMessage(failure.code, lang)} pending={reviewing}
    onDismiss={() => setFailure(null)} actions={<>
      <Button variant="outline" disabled={reviewing} onClick={() => setFailure(null)}>{t.backToDraft}</Button>
      {failure.uncertain && reviewed === undefined && <Button disabled={reviewing} onClick={() => void review()}>{reviewing ? t.loading : t.walletReview}</Button>}
    </>}>
    {reviewError != null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    {reviewed !== undefined && <div role="status" className="mt-3 grid gap-1 rounded-xl border border-border p-3 text-start text-sm">
      {reviewed ? <><p className="font-semibold"><bdi>{reviewed.name}</bdi></p><p>{t.walletTypes[reviewed.type]}</p>
        <Amount value={reviewed.balance} currency={reviewed.currency} className="money font-semibold" /></> : <p>{t.walletNotInOverview}</p>}
    </div>}
  </ActionErrorDialog>}</>;
}
