import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, CircleUserRound, Plus } from "lucide-react";
import logo from "../assets/brand/masroufna-logo.png";
import { categories, type Expense, type Language, type Session } from "../shared/expenses.ts";
import { maxPaymentRateDecimals } from "../shared/money.ts";
import { api, ApiError } from "./api.ts";
import { adjacentMonth, copy, dateToday, errorMessage, numberText, parentName, readableDate } from "./copy.ts";
import { Button, Input } from "./components/ui.tsx";
import { ExpenseForm } from "./ExpenseForm.tsx";

type Screen = { type: "month" } | { type: "form" } | { type: "detail"; id: string };
const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";

function LanguageSwitch({ lang, toggle }: { lang: Language; toggle: () => void }) {
  return <Button variant="outline" onClick={toggle} lang={lang === "en" ? "ar" : "en"}>{copy[lang].language}</Button>;
}

function Landing({ lang, session, error, toggle, onSignIn, retry }: {
  lang: Language; session: Session | null; error: unknown; toggle: () => void;
  onSignIn: (id: string) => Promise<void>; retry: () => void;
}) {
  const t = copy[lang];
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  async function chooseParent(id: string) {
    setBusy(true);
    try { await onSignIn(id); } finally { setBusy(false); }
  }
  return <div className="landing">
    <div className="landing-top flex justify-end"><LanguageSwitch lang={lang} toggle={toggle} /></div>
    <main className="landing-content">
      <img className="brand-logo" width="216" height="216" src={logo} alt={t.app} />
      <h1>{t.landingTitle}</h1>
      <p className="mx-auto mt-3 max-w-72 leading-relaxed">{t.landingBody}</p>
      <div className="mt-7 grid gap-2">
        {!choosing && <Button className="landing-action min-h-12" disabled={!session} onClick={() => setChoosing(true)}>{t.signIn}</Button>}
        {choosing && session?.localSignIn && <div className="grid gap-2">
          <p className="mb-1 text-sm">{t.chooseParent}</p>
          <div className="grid grid-cols-2 gap-2">
            {session.parents.map(person => <Button key={person.id} variant="outline" disabled={busy} onClick={() => chooseParent(person.id)}>
              <CircleUserRound size={17} aria-hidden />{parentName(person, lang)}
            </Button>)}
          </div>
        </div>}
        {choosing && session && !session.localSignIn && <p role="status" className="text-sm">{errorMessage("unavailable", lang)}</p>}
        {!session && !error && <p role="status" className="text-sm">{t.loading}</p>}
        {error != null && <><p role="alert" className="text-sm">{errorMessage(error, lang)}</p>{!session && <Button variant="outline" onClick={retry}>{t.retry}</Button>}</>}
      </div>
    </main>
  </div>;
}

function MonthView({ lang, month, setMonth, onAdd, onOpen }: {
  lang: Language; month: string; setMonth: (month: string) => void; onAdd: () => void; onOpen: (id: string) => void;
}) {
  const t = copy[lang];
  const [entries, setEntries] = useState<Expense[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setEntries(null);
    setError(null);
    api.reviewMonth(month).then(result => { if (live) setEntries(result); }, failure => { if (live) setError(failureCode(failure)); });
    return () => { live = false; };
  }, [month, attempt]);

  return <section aria-labelledby="month-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="month-title" className="text-3xl font-bold">{t.monthView}</h1>
      <Button onClick={onAdd}><Plus size={18} aria-hidden />{t.addExpense}</Button>
    </div>
    <div className="page-card mt-5 flex flex-wrap items-center gap-2 p-3 sm:px-4">
      <Button variant="ghost" aria-label={t.previousMonth} onClick={() => setMonth(adjacentMonth(month, -1))}><ChevronLeft className="rtl:rotate-180" size={20} aria-hidden /></Button>
      <Input aria-label={t.month} type="month" dir="ltr" className="date-control w-auto flex-1" value={month} onChange={e => { if (e.target.value) setMonth(e.target.value); }} />
      <Button variant="ghost" aria-label={t.nextMonth} onClick={() => setMonth(adjacentMonth(month, 1))}><ChevronRight className="rtl:rotate-180" size={20} aria-hidden /></Button>
    </div>
    {error != null ? <div className="mt-5 grid gap-2"><p role="alert">{errorMessage(error, lang)}</p><Button variant="outline" className="justify-self-start" onClick={() => setAttempt(attempt + 1)}>{t.retry}</Button></div>
      : entries === null ? <p role="status" className="mt-5 text-muted-foreground">{t.loading}</p>
      : entries.length === 0 ? <div className="page-card mt-4 flex items-center gap-3 p-5 text-muted-foreground"><CalendarDays size={20} aria-hidden /><p>{t.empty}</p></div>
      : <ul className="page-card mt-4 divide-y divide-border">
        {entries.map(entry => <li key={entry.id}>
          <button onClick={() => onOpen(entry.id)} className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-start hover:bg-muted/40">
            <span className="grid min-w-0 gap-0.5"><strong>{categories[entry.category][lang]}</strong><small className="text-muted-foreground">{readableDate(entry.payment.paidOn, lang)} · {parentName(entry.payment.payer, lang)}</small></span>
            <bdi dir="ltr" className="numerals text-end font-semibold">{numberText(entry.payment.originalAmount, lang)} {entry.payment.currency}</bdi>
          </button>
        </li>)}
      </ul>}
  </section>;
}

function ExpenseDetails({ id, lang }: { id: string; lang: Language }) {
  const t = copy[lang];
  const [entry, setEntry] = useState<Expense | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let live = true;
    api.lookup(id).then(value => { if (live) setEntry(value); }, failure => { if (live) setError(failureCode(failure)); });
    return () => { live = false; };
  }, [id]);
  if (error != null) return <p role="alert">{errorMessage(error, lang)}</p>;
  if (!entry) return <p role="status">{t.loading}</p>;
  const { payment, billingMonths } = entry;
  const fields = [
    { label: t.category, value: categories[entry.category][lang] },
    { label: t.date, value: readableDate(payment.paidOn, lang) },
    { label: t.payer, value: parentName(payment.payer, lang) },
    { label: t.recorder, value: parentName(entry.recorder, lang) },
    ...(billingMonths ? [{ label: t.billingMonths, value: billingMonths.from === billingMonths.through
      ? readableDate(billingMonths.from, lang, true)
      : `${readableDate(billingMonths.from, lang, true)} – ${readableDate(billingMonths.through, lang, true)}` }] : []),
  ];
  return <section className="page-card p-5 sm:p-7" aria-labelledby="details-title">
    <h1 id="details-title" className="mb-5 text-3xl font-bold">{t.details}</h1>
    <dl className="money-entry grid gap-3">
      <div><dt className="text-sm font-semibold">{t.original}</dt><dd className="text-3xl font-bold"><bdi dir="ltr" className="numerals">{numberText(payment.originalAmount, lang)} {payment.currency}</bdi></dd></div>
      {payment.rate && <>
        <div><dt className="text-sm">{t.rate}</dt><dd><bdi dir="ltr" className="numerals">{numberText(payment.rate, lang, { maximumFractionDigits: maxPaymentRateDecimals })}</bdi></dd></div>
        <div><dt className="text-sm">{t.usdEquivalent}</dt><dd><bdi dir="ltr" className="numerals font-semibold">{numberText(payment.usdEquivalent, lang, { minimumFractionDigits: 2 })} USD</bdi></dd></div>
      </>}
    </dl>
    <dl className="mt-4 grid divide-y divide-border">
      {fields.map(field => <div key={field.label} className="flex justify-between gap-4 py-3"><dt className="text-sm text-muted-foreground">{field.label}</dt><dd className="text-end font-semibold">{field.value}</dd></div>)}
    </dl>
  </section>;
}

export function App() {
  const [lang, setLang] = useState<Language>(() => localStorage.getItem("masroufna-language") === "ar" ? "ar" : "en");
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [screen, setScreen] = useState<Screen>({ type: "month" });
  const [month, setMonth] = useState(() => dateToday().slice(0, 7));
  const t = copy[lang];

  function loadSession() {
    setError(null);
    return api.session().then(setSession, failure => setError(failureCode(failure)));
  }
  useEffect(() => { void loadSession(); }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("masroufna-language", lang);
  }, [lang]);
  const toggle = () => setLang(lang === "en" ? "ar" : "en");
  const toMonth = () => setScreen({ type: "month" });

  async function signIn(id: string) {
    try {
      setSession(await api.localSignIn(id));
      setMonth(dateToday().slice(0, 7));
      toMonth();
      setError(null);
    }
    catch (failure) { setError(failureCode(failure)); }
  }
  async function signOut() {
    try {
      await api.signOut();
      setSession(null);
      toMonth();
      await loadSession();
    }
    catch (failure) { setError(failureCode(failure)); }
  }

  if (!session?.parent) return <Landing lang={lang} session={session} error={error} toggle={toggle} onSignIn={signIn} retry={loadSession} />;
  return <>
    <header className="border-b border-border bg-card">
      <div className="frame flex min-h-17 flex-wrap items-center justify-between gap-2 py-2">
        <button onClick={toMonth} className="flex items-center gap-2 rounded-md font-bold text-primary"><img src={logo} alt="" width="32" height="32" className="rounded-md" />{t.app}</button>
        <div className="flex items-center gap-2"><LanguageSwitch lang={lang} toggle={toggle} /><Button variant="ghost" onClick={signOut}>{t.signOut}</Button></div>
      </div>
    </header>
    <main className="frame py-6 sm:py-9">
      {error != null && <p role="alert" className="mb-3 text-destructive">{errorMessage(error, lang)}</p>}
      {screen.type !== "month" && <Button variant="ghost" className="mb-3" onClick={toMonth}><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}</Button>}
      {screen.type === "month" && <MonthView lang={lang} month={month} setMonth={setMonth} onAdd={() => setScreen({ type: "form" })} onOpen={id => setScreen({ type: "detail", id })} />}
      {screen.type === "form" && <ExpenseForm lang={lang} parent={session.parent} parents={session.parents} onSaved={entry => {
        setMonth(entry.payment.paidOn.slice(0, 7));
        setScreen({ type: "detail", id: entry.id });
      }} onBack={toMonth} />}
      {screen.type === "detail" && <ExpenseDetails key={screen.id} id={screen.id} lang={lang} />}
    </main>
  </>;
}
