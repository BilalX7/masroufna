import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Plus, Sparkles } from "lucide-react";
import { Card, CategoryIcon, CountUp, DualAmount, EmptyState, ErrorState, MonthSwitcher, Page, PageHeader, SectionTitle } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApp } from "@/i18n/app-context";
import { byCategory, inMonth, sumLbp, sumUsd, useExpenses } from "@/data/queries";
import { noteFor } from "@/data/services";
import { CURRENT_MONTH, daysInMonth, formatDate, formatMonth, shiftMonth, TODAY } from "@/lib/dates";
import { formatLbp, formatUsd } from "@/lib/money";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ month: z.string().optional() }),
  head: () => ({ meta: [{ title: "Masroufna — Home" }, { name: "description", content: "This month's household spending at a glance." }] }),
  component: Dashboard,
});

function Dashboard() {
  const { t, lang, catName, catById, totalBudget, openAdd } = useApp();
  const { month = CURRENT_MONTH } = Route.useSearch();
  const nav = Route.useNavigate();
  const q = useExpenses();

  const header = <PageHeader title={t("nav_dashboard")} sub={t("tagline")} actions={<MonthSwitcher value={month} max={CURRENT_MONTH} onChange={(m) => nav({ search: { month: m } })} />} />;
  if (q.isError) return <Page>{header}<ErrorState onRetry={() => q.refetch()} /></Page>;
  if (!q.data) return <Page>{header}<div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-56 rounded-3xl lg:col-span-2" /><Skeleton className="h-56 rounded-3xl" /><Skeleton className="h-72 rounded-3xl lg:col-span-3" /></div></Page>;

  const list = inMonth(q.data, month);
  const prev = inMonth(q.data, shiftMonth(month, -1));
  const usd = sumUsd(list), lbp = sumLbp(list), prevUsd = sumUsd(prev);
  const cats = byCategory(list);
  const pct = totalBudget ? Math.min(100, (usd / totalBudget) * 100) : 0;
  const days = month === CURRENT_MONTH ? Number(TODAY.slice(8)) : daysInMonth(month);
  const delta = prevUsd ? ((usd - prevUsd) / prevUsd) * 100 : 0;
  const trend = Array.from({ length: 6 }, (_, i) => { const k = shiftMonth(month, i - 5); return { k: formatMonth(k, lang, true), usd: Math.round(sumUsd(inMonth(q.data!, k))) }; });
  const over = cats.find((c) => c.id !== "savings" && c.usd > catById(c.id).budget);

  return (
    <Page>
      {header}
      {list.length === 0 ? (
        <EmptyState title={t("noExpensesMonth")} action={<Button className="rounded-full" onClick={openAdd}><Plus className="size-4" />{t("startRecording")}</Button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
          <section className="relative overflow-hidden rounded-[1.5rem] bg-hero p-6 text-primary-foreground shadow-lift sm:p-8 lg:col-span-2">
            <div className="absolute -end-16 -top-16 size-56 rounded-full bg-gold/20 blur-3xl" />
            <p className="text-sm opacity-80">{t("spentThisMonth")}</p>
            <p dir="ltr" className="money mt-2 text-start text-5xl font-bold tracking-tight sm:text-6xl"><CountUp value={usd} format={(n) => formatUsd(Math.round(n))} /></p>
            <p dir="ltr" className="money mt-1 text-start opacity-80">{formatLbp(lbp, lang)}</p>
            <div className="mt-6">
              <div className="mb-2 flex justify-between text-sm"><span className="opacity-80">{t("ofBudget", { budget: formatUsd(totalBudget) })}</span><span className="money font-semibold">{Math.round(pct)}%</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-primary-foreground/20"><div className="h-full rounded-full bg-gold transition-all duration-700" style={{ width: `${pct}%` }} /></div>
            </div>
            {prevUsd > 0 && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1 text-sm">
                {delta <= 0 ? <ArrowDownRight className="size-4" /> : <ArrowUpRight className="size-4" />}
                <span className="money">{Math.abs(Math.round(delta))}%</span> {delta <= 0 ? t("lessThan") : t("moreThan")} {t("vsLastMonth")}
              </p>
            )}
          </section>

          <div className="grid gap-4">
            <Stat label={t("biggestCategory")} value={cats[0] ? catName(cats[0].id) : "—"} sub={cats[0] ? formatUsd(cats[0].usd) : ""} icon={cats[0] && <CategoryIcon id={cats[0].id} />} />
            <Stat label={t("dailyAvg")} value={formatUsd(usd / Math.max(1, days))} sub={formatLbp(lbp / Math.max(1, days), lang)} />
            <Stat label={t("remaining")} value={formatUsd(Math.max(0, totalBudget - usd))} sub={usd > totalBudget ? t("overBudget") : ""} />
          </div>

          <Card className="lg:col-span-1">
            <SectionTitle>{t("byCategory")}</SectionTitle>
            <div className="h-44"><ResponsiveContainer><PieChart><Pie data={cats} dataKey="usd" nameKey="id" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">{cats.map((c) => <Cell key={c.id} fill={catById(c.id).color} />)}</Pie><Tooltip formatter={(v: number, id: string) => [formatUsd(v), catName(id)]} /></PieChart></ResponsiveContainer></div>
            <ul className="mt-3 space-y-2">
              {cats.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center gap-2 text-sm"><span className="size-2.5 rounded-full" style={{ backgroundColor: catById(c.id).color }} /><span className="flex-1 truncate">{catName(c.id)}</span><span dir="ltr" className="money font-medium">{formatUsd(c.usd)}</span></li>
              ))}
            </ul>
          </Card>

          <Card className="lg:col-span-2">
            <SectionTitle>{t("overTime")}</SectionTitle>
            <div className="h-56" dir="ltr"><ResponsiveContainer><AreaChart data={trend}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs><XAxis dataKey="k" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} reversed={lang === "ar"} /><Tooltip formatter={(v: number) => formatUsd(v)} /><Area type="monotone" dataKey="usd" stroke="var(--primary)" strokeWidth={2.5} fill="url(#g)" /></AreaChart></ResponsiveContainer></div>
          </Card>

          <Card className="lg:col-span-2">
            <SectionTitle action={<Link to="/expenses" className="text-sm font-medium text-primary">{t("seeAll")}</Link>}>{t("recent")}</SectionTitle>
            <ul className="divide-y">
              {list.slice(0, 6).map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-3">
                  <CategoryIcon id={e.categoryId} />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{noteFor(e, lang) || catName(e.categoryId)}</p><p className="text-xs text-muted-foreground">{formatDate(e.date, lang)} · {catName(e.categoryId)}</p></div>
                  <DualAmount usd={e.usd} lbp={e.lbp} muted={e.status === "voided"} />
                </li>
              ))}
            </ul>
          </Card>

          <section className="card-surface flex flex-col justify-between gap-4 bg-gold-soft/60 p-6">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent-foreground"><Sparkles className="size-4 text-gold" />{t("aiInsight")}</p>
              <p className="leading-relaxed">{over ? `${catName(over.id)}: ${formatUsd(over.usd)} / ${formatUsd(catById(over.id).budget)}. ${t("ans_cut")}` : t("ans_cut")}</p>
            </div>
            <Button asChild variant="outline" className="self-start rounded-full bg-card"><Link to="/ask">{t("askAbout")}</Link></Button>
          </section>
        </div>
      )}
    </Page>
  );
}

function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: React.ReactNode }) {
  return (
    <div className="card-surface lift flex items-center gap-4 p-5">
      {icon}
      <div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="money truncate text-xl font-bold">{value}</p>{sub && <p className="money text-xs text-muted-foreground">{sub}</p>}</div>
    </div>
  );
}
