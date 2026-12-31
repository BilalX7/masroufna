import { useEffect, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { Transfer, TransferDetails, TransferValues, WalletMovementKind } from "../../../shared/transfers.ts";
import { api, failureCode } from "../../lib/api.ts";
import { copy, errorMessage, parentName } from "../../i18n/copy.ts";
import { Amount, EffectiveExchangeRate } from "../../components/Amount.tsx";
import { Button } from "../../components/ui.tsx";
import { HistoryPanel } from "../transactions/CorrectionHistory.tsx";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";
import { HistoryDate } from "../transactions/HistoryLedger.tsx";
import { TransferForm } from "./TransferForm.tsx";

export function DeleteTransferAction({ entry, lang, iconOnly, onDeleted, onRefresh }: {
  entry: Transfer; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const exchange = Boolean(entry.exchange);
  const kind = exchange ? "exchange" : "transfer";
  return <DeleteRecordAction lang={lang} iconOnly={iconOnly}
    labels={exchange ? { action: t.deleteExchange, title: t.deleteExchangeConfirm, effect: t.deleteExchangeEffect,
      conflict: t.deleteExchangeConflict, notFound: t.exchangeNotFound, refresh: t.refreshExchange } :
      { action: t.deleteTransfer, title: t.deleteTransferConfirm, effect: t.deleteTransferEffect,
        conflict: t.deleteTransferConflict, notFound: t.transferNotFound, refresh: t.refreshTransfer }}
    summary={<><div><p className="font-semibold"><bdi>{entry.from.name}</bdi> <span aria-hidden className="inline-block rtl:rotate-180">→</span> <bdi>{entry.to.name}</bdi></p>
      <HistoryDate value={entry.effectiveDate} lang={lang} /></div>
      <div className="grid gap-1"><Amount value={entry.originalAmount} currency={entry.currency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />
        {entry.exchange && <Amount value={entry.exchange.receivedAmount} currency={entry.exchange.receivedCurrency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />}
      </div></>}
    note={entry.note} onConfirm={balances => api.deleteTransfer(entry.id, entry.revision, balances, kind)}
    feedback={{ successTitle: exchange ? t.exchangeDeleted : t.transferDeleted, reviewKey: entry.revision, lookup: async () => (await api.transfer(entry.id, undefined, kind)).revision }}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}

function transferFields(entry: TransferValues, lang: Language) {
  const t = copy[lang];
  return [
    { label: t.transferFrom, value: <bdi>{entry.from.name}</bdi> },
    { label: t.transferTo, value: <bdi>{entry.to.name}</bdi> },
    { label: entry.exchange ? t.exchangeSent : t.transferAmount, value: <Amount value={entry.originalAmount} currency={entry.currency} className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" /> },
    ...(entry.exchange ? [
      { label: t.exchangeReceived, value: <Amount value={entry.exchange.receivedAmount} currency={entry.exchange.receivedCurrency} className="money font-semibold" /> },
      { label: t.effectiveExchangeRate, value: <EffectiveExchangeRate value={entry.exchange.effectiveRate} /> },
    ] : []),
    { label: entry.exchange ? t.exchangeDate : t.transferDate, value: <HistoryDate value={entry.effectiveDate} lang={lang} /> },
    { label: t.note, value: <span dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.note ?? t.none}</span> },
  ];
}

export function TransferScreen({ id, lang, kind, canManage, editing, onBack, onEdit, onCloseEdit, onSaved, onDeleted }: {
  id: string; lang: Language; kind: WalletMovementKind; canManage: boolean; editing: boolean; onBack: () => void; onEdit: () => void;
  onCloseEdit: () => void; onSaved: (entry: Transfer) => void; onDeleted: () => void;
}) {
  const t = copy[lang];
  const exchange = kind === "exchange";
  const [entry, setEntry] = useState<TransferDetails | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api.transfer(id, controller.signal, kind).then(result => {
      if (!controller.signal.aborted) { setEntry(result); setError(null); }
    }, cause => { if (!controller.signal.aborted) setError(failureCode(cause)); });
    return () => controller.abort();
  }, [id, attempt, kind]);

  function refresh() {
    setEntry(null);
    setError(null);
    setAttempt(previous => previous + 1);
  }

  return <section className="mx-auto grid max-w-3xl gap-4" aria-labelledby="transfer-title">
    <Button variant="ghost" className="justify-self-start" onClick={onBack}><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}</Button>
    <div className="page-card grid gap-4 p-5 sm:p-6">
      <h1 id="transfer-title" className="text-2xl font-bold">{exchange ? t.exchangeDetails : t.transferDetails}</h1>
      {error != null ? <div className="grid gap-2"><p role="alert">{error === "not-found" ? (exchange ? t.exchangeNotFound : t.transferNotFound) : errorMessage(error, lang)}</p>
        {error !== "not-found" && <Button variant="outline" className="justify-self-start" onClick={refresh}>{t.retry}</Button>}</div> :
        !entry ? <p role="status">{t.loading}</p> : <>
        <div className="grid gap-2 rounded-xl bg-sage-soft p-4 sm:grid-cols-2">
          {[{ wallet: entry.from, signed: `-${entry.originalAmount}`, currency: entry.currency, label: t.transferFrom },
            { wallet: entry.to, signed: entry.exchange?.receivedAmount ?? entry.originalAmount, currency: entry.exchange?.receivedCurrency ?? entry.currency, label: t.transferTo }]
            .map(({ wallet, signed, label, currency }) =>
            <div key={wallet.id} className="grid min-w-0 gap-1">
              <span className="text-xs text-muted-foreground">{label}</span>
              <bdi className="font-semibold [overflow-wrap:anywhere]">{wallet.name}</bdi>
              <Amount value={signed} currency={currency} signDisplay="always" className="money text-lg font-bold whitespace-normal [overflow-wrap:anywhere]" />
            </div>)}
        </div>
        <dl className="grid divide-y divide-border text-sm">
          {[...transferFields(entry, lang).slice(entry.exchange ? 4 : 3), { label: t.recorder, value: parentName(entry.recorder, lang) }].map(({ label, value }) =>
            <div key={label} className="flex flex-wrap justify-between gap-2 py-2"><dt>{label}</dt><dd className="min-w-0">{value}</dd></div>)}
        </dl>
        <p className="text-sm text-muted-foreground">{t.transferFeeHelp}</p>
        <HistoryPanel lang={lang} entries={entry.corrections.map(({ previous, ...correction }) => ({ ...correction, values: transferFields(previous, lang) }))} />
        {canManage && <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onEdit}><Pencil size={16} aria-hidden />{exchange ? t.editExchange : t.editTransfer}</Button>
          <DeleteTransferAction entry={entry} lang={lang} onDeleted={onDeleted} onRefresh={refresh} />
        </div>}
        {editing && canManage && <TransferForm entry={entry} lang={lang} kind={kind} onClose={() => { refresh(); onCloseEdit(); }} onSaved={onSaved} />}
      </>}
    </div>
  </section>;
}
