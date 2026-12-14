import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Mic, Square, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "@/i18n/app-context";
import { useExpenseMutations } from "@/data/queries";
import type { Expense } from "@/data/types";
import { makeMoney, formatLbp, formatUsd, type Currency } from "@/lib/money";
import { parseSpeech, type ParsedSpeech } from "@/lib/voice-parse";
import { TODAY } from "@/lib/dates";
import { CategoryIcon } from "./bits";
import { cn } from "@/lib/utils";

type SR = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export function ExpenseDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Expense | null }) {
  const { t, lang, rate, categories, catName, members, memberName, currentMember } = useApp();
  const { create, update } = useExpenseMutations();
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [entryRate, setEntryRate] = useState(String(rate));
  const [categoryId, setCategoryId] = useState("groceries");
  const [date, setDate] = useState(TODAY);
  const [note, setNote] = useState("");
  const [recordedBy, setRecordedBy] = useState(currentMember);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsed, setParsed] = useState<ParsedSpeech | null>(null);
  const recRef = useRef<SR | null>(null);

  useEffect(() => {
    if (!open) return;
    setParsed(null); setTranscript("");
    if (editing) {
      setAmount(String(editing.originalCurrency === "USD" ? editing.usd : editing.lbp));
      setCurrency(editing.originalCurrency); setEntryRate(String(editing.rate)); setCategoryId(editing.categoryId);
      setDate(editing.date); setNote(editing.note); setRecordedBy(editing.recordedBy);
    } else {
      setAmount(""); setCurrency("USD"); setEntryRate(String(rate)); setCategoryId("groceries"); setDate(TODAY); setNote(""); setRecordedBy(currentMember);
    }
  }, [open, editing, rate, currentMember]);

  const n = Number(amount.replace(/,/g, ""));
  const r = Number(entryRate) || rate;
  const money = n > 0 ? makeMoney(n, currency, r) : null;

  const understand = (text: string) => { if (text.trim()) setParsed(parseSpeech(text)); };
  const toggleMic = () => {
    if (listening) { recRef.current?.stop(); return; }
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) {
      // Demo fallback when the browser has no speech recognition.
      const sample = lang === "ar" ? "دفعت ٣ ملايين ليرة على البنزين" : "I bought something for 200 dollars";
      setListening(true);
      setTimeout(() => { setListening(false); setTranscript(sample); understand(sample); }, 1600);
      return;
    }
    const rec = new Ctor();
    rec.lang = lang === "ar" ? "ar-LB" : "en-US";
    rec.interimResults = true;
    rec.onresult = (e) => { const txt = Array.from(e.results).map((x) => x[0]?.transcript ?? "").join(" "); setTranscript(txt); };
    rec.onend = () => { setListening(false); setTranscript((cur) => { understand(cur); return cur; }); };
    rec.onerror = () => setListening(false);
    recRef.current = rec; setListening(true); setTranscript(""); setParsed(null); rec.start();
  };
  const applyParsed = () => {
    if (!parsed) return;
    if (parsed.amount) setAmount(String(parsed.amount));
    setCurrency(parsed.currency); setCategoryId(parsed.categoryId); setNote(parsed.note); setParsed(null);
  };

  const submit = async () => {
    if (!money) return;
    const input = { date, categoryId, note: note.trim(), usd: money.usd, lbp: money.lbp, rate: r, originalCurrency: currency, recordedBy };
    if (editing) await update.mutateAsync({ id: editing.id, patch: input });
    else await create.mutateAsync(input);
    toast.success(t("saved"));
    onOpenChange(false);
  };
  const busy = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{editing ? t("correctExpense") : t("addExpense")}</DialogTitle>
          <DialogDescription className="sr-only">{t("voiceHint")}</DialogDescription>
        </DialogHeader>

        {!editing && (
          <div className="rounded-2xl bg-primary-soft/60 p-4">
            <div className="flex items-center gap-4">
              <button type="button" onClick={toggleMic} aria-label={listening ? t("stop") : t("tapToSpeak")}
                className={cn("relative grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-soft transition-transform active:scale-95")}>
                {listening && <span className="absolute inset-0 animate-ping rounded-full bg-primary/40" />}
                {listening ? <Square className="relative size-5" /> : <Mic className="relative size-6" />}
              </button>
              <div className="min-w-0">
                <p className="font-semibold">{listening ? t("listening") : t("voiceTitle")}</p>
                <p className="text-sm text-muted-foreground">{transcript || t("voiceExamples")}</p>
              </div>
            </div>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); understand(transcript); }}>
              <Input value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder={t("tryTyping")} className="rounded-full bg-card" />
              <Button type="submit" variant="outline" className="rounded-full">{t("parse")}</Button>
            </form>
            <AnimatePresence>
              {parsed && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl border bg-card p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary"><Sparkles className="size-3.5" />{t("heard")}</p>
                  <div className="flex items-center gap-3">
                    <CategoryIcon id={parsed.categoryId} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p dir="ltr" className="money text-start font-semibold">{parsed.amount ? (parsed.currency === "USD" ? formatUsd(parsed.amount) : formatLbp(parsed.amount, lang)) : "—"}</p>
                      <p className="text-xs text-muted-foreground">{catName(parsed.categoryId)}</p>
                    </div>
                    <Button size="sm" className="rounded-full" onClick={applyParsed}><Check className="size-4" />{t("useThis")}</Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        <div className="grid gap-4">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="amt">{t("amount")}</Label>
              <Input id="amt" dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="money h-12 rounded-xl text-lg" placeholder="0" />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("currency")}</Label>
              <div className="flex h-12 rounded-xl border p-1">
                {(["USD", "LBP"] as const).map((c) => (
                  <button key={c} type="button" onClick={() => setCurrency(c)} className={cn("rounded-lg px-3 text-sm font-semibold", currency === c ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{c === "USD" ? "$" : "L.L."}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t("equals")}</span>
            <span dir="ltr" className="money font-semibold">{money ? (currency === "USD" ? formatLbp(money.lbp, lang) : formatUsd(money.usd)) : "—"}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="rate">{t("confirmedRate")}</Label><Input id="rate" dir="ltr" inputMode="numeric" value={entryRate} onChange={(e) => setEntryRate(e.target.value)} className="money rounded-xl" /></div>
            <div className="grid gap-1.5"><Label htmlFor="dt">{t("datePaid")}</Label><Input id="dt" type="date" value={date} max={TODAY} onChange={(e) => setDate(e.target.value)} className="rounded-xl" /></div>
          </div>
          <div className="grid gap-1.5">
            <Label>{t("category")}</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="h-12 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}><span className="flex items-center gap-2"><CategoryIcon id={c.id} size="sm" className="size-6" />{catName(c.id)}</span></SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="note">{t("note")}</Label><Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} className="rounded-xl" /></div>
          <div className="grid gap-1.5">
            <Label>{t("recordedBy")}</Label>
            <div className="flex gap-2">
              {members.map((m) => (
                <button key={m.id} type="button" onClick={() => setRecordedBy(m.id)} className={cn("flex-1 rounded-xl border px-3 py-2.5 text-sm font-medium", recordedBy === m.id ? "border-primary bg-primary-soft text-primary" : "")}>{memberName(m.id)}</button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
            <Button className="h-12 flex-1 rounded-full text-base" disabled={!money || busy} onClick={submit}>
              {busy ? <><Loader2 className="size-4 animate-spin" />{t("saving")}</> : editing ? t("saveChanges") : t("saveExpense")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
