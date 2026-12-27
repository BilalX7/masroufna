import { useEffect, useState } from "react";
import { ChevronRight, Wallet } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import type { WalletOverview } from "../shared/wallets.ts";
import { api, failureCode, walletCreationCompleted } from "./api.ts";
import { copy, errorMessage } from "./copy.ts";
import { Amount, ExchangeRate } from "./components/Amount.tsx";
import { Button } from "./components/ui.tsx";

type WalletLoad =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "loaded"; overview: WalletOverview };

const amountClass = "money whitespace-normal text-xl font-bold [overflow-wrap:anywhere]";

export function HomeWalletBalances({ lang, isOwner, onOpenWallets }: {
  lang: Language; isOwner: boolean; onOpenWallets: () => void;
}) {
  const t = copy[lang];
  const [result, setResult] = useState<WalletLoad>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.wallets(controller.signal).then(
      overview => { if (!controller.signal.aborted) setResult({ status: "loaded", overview }); },
      failure => { if (!controller.signal.aborted) setResult({ status: "error", error: failureCode(failure) }); },
    );
    // A transaction form can create a Wallet while Home is still mounted beneath it.
    function refreshAfterCreation() {
      controller.abort();
      setResult({ status: "loading" });
      setAttempt(previous => previous + 1);
    }
    window.addEventListener(walletCreationCompleted, refreshAfterCreation);
    return () => {
      controller.abort();
      window.removeEventListener(walletCreationCompleted, refreshAfterCreation);
    };
  }, [attempt]);

  const overview = result.status === "loaded" ? result.overview : null;
  return <section className="page-card grid min-w-0 gap-4 p-5 sm:p-6" aria-labelledby="current-wallet-balances">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="current-wallet-balances" className="flex min-w-0 items-center gap-3 text-lg font-semibold">
        <span className="history-empty-icon grid size-10 shrink-0 place-items-center rounded-xl"><Wallet size={20} strokeWidth={1.8} aria-hidden /></span>
        {t.currentWalletBalances}
      </h2>
      {overview && (overview.trackingActive || isOwner) && <Button variant="outline" className="rounded-full" onClick={onOpenWallets}>
        {overview.trackingActive ? t.viewWallets : t.setUpWallets}
        <ChevronRight size={17} className="rtl:rotate-180" aria-hidden />
      </Button>}
    </div>
    {result.status === "loading" && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
    {result.status === "error" && <div className="grid gap-3">
      <p role="alert" className="text-sm text-destructive">{errorMessage(result.error, lang)}</p>
      <Button variant="outline" className="justify-self-start rounded-full" onClick={() => {
        setResult({ status: "loading" });
        setAttempt(previous => previous + 1);
      }}>{t.retry}</Button>
    </div>}
    {overview && (overview.trackingActive ? <dl className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="col-span-2 grid min-w-0 content-start gap-1.5 rounded-xl bg-primary-soft p-3 sm:col-span-1 sm:p-4">
        <dt className="text-sm font-medium">{t.estimatedWalletValue}</dt>
        <dd className="min-w-0"><Amount value={overview.estimatedValue} currency="USD" minimumFractionDigits={2} signDisplay="exceptZero"
          className={`${amountClass} ${overview.estimatedValue.startsWith("-") ? "text-destructive" : "text-primary"}`} /></dd>
        <dd className="w-fit max-w-full rounded-full bg-gold-soft px-2.5 py-1 text-xs font-semibold text-foreground [overflow-wrap:anywhere]"
          dir="ltr" aria-label={t.workspaceExchangeRate}><ExchangeRate value={overview.rate} /> LBP / USD</dd>
      </div>
      {(["USD", "LBP"] as const).map(currency => {
        const amount = overview.originalTotals[currency];
        return <div key={currency} className="grid min-w-0 content-start gap-1.5 rounded-xl bg-muted p-3 sm:p-4">
          <dt className="text-sm font-medium text-muted-foreground">{currency === "USD" ? t.totalUSD : t.totalLBP}</dt>
          <dd className="min-w-0"><Amount value={amount} currency={currency} minimumFractionDigits={currency === "USD" ? 2 : 0}
            className={`${amountClass} ${amount.startsWith("-") ? "text-destructive" : ""}`} /></dd>
        </div>;
      })}
    </dl> : <p className="text-sm text-muted-foreground">{isOwner ? t.walletSetupHelp : t.walletInactive}</p>)}
  </section>;
}
