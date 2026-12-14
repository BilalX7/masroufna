import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { ICONS } from "@/data/categories";
import { useApp } from "@/i18n/app-context";
import { formatLbp, formatUsd } from "@/lib/money";
import { formatMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function CategoryIcon({ id, size = "md", className }: { id: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const { catById } = useApp();
  const c = catById(id);
  const Icon = ICONS[c.icon] ?? ICONS["Shapes"]!;
  const box = size === "sm" ? "size-8 rounded-xl" : size === "lg" ? "size-14 rounded-2xl" : "size-11 rounded-2xl";
  const ic = size === "sm" ? "size-4" : size === "lg" ? "size-6" : "size-5";
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center", box, className)}
      style={{ backgroundColor: `color-mix(in oklab, ${c.color} 16%, transparent)`, color: c.color }}
      aria-hidden
    >
      <Icon className={ic} strokeWidth={1.8} />
    </span>
  );
}

export function CategoryChip({ id }: { id: string }) {
  const { catById, catName } = useApp();
  const c = catById(id);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ backgroundColor: `color-mix(in oklab, ${c.color} 14%, transparent)`, color: `color-mix(in oklab, ${c.color} 75%, var(--foreground))` }}>
      <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
      {catName(id)}
    </span>
  );
}

export function DualAmount({ usd, lbp, align = "end", size = "md", muted = false }: { usd: number; lbp: number; align?: "start" | "end"; size?: "md" | "lg"; muted?: boolean }) {
  const { lang } = useApp();
  return (
    <div className={cn("flex flex-col", align === "end" ? "items-end" : "items-start", muted && "opacity-60")}>
      <span dir="ltr" className={cn("money font-semibold", size === "lg" ? "text-lg" : "text-[15px]", muted && "line-through")}>{formatUsd(usd)}</span>
      <span dir="ltr" className="money text-xs text-muted-foreground">{formatLbp(lbp, lang)}</span>
    </div>
  );
}

export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(value);
  useEffect(() => {
    if (reduce) { setN(value); return; }
    const c = animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setN });
    return () => c.stop();
  }, [value, reduce]);
  return <>{format(n)}</>;
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn("mx-auto w-full max-w-7xl px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8", className)}>
      {children}
    </motion.div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1.5 text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, sub, action, icon }: { title: string; sub?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card-surface flex flex-col items-center px-6 py-14 text-center">
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-gold-soft blur-xl" />
        <div className="relative grid size-20 place-items-center rounded-[1.75rem] bg-primary-soft text-primary">
          {icon ?? (
            <svg viewBox="0 0 48 48" className="size-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <rect x="10" y="8" width="28" height="34" rx="5" /><path d="M17 18h14M17 25h10M17 32h6" /><circle cx="36" cy="36" r="6" className="fill-card" /><path d="M36 33v6M33 36h6" />
            </svg>
          )}
        </div>
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {sub && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{sub}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return (
    <div role="alert" className="card-surface flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-coral-soft text-coral"><AlertTriangle className="size-6" /></div>
      <h3 className="text-lg font-semibold">{t("errorTitle")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{t("errorBody")}</p>
      <Button variant="outline" className="mt-5 rounded-full" onClick={onRetry}><RotateCcw className="size-4" />{t("retry")}</Button>
    </div>
  );
}

export function MonthSwitcher({ value, onChange, max }: { value: string; onChange: (m: string) => void; max: string }) {
  const { t, lang, dir } = useApp();
  const Prev = dir === "rtl" ? ChevronRight : ChevronLeft;
  const Next = dir === "rtl" ? ChevronLeft : ChevronRight;
  const [y, m] = value.split("-").map(Number);
  const shift = (d: number) => {
    const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + d, 1));
    onChange(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  return (
    <div className="inline-flex items-center gap-1 rounded-full border bg-card p-1 shadow-soft">
      <Button size="icon" variant="ghost" className="size-10 rounded-full" aria-label={t("prevMonth")} onClick={() => shift(-1)}><Prev className="size-4" /></Button>
      <span className="min-w-36 text-center text-sm font-semibold" aria-live="polite">{formatMonth(value, lang)}</span>
      <Button size="icon" variant="ghost" className="size-10 rounded-full" aria-label={t("nextMonth")} disabled={value >= max} onClick={() => shift(1)}><Next className="size-4" /></Button>
    </div>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  const { t } = useApp();
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-hero text-primary-foreground shadow-soft">
        <svg viewBox="0 0 32 32" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 14 16 6l10 8v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" /><circle cx="16" cy="18" r="4" className="stroke-gold" />
        </svg>
      </span>
      {!compact && <span className="text-lg font-bold tracking-tight">{t("appName")}</span>}
    </div>
  );
}

export function Card({ children, className, lift = false }: { children: ReactNode; className?: string; lift?: boolean }) {
  return <section className={cn("card-surface p-5 sm:p-6", lift && "lift", className)}>{children}</section>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{children}</h2>
      {action}
    </div>
  );
}
