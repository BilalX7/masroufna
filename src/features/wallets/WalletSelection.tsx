import { useEffect, useState } from "react";
import type { Currency, Language } from "../../../shared/expenses.ts";
import type { Wallet, WalletAssignment, WalletMovementContext, WalletOverview } from "../../../shared/wallets.ts";
import { walletNameKey, requiresWalletAssignment, isHistoricalWalletMovement, projectedWalletBalance } from "../../../shared/wallets.ts";
import { api, failureCode, invalidateWalletOverview } from "../../lib/api.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button, Select } from "../../components/ui.tsx";
import { WalletForm } from "./WalletForm.tsx";

type ExistingAssignment = WalletMovementContext & { signedAmount: string };

export function useWalletAssignment({ lang, currency, effectiveDate, signedAmount, current, isOwner, error, clearError, kind = "income" }: {
  lang: Language; currency: Currency; effectiveDate: string; signedAmount: string | null; current?: ExistingAssignment; isOwner: boolean; error: unknown; clearError: () => void; kind?: "income" | "expense";
}) {
  const t = copy[lang];
  const [overview, setOverview] = useState<WalletOverview | null>(null);
  const [retained, setRetained] = useState<Wallet | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<{ currency: Currency; id: string }>();
  const [creating, setCreating] = useState(false);
  const { showSuccess } = useActionFeedback();
  const currentId = current?.wallet?.id;

  function refresh() { setLoadError(null); setAttempt(previous => previous + 1); }
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const data = await api.wallets(controller.signal);
      const saved = currentId && !data.wallets.some(wallet => wallet.id === currentId) ? await api.wallet(currentId, controller.signal) : null;
      if (!controller.signal.aborted) { setOverview(data); setRetained(saved); setLoadError(null); }
    }
    void load().catch(cause => { if (!controller.signal.aborted) setLoadError(failureCode(cause)); });
    return () => controller.abort();
  }, [attempt, currentId]);

  const required = overview?.trackingActive === true && requiresWalletAssignment(current, currency, effectiveDate);
  const eligible = (overview?.wallets ?? []).filter(wallet => wallet.currency === currency && !wallet.archived);
  if (retained?.currency === currency && retained.id === currentId && !eligible.some(wallet => wallet.id === retained.id)) eligible.push(retained);
  const defaultId = eligible.find(wallet => wallet.isDefault)?.id ?? (eligible.length === 1 ? eligible[0].id : "");
  const selectedId = selection?.currency === currency ? selection.id : current?.currency === currency && currentId ? currentId : defaultId;
  const wallet = eligible.find(choice => choice.id === selectedId);
  const sameDay = wallet?.openingDate === effectiveDate;
  // A new same-day movement follows the opening count. An existing assignment retains its reviewed status.
  const included = Boolean(wallet && current?.wallet?.id === wallet.id && current.effectiveDate === effectiveDate &&
    current.currency === currency && current.wallet.includedInOpeningBalance);
  const historical = wallet && isHistoricalWalletMovement(effectiveDate, wallet.openingDate, included);
  const validationError = loadError ? "wallet-unavailable" : !overview ? "wallet-unavailable" :
    required && !wallet ? "wallet-required" : null;
  const assignment: WalletAssignment = required && wallet ? { walletId: wallet.id, ...(sameDay && { includedInOpeningBalance: included }) } : {};
  const affectedWallets = wallet && signedAmount !== null && !validationError
    ? [...(overview?.wallets ?? []), ...(retained ? [retained] : [])].filter(choice => choice.id === wallet.id || choice.id === currentId)
      .map(choice => ({ wallet: choice, balance: projectedWalletBalance(choice, current, {
        wallet: { id: wallet.id, name: wallet.name, includedInOpeningBalance: Boolean(historical) }, signedAmount,
      }) }))
    : [];

  const control = loadError ? <div className="grid gap-2 text-sm"><span role="alert">{errorMessage(loadError, lang)}</span><Button variant="outline" onClick={refresh}>{t.retry}</Button></div> :
    !overview ? <p role="status" className="text-sm text-muted-foreground">{t.loading}</p> :
    !overview.trackingActive ? error === "wallet-tracking-inactive" && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p> :
    !required ? <p className="text-sm text-muted-foreground">{kind === "expense" ? t.walletUnlinkedExpense : t.walletUnlinked}</p> :
    <div className="grid gap-2">
      <label className="grid gap-1.5 text-sm font-semibold">{t.wallet}
        <Select aria-label={t.wallet} value={wallet?.id ?? ""} aria-invalid={error === "wallet-required" || error === "wallet-unavailable"} className="expense-control font-normal"
          onChange={event => { setSelection({ currency, id: event.target.value }); clearError(); }}>
          <option value="">{t.chooseWallet}</option>
          {eligible.map(choice => <option key={choice.id} value={choice.id}>{choice.name}{choice.isDefault ? ` · ${t.defaultWallet}` : ""}</option>)}
        </Select>
      </label>
      {wallet && affectedWallets.length === 0 && <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground"><span>{t.walletBalance}</span>
        <Amount value={wallet.balance} currency={wallet.currency} className="money font-semibold" /></div>}
      {eligible.length === 0 && <div className="grid gap-2 rounded-xl bg-gold-soft p-3 text-sm">
        <p>{t.walletNoMatching}</p>
        {isOwner && <Button variant="outline" className="justify-self-start rounded-full" onClick={() => setCreating(true)}>{t.walletAdd}</Button>}
        <Button variant="ghost" className="justify-self-start rounded-full" onClick={refresh}>{t.walletReview}</Button>
      </div>}
      {historical && <p className="text-sm text-muted-foreground">{kind === "expense" ? t.walletPaymentHistoricalHelp : t.walletHistoricalHelp}</p>}
      {affectedWallets.length > 0 && <dl className="grid gap-1 rounded-xl bg-muted px-3 py-2 text-sm" aria-label={t.walletProjectedBalances}>
        {affectedWallets.map(({ wallet: affected, balance }) => <div key={affected.id} className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">
            {affectedWallets.length > 1 && <><bdi className="[overflow-wrap:anywhere]">{affected.name}</bdi> · </>}{t.walletBalanceAfterSave}
          </dt>
          <dd className={balance.startsWith("-") ? "text-destructive" : "text-primary"}>
            <Amount value={balance} currency={affected.currency} className="money font-semibold" />
          </dd>
        </div>)}
      </dl>}
      {["wallet-required", "wallet-opening-inclusion", "wallet-unavailable"].includes(String(error)) && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>}
    </div>;

  const managementDialog = creating && <WalletForm lang={lang} initialCurrency={currency} preparing={false}
    onSave={async (draft, submissionId) => {
      const saved = await api.createWallet(draft, submissionId);
      setSelection({ currency: saved.currency, id: saved.id });
      clearError();
      refresh();
      showSuccess({ title: t.walletCreated, detail: <bdi>{saved.name}</bdi> });
    }} onReview={async name => {
      const data = await api.wallets();
      setOverview(data);
      const found = data.wallets.find(choice => walletNameKey(choice.name) === walletNameKey(name));
      if (found) invalidateWalletOverview();
      return found ?? null;
    }} onClose={() => { setCreating(false); refresh(); }} />;

  return { assignment, validationError, control, managementDialog, refresh, creating, loading: !overview && loadError == null };
}
