import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Language } from "../../../shared/expenses.ts";
import { transactionKinds } from "../../../shared/transactions.ts";
import type { Wallet, WalletDeletionPreview, WalletDeletionResult } from "../../../shared/wallets.ts";
import { api, failureCode, invalidateWalletOverview } from "../../lib/api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage, numberText } from "../../i18n/copy.ts";

export function WalletDeletionAction({ wallet, lang, onDeleted }: {
  wallet: Pick<Wallet, "id" | "name">; lang: Language; onDeleted: () => void;
}) {
  const t = copy[lang];
  const { showSuccess } = useActionFeedback();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<WalletDeletionPreview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const pending = useRef(false);
  const key = useRef("");
  // Keep the submission identity until its outcome has been checked, even if the dialog was dismissed.
  const uncertain = useRef(false);

  function saved(outcome: WalletDeletionResult) {
    uncertain.current = false;
    setOpen(false);
    showSuccess({ title: t.walletDeletedSuccess, detail: <>
      <bdi>{wallet.name}</bdi>
      {!!outcome.restoredWallets?.length && <> · {t.walletRestored} <bdi>{outcome.restoredWallets.join(" · ")}</bdi></>}
    </> });
    onDeleted();
  }

  async function review() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      if (uncertain.current) {
        try {
          const outcome = await api.reviewWalletLifecycle(key.current);
          invalidateWalletOverview();
          saved(outcome);
          return;
        } catch (failure) {
          if (failureCode(failure) !== "not-found") throw failure;
        }
      }
      setPreview(await api.walletDeletionPreview(wallet.id));
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function begin() {
    if (!uncertain.current) key.current = crypto.randomUUID();
    setOpen(true);
    void review();
  }

  async function remove() {
    if (!preview || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      saved(await api.deleteWallet(wallet.id, preview, key.current));
    } catch (failure) {
      const code = failureCode(failure);
      uncertain.current = uncertain.current || code === "unavailable";
      setError(code);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const affectedTypes = transactionKinds.filter(kind => (preview?.counts[kind] ?? 0) > 0);
  const listing = preview && affectedTypes.length > 0;
  return <>
    <Button variant="ghost" className="rounded-full text-destructive" aria-haspopup="dialog" onClick={begin} disabled={busy}>
      <Trash2 size={16} aria-hidden />{t.walletDelete}
    </Button>
    {open && <ActionFeedbackDialog lang={lang} warning={error == null} pending={busy} onDismiss={() => setOpen(false)}
      title={error != null ? t.walletLifecycleFailed : listing ? t.walletDeleteMovementsConfirm : t.walletDeleteConfirm}
      description={error != null ? errorMessage(error, lang) : !preview ? t.loading : listing ? t.walletDeleteMovementsEffect : t.walletDeleteEffect}
      actions={<>
        <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>{t.cancel}</Button>
        {error != null ? <Button disabled={busy} onClick={() => void review()}>{t.walletDeleteReview}</Button> :
          <Button variant="destructive" disabled={busy || !preview} onClick={() => void remove()}>
            {busy && preview ? t.saving : listing ? t.walletDeleteWithMovements : t.walletDelete}
          </Button>}
      </>}>
      {preview && error == null && <div className="mt-3 grid gap-3 text-start text-sm">
        <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-muted p-3">
          <bdi className="font-semibold [overflow-wrap:anywhere]">{preview.wallet.name}</bdi>
          <Amount value={preview.wallet.balance} currency={preview.wallet.currency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />
        </div>
        {listing && <dl className="grid gap-1">{affectedTypes.map(kind =>
          <div key={kind} className="flex flex-wrap justify-between gap-2"><dt>{t[kind]}</dt>
            <dd><bdi dir="ltr" className="money font-semibold">{numberText(String(preview.counts[kind]))}</bdi></dd></div>)}</dl>}
        <p className="text-muted-foreground">{t.walletDeleteRetainsCorrections}</p>
        {!!preview.balances.length && <section className="grid gap-2 rounded-xl bg-muted p-3">
          <h3 className="font-semibold">{t.walletDeleteProjectedBalances}</h3>
          <ul className="grid gap-1">{preview.balances.map(balance =>
            <li key={balance.id} className="flex flex-wrap justify-between gap-2">
              <bdi className="[overflow-wrap:anywhere]">{balance.name}</bdi>
              <Amount value={balance.balance} currency={balance.currency} className={`money font-semibold ${balance.balance.startsWith("-") ? "text-destructive" : ""}`} />
            </li>)}</ul>
          {preview.requiresNegativeConfirmation && <p className="font-semibold text-destructive">{t.walletDeleteNegative}</p>}
        </section>}
      </div>}
    </ActionFeedbackDialog>}
  </>;
}
