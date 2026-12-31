import { useEffect, useState } from "react";
import { api, failureCode } from "../../lib/api.ts";

export function useWorkspaceExchangeRate(enabled = true) {
  const [rate, setRate] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api.workspaceExchangeRate(controller.signal).then(setting => {
      if (!controller.signal.aborted) {
        setRate(setting.rate);
        setError(null);
        setLoading(false);
      }
    }, failure => {
      if (!controller.signal.aborted) {
        setError(failureCode(failure));
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [attempt, enabled]);

  function refresh() {
    setLoading(true);
    setError(null);
    setAttempt(previous => previous + 1);
  }

  return { rate, setRate, loading, error, refresh };
}

export function useTransactionRate(savedRate: string | null | undefined) {
  const reference = useWorkspaceExchangeRate(savedRate == null);
  const [override, setOverride] = useState<string | null>(savedRate ?? null);
  return { value: override ?? reference.rate ?? "", setValue: setOverride, reference };
}
