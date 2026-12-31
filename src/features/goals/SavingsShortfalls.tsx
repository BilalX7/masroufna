import { useId } from "react";
import { TriangleAlert } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { SavingsShortfall } from "../../../shared/savings-goals.ts";
import { copy } from "../../i18n/copy.ts";
import { Amount } from "../../components/Amount.tsx";

export function SavingsShortfalls({ shortfalls, lang }: { shortfalls?: SavingsShortfall[]; lang: Language }) {
  const title = useId();
  if (!shortfalls?.length) return null;
  return <section className="grid gap-2 rounded-xl bg-coral-soft p-3 text-sm" aria-labelledby={title}>
    <h3 id={title} className="flex items-start gap-2 font-semibold">
      <TriangleAlert size={17} strokeWidth={1.8} className="mt-0.5 shrink-0 text-destructive" aria-hidden />
      {copy[lang].goalWalletShortfalls}
    </h3>
    <dl className="grid gap-1">
      {shortfalls.map(({ wallet, currency, amount }) => <div key={wallet.id} className="flex flex-wrap justify-between gap-x-3">
        <dt className="min-w-0 [overflow-wrap:anywhere]"><bdi>{wallet.name}</bdi></dt>
        <dd className="min-w-0"><Amount value={amount} currency={currency} className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" /></dd>
      </div>)}
    </dl>
  </section>;
}
