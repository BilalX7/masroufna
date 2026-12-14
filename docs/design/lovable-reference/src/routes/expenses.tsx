import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { MoreVertical, Pencil, Search, Ban } from "lucide-react";
import { toast } from "sonner";
import { CategoryIcon, CategoryChip, DualAmount, EmptyState, ErrorState, Page, PageHeader } from "@/components/app/bits";
import { ExpenseDialog } from "@/components/app/add-expense";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useApp } from "@/i18n/app-context";
import { sumLbp, sumUsd, useExpenseMutations, useExpenses } from "@/data/queries";
import { noteFor } from "@/data/services";
import type { Expense } from "@/data/types";
import { formatDate, formatMonth, monthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/expenses")({
  validateSearch: z.object({ q: z.string().optional(), cat: z.string().optional(), month: z.string().optional(), member: z.string().optional(), status: z.string().optional() }),
  head: () => ({ meta: [{ title: "Expenses — Masroufna" }, { name: "description", content: "The household's full expense ledger." }] }),
  component: Expenses,
});

const ALL = "all";

function Expenses() {
  const { t, lang, categories, catName, members, memberName } = useApp();
  const s = Route.useSearch();
  const nav = Route.useNavigate();
  const set = (k: keyof typeof s, v: string) => nav({ search: (p) => ({ ...p, [k]: v === ALL || v === "" ? undefined : v }), replace: true });
  const q = useExpenses();
  const { voidOne } = useExpenseMutations();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [voiding, setVoiding] = useState<Expense | null>(null);

  const months = q.data ? [...new Set(q.data.map((e) => monthKey(e.date)))] : [];
  const list = (q.data ?? []).filter((e) =>
    (!s.cat || e.categoryId === s.cat) && (!s.month || monthKey(e.date) === s.month) && (!s.member || e.recordedBy === s.member) &&
    (!s.status || e.status === s.status) && (!s.q || noteFor(e, lang).toLowerCase().includes(s.q.toLowerCase())));
  const filtered = !!(s.q || s.cat || s.month || s.member || s.status);

  return (
    <Page>
      <PageHeader title={t("expensesTitle")} sub={t("expensesSub")} />
      <div className="card-surface mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2 lg:col-span-1"><Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={s.q ?? ""} onChange={(e) => set("q", e.target.value)} placeholder={t("search")} className="rounded-xl ps-9" /></div>
        <Filter value={s.cat} onChange={(v) => set("cat", v)} all={t("allCategories")} items={categories.map((c) => [c.id, catName(c.id)])} />
        <Filter value={s.month} onChange={(v) => set("month", v)} all={t("allMonths")} items={months.map((m) => [m, formatMonth(m, lang)])} />
        <Filter value={s.member} onChange={(v) => set("member", v)} all={t("allMembers")} items={members.map((m) => [m.id, memberName(m.id)])} />
        <Filter value={s.status} onChange={(v) => set("status", v)} all={t("allStatus")} items={[["paid", t("paid")], ["voided", t("voided")]]} />
      </div>

      {q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data ? <div className="space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div> : list.length === 0 ? (
        <EmptyState title={t("emptyLedger")} sub={t("emptyLedgerSub")} action={filtered && <Button variant="outline" className="rounded-full" onClick={() => nav({ search: {} })}>{t("clearFilters")}</Button>} />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground"><span>{t("results", { n: list.length })}</span><span className="flex items-center gap-2">{t("total")}: <DualAmount usd={sumUsd(list)} lbp={sumLbp(list)} /></span></div>
          <div className="card-surface overflow-hidden">
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-muted/60 text-xs text-muted-foreground"><tr>{["date", "note", "category", "usd", "rateUsed", "recordedBy", "status", "actions"].map((k) => <th key={k} className="px-4 py-3 text-start font-medium">{t(k as "date")}</th>)}</tr></thead>
              <tbody className="divide-y">
                {list.slice(0, 200).map((e) => (
                  <tr key={e.id} className={cn("transition-colors hover:bg-muted/40", e.status === "voided" && "text-muted-foreground")}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(e.date, lang, true)}</td>
                    <td className={cn("max-w-56 truncate px-4 py-3 font-medium", e.status === "voided" && "line-through")}>{noteFor(e, lang)}</td>
                    <td className="px-4 py-3"><CategoryChip id={e.categoryId} /></td>
                    <td className="px-4 py-3"><DualAmount usd={e.usd} lbp={e.lbp} align="start" muted={e.status === "voided"} /></td>
                    <td dir="ltr" className="money px-4 py-3 text-start text-xs">{e.rate.toLocaleString("en-US")}</td>
                    <td className="px-4 py-3">{memberName(e.recordedBy)}</td>
                    <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                    <td className="px-4 py-3"><RowMenu e={e} onEdit={setEditing} onVoid={setVoiding} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y md:hidden">
              {list.slice(0, 200).map((e) => (
                <li key={e.id} className="flex items-center gap-3 p-4">
                  <CategoryIcon id={e.categoryId} />
                  <div className="min-w-0 flex-1"><p className={cn("truncate font-medium", e.status === "voided" && "line-through opacity-60")}>{noteFor(e, lang)}</p><p className="text-xs text-muted-foreground">{formatDate(e.date, lang)} · {memberName(e.recordedBy)}</p></div>
                  <DualAmount usd={e.usd} lbp={e.lbp} muted={e.status === "voided"} />
                  <RowMenu e={e} onEdit={setEditing} onVoid={setVoiding} />
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <ExpenseDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} editing={editing} />
      <AlertDialog open={!!voiding} onOpenChange={(o) => !o && setVoiding(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader><AlertDialogTitle>{t("voidTitle")}</AlertDialogTitle><AlertDialogDescription>{t("voidBody")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="rounded-full">{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => { if (voiding) { await voidOne.mutateAsync(voiding.id); toast(t("voidedToast")); } }}>{t("voidConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

function Filter({ value, onChange, all, items }: { value?: string | undefined; onChange: (v: string) => void; all: string; items: [string, string][] }) {
  return (
    <Select value={value ?? ALL} onValueChange={onChange}>
      <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value={ALL}>{all}</SelectItem>{items.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}
function StatusBadge({ status }: { status: Expense["status"] }) {
  const { t } = useApp();
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", status === "paid" ? "bg-sage-soft text-sage" : "bg-muted text-muted-foreground")}>{t(status)}</span>;
}
function RowMenu({ e, onEdit, onVoid }: { e: Expense; onEdit: (e: Expense) => void; onVoid: (e: Expense) => void }) {
  const { t } = useApp();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-9 rounded-full" aria-label={t("actions")}><MoreVertical className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onEdit(e)}><Pencil className="size-4" />{t("edit")}</DropdownMenuItem>
        <DropdownMenuItem disabled={e.status === "voided"} className="text-destructive" onClick={() => onVoid(e)}><Ban className="size-4" />{t("void")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
