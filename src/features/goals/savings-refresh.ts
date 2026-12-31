import { walletOverviewInvalidated } from "../../lib/api.ts";

export function subscribeToSavingsRefresh(reload: () => void) {
  function refresh() {
    if (document.visibilityState === "visible") reload();
  }

  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener(walletOverviewInvalidated, refresh);
  return () => {
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener(walletOverviewInvalidated, refresh);
  };
}
