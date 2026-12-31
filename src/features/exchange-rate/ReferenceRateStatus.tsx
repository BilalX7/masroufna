import type { Language } from "../../../shared/expenses.ts";
import { copy } from "../../i18n/copy.ts";
import { Button } from "../../components/ui.tsx";

export function ReferenceRateStatus({ lang, reference }: {
  lang: Language; reference: { loading: boolean; error: unknown; refresh: () => void };
}) {
  const { loading, error, refresh } = reference;
  const t = copy[lang];
  if (loading) return <p role="status" className="text-sm text-muted-foreground">{t.loadingReferenceRate}</p>;
  if (error == null) return null;
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <span role="alert" className="text-destructive">{t.referenceRateLoadFailed}</span>
    <Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button>
  </div>;
}
