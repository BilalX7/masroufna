import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Language } from "../shared/expenses.ts";
import type { Wallet, WalletArchiveInput } from "../shared/wallets.ts";
import { api, failureCode } from "./api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { Button, Select } from "./components/ui.tsx";
import { copy, errorMessage } from "./copy.ts";

type Action = "archive" | "restore" | "delete";

export function WalletLifecycleActions({ lang, wallet, activeWallets, onRefresh }: {
  lang: Language; wallet: Wallet; activeWallets: Wallet[]; onRefresh: () => void;
}) {
  const t = copy[lang];
  const [action, setAction] = useState<Action | null>(null);
  const [replacementId, setReplacementId] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const pending = useRef(false);
  const submission = useRef<{ key: string; input: WalletArchiveInput } | null>(null);
  const { showSuccess } = useActionFeedback();
  const alternatives = wallet.isDefault ? activeWallets.filter(other => other.id !== wallet.id && other.currency === wallet.currency) : [];
  const replacement = alternatives.find(other => other.id === replacementId);

  function close() {
    setAction(null);
    setFailure(null);
  }

  function begin(next: Action) {
    submission.current = null;
    setReplacementId("");
    setFailure(null);
    setAction(next);
    if (next === "restore") void apply(next);
  }

  async function apply(next: Action, retry = false) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    const reviewed = submission.current ??= { key: crypto.randomUUID(),
      input: { archived: next === "archive", revision: wallet.revision,
        ...(next === "archive" && replacement && { replacement: { id: replacement.id, revision: replacement.revision } }) } };
    try {
      if (retry) await api.wallets();
      if (next === "delete") await api.deleteWallet(wallet.id, reviewed.input.revision, reviewed.key);
      else await api.archiveWallet(wallet.id, reviewed.input, reviewed.key);
      close();
      showSuccess({ title: { archive: t.walletArchivedSuccess, restore: t.walletRestoredSuccess, delete: t.walletDeletedSuccess }[next],
        detail: <bdi>{wallet.name}</bdi> });
      onRefresh();
    } catch (cause) {
      setFailure(failureCode(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function refresh() {
    close();
    onRefresh();
  }

  const blockingReason = wallet.hasFinancialReferences && !wallet.archived ? "wallet-delete-referenced" :
    !wallet.archived && wallet.balance !== "0" ? "wallet-archive-nonzero" : null;

  return <div className="grid gap-2">
    <div className="flex flex-wrap gap-2">
      {wallet.archived ? <Button variant="outline" className="rounded-full" onClick={() => begin("restore")} disabled={busy}>
        <ArchiveRestore size={16} aria-hidden />{t.walletRestore}
      </Button> : wallet.balance === "0" && <Button variant="outline" className="rounded-full" aria-haspopup="dialog" onClick={() => begin("archive")} disabled={busy}>
        <Archive size={16} aria-hidden />{t.walletArchive}
      </Button>}
      {!wallet.hasFinancialReferences && <Button variant="ghost" className="rounded-full text-destructive" aria-haspopup="dialog" onClick={() => begin("delete")} disabled={busy}>
        <Trash2 size={16} aria-hidden />{t.walletDelete}
      </Button>}
    </div>
    {blockingReason && <p className="text-sm text-muted-foreground">{errorMessage(blockingReason, lang)}</p>}
    {action && failure == null && action !== "restore" && <ActionFeedbackDialog lang={lang} warning
      title={action === "archive" ? t.walletArchiveConfirm : t.walletDeleteConfirm}
      description={action === "archive" ? t.walletArchiveEffect : t.walletDeleteEffect} pending={busy} onDismiss={close}
      actions={<>
        <Button variant="outline" disabled={busy} onClick={close}>{t.cancel}</Button>
        <Button variant={action === "delete" ? "destructive" : "default"} onClick={() => void apply(action)}
          disabled={busy || (action === "archive" && alternatives.length > 0 && !replacement)}>
          {busy ? t.saving : action === "archive" ? t.walletArchive : t.walletDelete}
        </Button>
      </>}>
      <div className="mt-3 grid gap-3 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-3 text-sm">
          <bdi className="font-semibold [overflow-wrap:anywhere]">{wallet.name}</bdi>
          <Amount value={wallet.balance} currency={wallet.currency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />
        </div>
        {action === "archive" && alternatives.length > 0 && <label className="grid gap-1.5 text-sm font-semibold">
          {t.walletChooseReplacement}
          <Select value={replacementId} onChange={event => setReplacementId(event.target.value)} disabled={busy}>
            <option value="">{t.walletReplacementPlaceholder}</option>
            {alternatives.map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
          </Select>
        </label>}
      </div>
    </ActionFeedbackDialog>}
    {action && failure != null && <ActionFeedbackDialog lang={lang} title={t.walletLifecycleFailed}
      description={errorMessage(failure, lang)} pending={busy} onDismiss={refresh} actions={<>
        <Button variant="outline" disabled={busy} onClick={refresh}>{failure === "unavailable" ? t.cancel : t.walletLifecycleRefresh}</Button>
        {failure === "unavailable" && <Button disabled={busy} onClick={() => void apply(action, true)}>{busy ? t.saving : t.walletLifecycleRetry}</Button>}
      </>} />}
  </div>;
}
