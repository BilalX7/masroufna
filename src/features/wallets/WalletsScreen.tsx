import { ArrowLeftRight, Banknote, Landmark, Scale, Smartphone, Wallet as WalletIcon, Plus, Pencil, X, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Language } from "../../../shared/expenses.ts";
import { validateWalletInput, walletNameKey, walletTotals, type Wallet, type WalletInput, type WalletEditInput, type WalletOverview } from "../../../shared/wallets.ts";
import { api, ApiError, failureCode } from "../../lib/api.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { Amount, ExchangeRate } from "../../components/Amount.tsx";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Button } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { HistoryDate, HistoryResults, HistoryRows } from "../transactions/HistoryLedger.tsx";
import { WalletForm } from "./WalletForm.tsx";
import { HistoryPanel } from "../transactions/CorrectionHistory.tsx";
import { TransferForm } from "../wallet-movements/TransferForm.tsx";
import type { Transfer, WalletMovementKind } from "../../../shared/transfers.ts";
import type { TransactionKind } from "../../../shared/transactions.ts";
import type { Adjustment } from "../../../shared/adjustments.ts";
import { AdjustmentForm } from "../wallet-movements/AdjustmentForm.tsx";
import { WalletLifecycleActions } from "./WalletLifecycleActions.tsx";
import { WalletDeletionAction } from "./WalletDeletionAction.tsx";
import { TransactionRowActions } from "../transactions/TransactionRowActions.tsx";
import { useTransactionHistory } from "../transactions/useTransactionHistory.ts";

const icons = { cash: Banknote, bank: Landmark, electronic: Smartphone, other: WalletIcon };

function WalletTotals({ lang, rate, originalTotals, estimatedValue, preparing }: {
  lang: Language; rate: string; originalTotals: WalletOverview["originalTotals"]; estimatedValue: string; preparing: boolean;
}) {
  const t = copy[lang];
  return <section className="grid gap-3" aria-label={preparing ? t.openingTotals : t.walletBalance}>
    {preparing && <h2 className="font-semibold">{t.openingTotals}</h2>}
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="history-card month-spending-hero grid gap-2 p-5">
        <h2 className="text-sm font-medium">{t.estimatedWalletValue}</h2>
        <Amount value={estimatedValue} currency="USD" minimumFractionDigits={2} className="money whitespace-normal font-bold text-2xl [overflow-wrap:anywhere]" />
        <span className="w-fit rounded-full bg-gold-soft px-3 py-1 text-xs text-foreground" dir="ltr"><ExchangeRate value={rate} /> LBP / USD</span>
      </div>
      {(["USD", "LBP"] as const).map(currency => <div key={currency} className="history-card grid content-center gap-2 p-5">
        <h2 className="text-sm text-muted-foreground">{currency === "USD" ? t.totalUSD : t.totalLBP}</h2>
        <Amount value={originalTotals[currency]} currency={currency} minimumFractionDigits={currency === "USD" ? 2 : 0} className="money text-xl font-bold whitespace-normal [overflow-wrap:anywhere]" />
      </div>)}
    </div>
  </section>;
}

function WalletDetails({ id, lang, canManage, isOwner, visible, version, onClose, onOpen, onEdit, onChanged }: {
  id: string; lang: Language; canManage: boolean; isOwner: boolean; visible: boolean; version: number; onClose: () => void; onChanged: () => void;
  onOpen: (type: TransactionKind, id: string) => void; onEdit: (type: TransactionKind, id: string) => void;
}) {
  const t = copy[lang];
  const dialog = useModalDialog(onClose, visible);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const history = useTransactionHistory(version, id);
  const archivedWallets = new Set(history.options.wallets?.filter(item => item.archived).map(item => item.id));
  useEffect(() => {
    const controller = new AbortController();
    api.wallet(id, controller.signal, "opening").then(next => {
      if (!controller.signal.aborted) { setWallet(next); setError(null); }
    }, cause => { if (!controller.signal.aborted) setError(failureCode(cause)); });
    return () => controller.abort();
  }, [id, attempt, version]);
  function refresh() {
    setError(null);
    setAttempt(previous => previous + 1);
  }
  return <dialog {...dialog} className="expense-dialog" aria-labelledby="wallet-details-title">
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="wallet-details-title" className="text-xl font-semibold">{t.walletDetails}</h2>
        <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} onClick={onClose}><X size={18} aria-hidden /></Button>
      </div>
      {error != null ? <div className="grid gap-3"><p role="alert">{errorMessage(error, lang)}</p><Button variant="outline" onClick={refresh}>{t.retry}</Button></div> :
        !wallet ? <p role="status">{t.loading}</p> : <>
      <div className="money-entry grid gap-2">
        <h3 dir="auto" className="text-lg font-semibold [overflow-wrap:anywhere]">{wallet.name}</h3>
        <span className="text-sm text-muted-foreground">{t.walletTypes[wallet.type]}</span>
        <span className="text-sm">{t.walletBalance}</span>
        <Amount value={wallet.balance} currency={wallet.currency} className={`money text-2xl font-bold whitespace-normal [overflow-wrap:anywhere] ${wallet.balance.startsWith("-") ? "text-destructive" : ""}`} />
        {wallet.balance.startsWith("-") && <p className="text-sm text-destructive">{t.walletNegative}</p>}
        {wallet.isDefault && <span className="w-fit rounded-full bg-sage-soft px-3 py-1 text-sm font-semibold text-primary">{t.defaultWallet}</span>}
        {wallet.archived && <span className="w-fit rounded-full bg-muted px-3 py-1 text-sm font-semibold">{t.walletArchivedStatus}</span>}
      </div>
      <dl className="grid divide-y divide-border">
        <div className="flex flex-wrap justify-between gap-2 py-3"><dt>{t.openingBalance}</dt><dd><Amount value={wallet.openingBalance} currency={wallet.currency} className="money font-semibold" /></dd></div>
        <div className="flex flex-wrap justify-between gap-2 py-3"><dt>{t.openingDate}</dt><dd className="font-semibold"><HistoryDate value={wallet.openingDate} lang={lang} /></dd></div>
      </dl>
      {isOwner && <div className="justify-self-start">
        {wallet.hasSavingsEarmarks ? <p className="text-sm text-muted-foreground">{errorMessage("wallet-savings-earmarked", lang)}</p> :
          <WalletDeletionAction wallet={wallet} lang={lang} onDeleted={() => { onClose(); onChanged(); }} />}
      </div>}
      {!!wallet.openingBalanceCorrections?.length && <HistoryPanel lang={lang} title={t.walletOpeningCorrections}
        entries={wallet.openingBalanceCorrections.map(({ previousBalance, previousCurrency, balance, currency, reason, ...entry }) => ({
          ...entry,
          values: [{ label: t.openingBalance, value: <span className="inline-flex flex-wrap items-center justify-end gap-2">
            <Amount value={previousBalance} currency={previousCurrency} className="money" />
            <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
            <Amount value={balance} currency={currency} className="money font-semibold" />
          </span> }],
          ...(reason && { note: reason }),
        }))} />}
      <section className="grid gap-2" aria-labelledby="wallet-history-title">
        <h3 id="wallet-history-title" className="font-semibold">{t.walletHistory}</h3>
        <HistoryResults history={history} lang={lang} type="all" walletHistory renderRows={rows =>
          <HistoryRows rows={rows} lang={lang} type="all" wallet={wallet} archivedWallets={archivedWallets} onOpen={row => onOpen(row.type, row.source.id)}
            renderActions={canManage ? row =>
              <TransactionRowActions record={row} lang={lang} onEdit={() => onEdit(row.type, row.source.id)} onChanged={onChanged} /> : undefined} />}
        />
      </section>
      </>}
    </div>
  </dialog>;
}

function loadPrepared(scope: string): WalletInput[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(scope) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored.flatMap(value => {
      const validated = validateWalletInput(value);
      return "wallet" in validated ? [validated.wallet] : [];
    });
  } catch { return []; }
}

export function WalletsScreen({ lang, isOwner, canManage, scope, visible, version, details, onDetails, onChanged, onOpen, onEdit,
  onSavedTransfer, onSavedAdjustment }: {
  lang: Language; isOwner: boolean; canManage: boolean; scope: string; visible: boolean; version: number; details: string | null; onDetails: (id: string | null) => void;
  onChanged: () => void;
  onOpen: (type: TransactionKind, id: string) => void; onEdit: (type: TransactionKind, id: string) => void;
  onSavedTransfer: (entry: Transfer) => void; onSavedAdjustment: (entry: Adjustment) => void;
}) {
  const t = copy[lang];
  const storageKey = `masroufna-wallet-setup:${scope}`;
  const [data, setData] = useState<WalletOverview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [prepared, setPrepared] = useState(() => loadPrepared(storageKey));
  const [form, setForm] = useState<{ index?: number; wallet?: Wallet } | null>(null);
  const [movementKind, setMovementKind] = useState<WalletMovementKind | null>(null);
  const [reconciling, setReconciling] = useState<Wallet | null>(null);
  const [confirmActivation, setConfirmActivation] = useState(false);
  const [activationError, setActivationError] = useState<unknown>(null);
  const [activating, setActivating] = useState(false);
  const activationSubmission = useRef<{ draft: string; id: string } | null>(null);
  const activationPending = useRef(false);
  const { showSuccess } = useActionFeedback();
  const active = data?.trackingActive === true;

  useEffect(() => {
    const controller = new AbortController();
    api.wallets(controller.signal).then(next => {
      if (!controller.signal.aborted) { setData(next); setError(null); }
    }, cause => { if (!controller.signal.aborted) setError(failureCode(cause)); });
    return () => controller.abort();
  }, [attempt, version]);

  function storeDraft(next: WalletInput[]) {
    setPrepared(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep the current setup in memory if storage is unavailable. */ }
  }

  async function activate() {
    if (activationPending.current || !prepared.length) return;
    activationPending.current = true;
    setActivating(true);
    setActivationError(null);
    const draft = JSON.stringify(prepared);
    if (activationSubmission.current?.draft !== draft) activationSubmission.current = { draft, id: crypto.randomUUID() };
    try {
      const next = await api.activateWallets(prepared, activationSubmission.current.id);
      setData(next);
      storeDraft([]);
      setConfirmActivation(false);
      showSuccess({ title: t.walletActivated, detail: t.wallets });
    } catch (failure) {
      setActivationError(failureCode(failure));
      try {
        const next = await api.wallets();
        setData(next);
      } catch { /* Keep the draft and submission key for a reviewed retry. */ }
    } finally { activationPending.current = false; setActivating(false); }
  }

  async function save(input: WalletInput, submissionId: string, edit?: Omit<WalletEditInput, keyof WalletInput>) {
    if (active) {
      const saved = form?.wallet && edit
        ? await api.editWallet(form.wallet.id, { ...input, ...edit }, submissionId)
        : await api.createWallet(input, submissionId);
      try {
        setData(await api.wallets());
      } catch {
        setData(null);
        setAttempt(previous => previous + 1);
      }
      showSuccess({ title: edit ? t.walletUpdated : t.walletCreated, detail: <bdi>{saved.name}</bdi> });
    } else {
      const index = form?.index;
      const others = prepared.filter((_, i) => i !== index);
      if (others.some(wallet => walletNameKey(wallet.name) === walletNameKey(input.name))) throw new ApiError("wallet-name-taken");
      if (input.isDefault && others.some(wallet => wallet.currency === input.currency && wallet.isDefault)) throw new ApiError("wallet-default-taken");
      storeDraft(index === undefined ? [...prepared, input] : prepared.map((wallet, i) => i === index ? input : wallet));
      showSuccess({ title: t.walletPrepared, detail: <bdi>{input.name}</bdi> });
    }
  }

  async function review(name: string) {
    const next = await api.wallets();
    setData(next);
    return next.wallets.find(wallet => form?.wallet ? wallet.id === form.wallet.id : walletNameKey(wallet.name) === walletNameKey(name)) ?? null;
  }

  function refreshWallets() {
    setAttempt(previous => previous + 1);
    onChanged();
  }

  function walletCard(wallet: Wallet) {
    return card(wallet, wallet.balance, <>
      <dl className="grid gap-1 text-sm text-muted-foreground">
        <div className="flex flex-wrap justify-between gap-2"><dt>{t.openingDate}</dt><dd><HistoryDate value={wallet.openingDate} lang={lang} /></dd></div>
        <div className="flex flex-wrap justify-between gap-2"><dt>{t.openingBalance}</dt><dd><Amount value={wallet.openingBalance} currency={wallet.currency} className="money" /></dd></div>
      </dl>
      <Button variant="outline" className="rounded-full justify-between" onClick={() => onDetails(wallet.id)}>{t.walletDetails}<ChevronRight size={17} className="rtl:rotate-180" aria-hidden /></Button>
      {!wallet.archived && <div className="flex flex-wrap gap-2">
        {canManage && <Button variant="outline" className="rounded-full" aria-haspopup="dialog" onClick={() => setReconciling(wallet)}>
          <Scale size={16} aria-hidden />{t.reconcileWallet}
        </Button>}
        {isOwner && <Button variant="ghost" className="rounded-full" onClick={() => setForm({ wallet })}>
          <Pencil size={16} aria-hidden />{t.walletEdit}
        </Button>}
      </div>}
      {isOwner && data && <WalletLifecycleActions lang={lang} wallet={wallet} activeWallets={data.wallets} onRefresh={refreshWallets} />}
    </>, wallet.id);
  }

  function card(wallet: WalletInput, balance: string, actions: React.ReactNode, key: string) {
    const Icon = icons[wallet.type];
    return <article key={key} className="history-card grid gap-3 p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="history-empty-icon grid size-11 shrink-0 place-items-center rounded-2xl"><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 dir="auto" className="font-semibold [overflow-wrap:anywhere]">{wallet.name}</h3>
          <p className="text-sm text-muted-foreground">{t.walletTypes[wallet.type]}</p>
        </div>
        {wallet.isDefault && <span className="rounded-full bg-sage-soft px-2 py-1 text-xs font-medium text-primary">{t.defaultWallet}</span>}
      </div>
      <div className="grid gap-1">
        <span className="text-sm text-muted-foreground">{active ? t.walletBalance : t.openingBalance}</span>
        <Amount value={balance} currency={wallet.currency} className={`money text-2xl font-semibold whitespace-normal [overflow-wrap:anywhere] ${balance.startsWith("-") ? "text-destructive" : ""}`} />
        {balance.startsWith("-") && <p className="text-sm text-destructive">{t.walletNegative}</p>}
      </div>
      {actions}
    </article>;
  }

  return <section className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold sm:text-4xl">{t.wallets}</h1>
      <div className="flex flex-wrap gap-2">
        {active && canManage && <Button variant="outline" className="rounded-full" aria-haspopup="dialog" onClick={() => setMovementKind("transfer")}>
          <ArrowLeftRight size={18} aria-hidden />{t.addTransfer}
        </Button>}
        {active && canManage && <Button variant="outline" className="rounded-full" aria-haspopup="dialog" onClick={() => setMovementKind("exchange")}>
          <ArrowLeftRight size={18} aria-hidden />{t.addExchange}
        </Button>}
        {data && isOwner && <Button className="rounded-full" onClick={() => setForm({})}><Plus size={18} aria-hidden />{t.walletAdd}</Button>}
      </div>
    </div>
    {error != null && <div className="page-card grid gap-3 p-5"><p role="alert">{errorMessage(error, lang)}</p><Button variant="outline" className="justify-self-start rounded-full" onClick={() => { setError(null); setAttempt(previous => previous + 1); }}>{t.retry}</Button></div>}
    {!data && error == null && <p role="status">{t.loading}</p>}
    {data && (active ? <>
      <WalletTotals lang={lang} rate={data.rate} originalTotals={data.originalTotals} estimatedValue={data.estimatedValue} preparing={false} />
      {data.wallets.length === 0 ? <p className="history-card p-8 text-center text-muted-foreground">{t.walletEmpty}</p> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.wallets.map(walletCard)}</div>}
      {!!data.archivedWallets?.length && <section className="grid gap-3" aria-labelledby="archived-wallets">
        <h2 id="archived-wallets" className="text-lg font-semibold">{t.walletArchivedSection}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.archivedWallets.map(walletCard)}</div>
      </section>}
    </> : isOwner ? <>
      <div className="history-card grid gap-2 p-5">
        <h2 className="text-lg font-semibold">{t.walletSetup}</h2>
        <p className="text-sm text-muted-foreground">{t.walletSetupHelp}</p>
        <p className="text-sm text-muted-foreground">{t.walletActivationPending}</p>
      </div>
      <WalletTotals lang={lang} rate={data.rate} {...walletTotals(prepared.map(wallet => ({ currency: wallet.currency, balance: wallet.openingBalance })), data.rate)} preparing />
      {prepared.length > 0 && <Button className="rounded-full justify-self-start" onClick={() => { setActivationError(null); setConfirmActivation(true); }}>{t.walletActivate}</Button>}
      {prepared.length === 0 ? <p className="history-card p-8 text-center text-muted-foreground">{t.walletSetupEmpty}</p> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{prepared.map((wallet, index) => card(wallet, wallet.openingBalance,
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setForm({ index })}><Pencil size={16} aria-hidden />{t.walletEditDraft}</Button>
            <Button variant="ghost" className="rounded-full text-destructive" onClick={() => storeDraft(prepared.filter((_, i) => i !== index))}>{t.walletRemoveDraft}</Button>
          </div>, walletNameKey(wallet.name)))}</div>}
    </> : <div className="history-card grid justify-items-center gap-3 p-8 text-center">
      <span className="history-empty-icon grid size-14 place-items-center rounded-2xl"><WalletIcon size={24} aria-hidden /></span>
      <p>{t.walletInactive}</p>
    </div>)}
    {form && isOwner && data && <WalletForm lang={lang} editing={form.wallet} initial={form.index === undefined ? undefined : prepared[form.index]} preparing={!active} onSave={save} onReview={review} onClose={() => setForm(null)} />}
    {details && <WalletDetails key={details} id={details} lang={lang} canManage={canManage} isOwner={isOwner} visible={visible} version={version}
      onClose={() => onDetails(null)} onOpen={onOpen} onEdit={onEdit} onChanged={onChanged} />}
    {reconciling && canManage && <AdjustmentForm lang={lang} source={{ wallet: reconciling }}
      onClose={() => { setReconciling(null); setAttempt(previous => previous + 1); }}
      onSaved={entry => { setReconciling(null); onSavedAdjustment(entry); }} />}
    {movementKind && canManage && <TransferForm lang={lang} kind={movementKind}
      onClose={() => { setMovementKind(null); setAttempt(previous => previous + 1); }}
      onSaved={entry => { setMovementKind(null); onSavedTransfer(entry); }} />}
    {confirmActivation && <ActionFeedbackDialog lang={lang} warning={activationError == null}
      title={activationError == null ? t.walletActivate : t.walletActivationFailed}
      description={active ? t.walletActivationChanged : activationError == null ? t.walletActivateConfirm : errorMessage(activationError, lang)} pending={activating}
      onDismiss={() => setConfirmActivation(false)} actions={<><Button variant="outline" disabled={activating} onClick={() => setConfirmActivation(false)}>{t.cancel}</Button>
        {!active && <Button disabled={activating} onClick={() => void activate()}>{activating ? t.saving : activationError == null ? t.walletActivate : t.retry}</Button>}</>} />}
  </section>;
}
