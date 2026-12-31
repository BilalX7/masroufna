import { Archive, ArchiveRestore } from "lucide-react";
import { useRef, useState } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { Wallet, WalletArchiveInput } from "../../../shared/wallets.ts";
import { api, failureCode, invalidateWalletOverview } from "../../lib/api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button, Select } from "../../components/ui.tsx";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { WalletDeletionAction } from "./WalletDeletionAction.tsx";

type Action = "archive" | "restore";
type ReviewedOutcome = { wallet: Wallet | null; replacement?: Wallet | null; applied: boolean; canRetry: boolean };

export function WalletLifecycleActions({ lang, wallet, activeWallets, onRefresh }: {
  lang: Language; wallet: Wallet; activeWallets: Wallet[]; onRefresh: () => void;
}) {
  const t = copy[lang];
  const [action, setAction] = useState<Action | null>(null);
  const [replacementId, setReplacementId] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [reviewed, setReviewed] = useState<ReviewedOutcome | null>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const pending = useRef(false);
  const submission = useRef<{ key: string; input: WalletArchiveInput } | null>(null);
  const { showSuccess } = useActionFeedback();
  const alternatives = wallet.isDefault ? activeWallets.filter(other => other.id !== wallet.id && other.currency === wallet.currency) : [];
  const replacement = alternatives.find(other => other.id === replacementId);

  function close() {
    setAction(null);
    setFailure(null);
    setReviewed(null);
    setReviewError(null);
  }

  function begin(next: Action) {
    submission.current = null;
    setReplacementId("");
    setFailure(null);
    setReviewed(null);
    setReviewError(null);
    setAction(next);
    if (next === "restore") void apply(next);
  }

  function finish(next: Action) {
    close();
    showSuccess({ title: next === "archive" ? t.walletArchivedSuccess : t.walletRestoredSuccess,
      detail: <bdi>{wallet.name}</bdi> });
    onRefresh();
  }

  async function apply(next: Action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setReviewed(null);
    setReviewError(null);
    const reviewed = submission.current ??= { key: crypto.randomUUID(),
      input: { archived: next === "archive", revision: wallet.revision,
        ...(next === "archive" && replacement && { replacement: { id: replacement.id, revision: replacement.revision } }) } };
    try {
      await api.archiveWallet(wallet.id, reviewed.input, reviewed.key);
      finish(next);
    } catch (cause) {
      setFailure(failureCode(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function review(next: Action) {
    const previous = submission.current;
    if (!previous || pending.current) return;
    pending.current = true;
    setBusy(true);
    setReviewError(null);
    try {
      let applied = false;
      try {
        await api.reviewWalletLifecycle(previous.key);
        applied = true;
      } catch (cause) {
        if (failureCode(cause) !== "not-found") throw cause;
      }
      const overview = await api.wallets();
      const saved = [...overview.wallets, ...overview.archivedWallets ?? []].find(item => item.id === wallet.id) ?? null;
      const target = previous.input.replacement;
      const successor = target ? overview.wallets.find(item => item.id === target.id) ?? null : undefined;
      if (applied && saved?.archived === (next === "archive")) {
        invalidateWalletOverview();
        finish(next);
      } else {
        setReviewed({ wallet: saved, replacement: successor, applied,
          canRetry: !applied && saved?.revision === previous.input.revision && (!target || successor?.revision === target.revision) });
      }
    } catch (cause) {
      setReviewError(failureCode(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function refresh() {
    close();
    onRefresh();
  }

  if (wallet.hasSavingsEarmarks && action === null) return <p className="text-sm text-muted-foreground">{errorMessage("wallet-savings-earmarked", lang)}</p>;

  const cannotArchive = !wallet.archived && wallet.balance !== "0";

  return <div className="grid gap-2">
    <div className="flex flex-wrap gap-2">
      {wallet.archived ? <Button variant="outline" className="rounded-full" onClick={() => begin("restore")} disabled={busy}>
        <ArchiveRestore size={16} aria-hidden />{t.walletRestore}
      </Button> : wallet.balance === "0" && <Button variant="outline" className="rounded-full" aria-haspopup="dialog" onClick={() => begin("archive")} disabled={busy}>
        <Archive size={16} aria-hidden />{t.walletArchive}
      </Button>}
      <WalletDeletionAction wallet={wallet} lang={lang} onDeleted={onRefresh} />
    </div>
    {cannotArchive && <p className="text-sm text-muted-foreground">{errorMessage("wallet-archive-nonzero", lang)}</p>}
    {action === "archive" && failure == null && <ActionFeedbackDialog lang={lang} warning
      title={t.walletArchiveConfirm}
      description={t.walletArchiveEffect} pending={busy} onDismiss={close}
      actions={<>
        <Button variant="outline" disabled={busy} onClick={close}>{t.cancel}</Button>
        <Button onClick={() => void apply(action)} disabled={busy || (alternatives.length > 0 && !replacement)}>
          {busy ? t.saving : t.walletArchive}
        </Button>
      </>}>
      <div className="mt-3 grid gap-3 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-3 text-sm">
          <bdi className="font-semibold [overflow-wrap:anywhere]">{wallet.name}</bdi>
          <Amount value={wallet.balance} currency={wallet.currency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />
        </div>
        {alternatives.length > 0 && <label className="grid gap-1.5 text-sm font-semibold">
          {t.walletChooseReplacement}
          <Select value={replacementId} onChange={event => setReplacementId(event.target.value)} disabled={busy}>
            <option value="">{t.walletReplacementPlaceholder}</option>
            {alternatives.map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
          </Select>
        </label>}
      </div>
    </ActionFeedbackDialog>}
    {action && failure != null && <ActionFeedbackDialog lang={lang} title={reviewed?.applied ? t.walletLifecycleLatest : t.walletLifecycleFailed}
      description={reviewed?.applied ? t.walletLifecycleRecorded : reviewed ?
        reviewed.canRetry ? t.walletLifecycleUnrecorded : errorMessage("conflict", lang) : errorMessage(failure, lang)}
      resolved={reviewed?.applied} pending={busy} onDismiss={refresh} actions={<>
        <Button variant="outline" disabled={busy} onClick={refresh}>{failure === "unavailable" ? t.cancel : t.walletLifecycleRefresh}</Button>
        {failure === "unavailable" && !reviewed && <Button disabled={busy} onClick={() => void review(action)}>{t.walletLifecycleReview}</Button>}
        {reviewed?.canRetry && <Button disabled={busy} onClick={() => void apply(action)}>{t.retry}</Button>}
      </>}>
      {reviewed && <dl className="mt-3 grid gap-2 rounded-xl bg-muted p-3 text-start text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <dt>{t.walletLifecycleLatest}</dt>
          <dd>{reviewed.wallet ? reviewed.wallet.archived ? t.walletArchivedStatus : t.walletActiveStatus : t.walletMissingStatus}</dd>
        </div>
        {reviewed.wallet && <div className="flex flex-wrap justify-between gap-2">
          <dt>{t.walletBalance}</dt><dd><Amount value={reviewed.wallet.balance} currency={reviewed.wallet.currency} className="money font-semibold" /></dd>
        </div>}
        {reviewed.replacement !== undefined && <div className="flex flex-wrap justify-between gap-2">
          <dt>{t.walletChooseReplacement}</dt><dd><bdi>{reviewed.replacement?.name ?? t.none}</bdi></dd>
        </div>}
      </dl>}
      {reviewError != null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionFeedbackDialog>}
  </div>;
}
