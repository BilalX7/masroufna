import { createFileRoute } from "@tanstack/react-router";
import { EmptyState, Page, PageHeader } from "@/components/app/bits";
import { useApp } from "@/i18n/app-context";

export const Route = createFileRoute("/receipts")({ component: Screen });

// Placeholder until this page is built.
function Screen() {
  const { t } = useApp();
  return <Page><PageHeader title={t("receiptsTitle")} sub={t("receiptsSub")} /><EmptyState title={t("receiptsTitle")} /></Page>;
}
