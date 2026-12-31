import type { Language } from "../../../shared/expenses.ts";
import type { ProjectedWalletBalance } from "../../../shared/wallets.ts";
import { copy } from "../../i18n/copy.ts";
import { Amount } from "../../components/Amount.tsx";
import { ActionFeedbackDialog } from "../../components/ActionFeedback.tsx";
import { Button } from "../../components/ui.tsx";

export function WalletBalanceReview({ lang, balances, busy, onConfirm, onCancel }: {
  lang: Language; balances: ProjectedWalletBalance[]; busy: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const t = copy[lang];
  return <ActionFeedbackDialog lang={lang} warning title={t.walletNegativeTitle} description={t.walletNegativeDetail}
    pending={busy} onDismiss={onCancel} actions={<>
      <Button autoFocus variant="outline" disabled={busy} onClick={onCancel}>{t.cancel}</Button>
      <Button disabled={busy} onClick={onConfirm}>{busy ? t.saving : t.walletConfirmBalance}</Button>
    </>}>
    <ul className="mt-3 grid gap-2 text-start">
      {balances.map(wallet => <li key={wallet.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-gold-soft p-3 text-sm font-semibold">
        <bdi className="[overflow-wrap:anywhere]">{wallet.name}</bdi>
        <Amount value={wallet.balance} currency={wallet.currency} className={`money whitespace-normal [overflow-wrap:anywhere] ${wallet.balance.startsWith("-") ? "text-destructive" : ""}`} />
      </li>)}
    </ul>
  </ActionFeedbackDialog>;
}
