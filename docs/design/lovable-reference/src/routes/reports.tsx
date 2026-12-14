import { createFileRoute } from "@tanstack/react-router";
import { EmptyState, Page, PageHeader } from "@/components/app/bits";
import { useApp } from "@/i18n/app-context";

export const Route = createFileRoute("/reports")({ component: Screen });

// Placeholder until this page is built.
function Screen() {
  const { t } = useApp();
  return <Page><PageHeader title={t("reportsTitle")} sub={t("reportsSub")} /><EmptyState title={t("reportsTitle")} /></Page>;
}
