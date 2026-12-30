import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowLeft, CircleUserRound, Pencil } from "lucide-react";
import logo from "../assets/brand/masroufna-logo.png";
import { canManageExpenses, hostedAppPath, isHostedAppPath, type Expense, type ExpenseDetails as ExpenseDetailsData, type Language, type Parent, type Session } from "../shared/expenses.ts";
import { pilotFragment } from "../shared/pilot-invitations.ts";
import { workspaceFragment } from "../shared/workspace-invitations.ts";
import type { TransactionKind } from "../shared/transactions.ts";
import { api, failureCode, hostedSessionExpired, workspaceAccessNeedsRefresh } from "./api.ts";
import { copy, dateToday, errorMessage, parentName, readableDate, readableDateTime } from "./copy.ts";
import { Button } from "./components/ui.tsx";
import { Amount } from "./components/Amount.tsx";
import { AppNavigation, isTransactionTab, type AddTarget, type Destination } from "./components/AppNavigation.tsx";
import { LanguageSwitch } from "./components/LanguageSwitch.tsx";
import { ExpenseForm } from "./ExpenseForm.tsx";
import { MonthlyDashboard } from "./MonthlyDashboard.tsx";
import { CorrectionHistory } from "./CorrectionHistory.tsx";
import { DeleteExpenseAction } from "./DeleteExpenseAction.tsx";
import { Invitation, type InvitationKind } from "./Invitation.tsx";
import { Members } from "./Members.tsx";
import { WorkspaceInvitationProvider } from "./WorkspaceInvitationState.tsx";
import { WorkspaceCategoriesProvider, useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { CategoryLabel } from "./components/CategoryMark.tsx";
import { ActionFeedbackProvider } from "./components/ActionFeedback.tsx";
import { SavingsGoalsScreen } from "./SavingsGoalsScreen.tsx";
import { DebtsScreen } from "./DebtsScreen.tsx";
import { TransferScreen } from "./TransferScreen.tsx";

const WalletsScreen = lazy(() => import("./WalletsScreen.tsx").then(module => ({ default: module.WalletsScreen })));
const CategoryCatalog = lazy(() => import("./CategoryCatalog.tsx").then(module => ({ default: module.CategoryCatalog })));

function CatalogLoadError({ lang }: { lang: Language }) {
  const { error, refresh } = useWorkspaceCategories();
  if (error == null) return null;
  return <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-soft p-3 text-sm text-destructive">
    <p role="alert">{errorMessage(error, lang)}</p><Button variant="outline" className="rounded-full" onClick={refresh}>{copy[lang].retry}</Button>
  </div>;
}
import { IncomeDetailScreen } from "./IncomeScreen.tsx";
import { TransactionsScreen } from "./TransactionsScreen.tsx";
import { WorkspaceExchangeRateSettings } from "./WorkspaceExchangeRateSettings.tsx";
import { AdjustmentScreen } from "./AdjustmentScreen.tsx";
import { IncomeForm } from "./IncomeForm.tsx";
import { TransactionChooser } from "./TransactionChooser.tsx";

type Screen = { type: Destination } | { type: "detail" | "edit"; transaction: TransactionKind; id: string; backTo: Destination; version: number; fromDetail?: boolean };
const localDemo = import.meta.env.DEV;
const onHostedLanding = !localDemo && !isHostedAppPath(window.location.pathname);
type PendingInvitation = { kind: InvitationKind; token: string };
const invitationStorage = { pilot: "masroufna-pilot-invitation", workspace: "masroufna-workspace-invitation" };

function fragmentInvitation(): PendingInvitation | null {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const workspace = params.get(workspaceFragment);
  if (workspace !== null) return { kind: "workspace", token: workspace };
  const pilot = params.get(pilotFragment);
  return pilot === null ? null : { kind: "pilot", token: pilot };
}

function storedInvitation(): PendingInvitation | null {
  const workspace = sessionStorage.getItem(invitationStorage.workspace);
  if (workspace !== null) return { kind: "workspace", token: workspace };
  const pilot = sessionStorage.getItem(invitationStorage.pilot);
  return pilot === null ? null : { kind: "pilot", token: pilot };
}

function clearStoredInvitation() {
  sessionStorage.removeItem(invitationStorage.pilot);
  sessionStorage.removeItem(invitationStorage.workspace);
}

function Landing({ lang, session, error, toggle, onSignIn, onSignOut, retry }: {
  lang: Language; session: Session | null; error: unknown; toggle: () => void;
  onSignIn: (id: string) => Promise<void>; onSignOut: () => void; retry: () => void;
}) {
  const t = copy[lang];
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const accessDenied = error === "forbidden" || error === "workspace-access-lost";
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
        {!localDemo && (onHostedLanding || error === "sign-in") && <Button className="landing-action min-h-12" onClick={() => window.location.assign(hostedAppPath)}>{t.signIn}</Button>}
        {!localDemo && accessDenied && <Button className="landing-action min-h-12" onClick={onSignOut}>{t.signOut}</Button>}
        {localDemo && !choosing && <Button className="landing-action min-h-12" disabled={!session} onClick={() => setChoosing(true)}>{t.signIn}</Button>}
        {localDemo && choosing && session?.localSignIn && <div className="grid gap-2">
          <p className="mb-1 text-sm">{t.chooseParent}</p>
          <div className="grid grid-cols-2 gap-2">
            {session.parents.map(person => <Button key={person.id} variant="outline" disabled={busy} onClick={() => chooseParent(person.id)}>
              <CircleUserRound size={17} aria-hidden />{parentName(person, lang)}
            </Button>)}
          </div>
        </div>}
        {!onHostedLanding && !session && !error && <p role="status" className="text-sm">{t.loading}</p>}
        {error != null && <><p role="alert" className="text-sm">{errorMessage(error, lang)}</p>{!session && (localDemo || (error !== "sign-in" && !accessDenied)) && <Button variant="outline" onClick={retry}>{t.retry}</Button>}</>}
      </div>
    </main>
  </div>;
}

function useExpenseDetails(id: string) {
  const { refresh: refreshCatalog } = useWorkspaceCategories();
  const [entry, setEntry] = useState<ExpenseDetailsData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    refreshCatalog();
    api.lookup(id).then(value => { if (live) setEntry(value); }, failure => { if (live) setError(failureCode(failure)); });
    return () => { live = false; };
  }, [id, attempt, refreshCatalog]);
  function refresh() {
    setEntry(null);
    setError(null);
    setAttempt(previous => previous + 1);
  }
  return { entry, error, refresh };
}

function EditExpense({ id, lang, parent, parents, onSaved, onBack, onReviewCurrent, isOwner }: {
  id: string; lang: Language; parent: Parent; parents: Parent[]; isOwner: boolean;
  onSaved: (expense: Expense) => void; onBack: () => void; onReviewCurrent: () => void;
}) {
  const t = copy[lang];
  const { entry, error } = useExpenseDetails(id);
  if (entry && !entry.voided) return <ExpenseForm lang={lang} parent={parent} parents={parents} isOwner={isOwner} expense={entry} onSaved={onSaved} onBack={onBack} onReviewCurrent={onReviewCurrent} />;
  const failure = entry?.voided ? "voided" : error;
  return <div className="page-card grid gap-3 p-5">
    {failure != null ? <p role="alert">{errorMessage(failure, lang)}</p> : <p role="status">{t.loading}</p>}
    <Button variant="outline" className="justify-self-start" onClick={onBack}>{t.cancel}</Button>
  </div>;
}

function ExpenseDetails({ id, lang, writeActions }: {
  id: string; lang: Language; writeActions?: { onEdit: () => void; onDeleted: () => void };
}) {
  const t = copy[lang];
  const { entry, error, refresh } = useExpenseDetails(id);
  const voidedHeading = useRef<HTMLHeadingElement>(null);
  const isVoided = !!entry?.voided;
  useEffect(() => {
    if (isVoided) voidedHeading.current?.focus();
  }, [isVoided]);
  if (error != null) return <p role="alert">{errorMessage(error, lang)}</p>;
  if (!entry) return <p role="status">{t.loading}</p>;
  const { payment, note, voided } = entry;
  const fields = [
    { label: t.category, value: <CategoryLabel category={entry.category} lang={lang} /> },
    { label: t.date, value: readableDate(payment.paidOn, lang) },
    { label: t.payer, value: parentName(payment.payer, lang) },
    { label: t.recorder, value: parentName(entry.recorder, lang) },
    { label: t.wallet, value: <><bdi>{payment.wallet?.name ?? t.walletUnlinkedExpense}</bdi>{payment.wallet?.includedInOpeningBalance && <span> · {t.walletHistorical}</span>}</> },
  ];
  return <section className="page-card p-5 sm:p-7" aria-labelledby="details-title">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
      <h1 id="details-title" className="text-3xl font-bold">{t.details}</h1>
      {writeActions && <div className="flex flex-wrap gap-2">
        {!voided && <Button variant="outline" onClick={writeActions.onEdit}><Pencil size={16} aria-hidden />{t.editExpense}</Button>}
        <DeleteExpenseAction expense={entry} lang={lang} onDeleted={writeActions.onDeleted} onRefresh={refresh} />
      </div>}
    </div>
    {voided && <section aria-labelledby="voided-title" className="mb-4 rounded-xl border border-destructive/30 bg-destructive-surface px-4 py-3">
      <h2 ref={voidedHeading} id="voided-title" tabIndex={-1} className="font-bold text-destructive">{t.voidedExpense}</h2>
      <dl className="mt-2 grid gap-1 text-sm">
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="font-semibold">{t.voidedBy}</dt><dd>{parentName(voided.voidedBy, lang)}</dd></div>
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="font-semibold">{t.voidedAt}</dt><dd><time dateTime={voided.voidedAt}>{readableDateTime(voided.voidedAt, lang)}</time></dd></div>
        <div className="mt-1 border-t border-destructive/20 pt-2"><dt className="font-semibold">{t.voidReason}</dt><dd dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{voided.reason}</dd></div>
      </dl>
    </section>}
    <dl className="money-entry grid gap-3">
      <div><dt className="text-sm font-semibold">{t.original}</dt><dd className="font-bold"><Amount value={payment.originalAmount} currency={payment.currency} className={payment.originalAmount.length > 11 ? "text-base" : "text-3xl"} /></dd></div>
      {payment.currency === "LBP" &&
        <div><dt className="text-sm">{t.usdEquivalent}</dt><dd><Amount value={payment.usdEquivalent} currency="USD" minimumFractionDigits={2} className="font-semibold" /></dd></div>
      }
    </dl>
    <dl className="mt-4 grid divide-y divide-border">
      {fields.map(field => <div key={field.label} className="flex justify-between gap-4 py-3"><dt className="text-sm text-muted-foreground">{field.label}</dt><dd className="text-end font-semibold">{field.value}</dd></div>)}
      {note && <div className="grid gap-1 py-3">
        <dt className="text-sm text-muted-foreground">{t.note}</dt>
        <dd dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note}</dd>
      </div>}
    </dl>
    <CorrectionHistory corrections={entry.corrections} lang={lang} />
  </section>;
}

export function App() {
  const [lang, setLang] = useState<Language>(() => localStorage.getItem("masroufna-language") === "ar" ? "ar" : "en");
  const [session, setSession] = useState<Session | null>(null);
  const [invitation, setInvitation] = useState(() => fragmentInvitation() ?? storedInvitation());
  const [acceptedInvitation, setAcceptedInvitation] = useState<InvitationKind | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [screen, setScreen] = useState<Screen>({ type: "month" });
  const [walletDetail, setWalletDetail] = useState<string | null>(null);
  const [adding, setAdding] = useState<AddTarget | null>(null);
  const addTrigger = useRef<HTMLElement | null>(null);
  const [month, setMonth] = useState(() => dateToday().slice(0, 7));
  const [historyVersion, setHistoryVersion] = useState(0);
  const t = copy[lang];
  const activeMemberId = session?.parent?.id;
  useEffect(() => { if (acceptedInvitation) setAcceptedInvitation(null); }, [acceptedInvitation]);

  function loadSession() {
    setError(null);
    return api.session().then(setSession, failure => setError(failureCode(failure)));
  }
  useEffect(() => {
    function captureInvitation() {
      const next = fragmentInvitation();
      if (!next) return;
      const url = new URL(window.location.href);
      clearStoredInvitation();
      sessionStorage.setItem(invitationStorage[next.kind], next.token);
      setInvitation(next);
      setSession(null);
      url.hash = "";
      window.history.replaceState(window.history.state, "", url);
    }
    captureInvitation();
    if (invitation === null && !onHostedLanding) void loadSession();
    window.addEventListener("hashchange", captureInvitation);
    return () => window.removeEventListener("hashchange", captureInvitation);
  }, []);
  useEffect(() => {
    function askForSignIn() {
      setSession(null);
      setError("sign-in");
      setScreen({ type: "month" });
      setAdding(null);
    }
    window.addEventListener(hostedSessionExpired, askForSignIn);
    return () => window.removeEventListener(hostedSessionExpired, askForSignIn);
  }, []);
  useEffect(() => {
    if (!activeMemberId || invitation) return;
    let pending: AbortController | undefined;

    function loseAccess(next: Session | null) {
      setSession(next);
      setError("workspace-access-lost");
      setScreen({ type: "month" });
      setAdding(null);
    }

    function refreshAccess() {
      pending?.abort();
      const check = new AbortController();
      pending = check;
      api.session(check.signal).then(next => {
        if (check.signal.aborted) return;
        if (!next.parent) {
          loseAccess(next);
          return;
        }
        setSession(current => current?.parent?.id === activeMemberId ? next : current);
        if (next.parent.id !== activeMemberId) {
          setScreen({ type: "month" });
          setAdding(null);
        } else if (!canManageExpenses(next.role)) {
          setAdding(null);
          setScreen(current => current.type === "edit" ? { ...current, type: "detail" } : current);
        }
        if (next.role !== "owner") {
          setScreen(current => current.type === "members" ? { type: "month" } :
            "backTo" in current && current.backTo === "members" ? { ...current, backTo: "month" } : current);
        }
      }, failure => {
        if (!check.signal.aborted && failureCode(failure) === "forbidden") loseAccess(null);
      });
    }

    window.addEventListener("focus", refreshAccess);
    window.addEventListener(workspaceAccessNeedsRefresh, refreshAccess);
    return () => {
      pending?.abort();
      window.removeEventListener("focus", refreshAccess);
      window.removeEventListener(workspaceAccessNeedsRefresh, refreshAccess);
    };
  }, [activeMemberId, invitation]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("masroufna-language", lang);
  }, [lang]);
  const toggle = () => setLang(lang === "en" ? "ar" : "en");
  const navigate = (type: Destination) => {
    setAdding(null);
    if (type !== "wallets") setWalletDetail(null);
    setScreen({ type });
  };
  const invalidateHistory = () => setHistoryVersion(version => version + 1);
  function reviewCurrentIncome() {
    setScreen(current => current.type === "edit" && current.transaction === "income" ? { ...current, type: "detail" } : current);
  }
  const openTransaction = (transaction: TransactionKind, id: string, backTo: Destination, type: "detail" | "edit" = "detail") => {
    setScreen({ type, transaction, id, backTo, version: 0 });
  };
  const showSavedTransaction = (transaction: TransactionKind, entry: { id: string }, backTo: Destination) => {
    setAdding(null);
    invalidateHistory();
    setScreen(current => ({ type: "detail", transaction, id: entry.id, backTo, version: "version" in current ? current.version + 1 : 1 }));
  };
  function openAdd(type: AddTarget, trigger: HTMLButtonElement) {
    addTrigger.current = trigger;
    setAdding(type);
  }
  function closeAdd() {
    setAdding(null);
    const trigger = addTrigger.current;
    requestAnimationFrame(() => { if (trigger?.isConnected && !document.querySelector("dialog[open]")) trigger.focus(); });
  }

  async function signIn(id: string) {
    try {
      setSession(await api.localSignIn(id));
      setMonth(dateToday().slice(0, 7));
      navigate("month");
      setError(null);
    }
    catch (failure) { setError(failureCode(failure)); }
  }
  async function signOut() {
    if (!localDemo) {
      const returnTo = new URL("/", window.location.origin);
      window.location.assign(`/cdn-cgi/access/logout?returnTo=${encodeURIComponent(returnTo.href)}`);
      return;
    }
    try {
      await api.signOut();
      setSession(null);
      navigate("month");
      await loadSession();
    }
    catch (failure) { setError(failureCode(failure)); }
  }

  function finishInvitation() {
    clearStoredInvitation();
    setInvitation(null);
    navigate("month");
  }

  function memberRemoved(id: string) {
    setSession(current => current?.parent ? { ...current, parents: current.parents.filter(member => member.id !== id) } : current);
    window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
  }

  if (invitation !== null) return <ActionFeedbackProvider lang={lang}><Invitation key={`${invitation.kind}:${invitation.token}`} kind={invitation.kind} token={invitation.token} lang={lang} toggle={toggle}
    onAccepted={membership => { setAcceptedInvitation(invitation.kind); finishInvitation(); setSession(membership); setError(null); }}
    onContinue={() => { finishInvitation(); void loadSession(); }}
    onExit={() => {
      finishInvitation();
      if (localDemo) void loadSession();
      else window.location.assign("/");
    }} /></ActionFeedbackProvider>;
  if (!session?.parent) return <Landing lang={lang} session={session} error={error} toggle={toggle} onSignIn={signIn} onSignOut={signOut} retry={loadSession} />;
  const destination = "backTo" in screen ? screen.backTo : screen.type;
  const canManage = canManageExpenses(session.role);
  const isOwner = session.role === "owner";
  const membershipScope = `${session.workspaceId}:${session.parent.id}`;
  const openAddExpense = canManage ? (event: MouseEvent<HTMLButtonElement>) => openAdd("expense", event.currentTarget) : undefined;
  const pageStyle = "transaction" in screen ? screen.transaction === "income" ? "income" : screen.transaction === "expense" ? null : "wallets" : isTransactionTab(screen.type) ? "transactions" : screen.type === "members" || screen.type === "settings" || screen.type === "wallets" || screen.type === "debts" || screen.type === "goals" ? screen.type : screen.type === "month" ? "home" : null;
  return <WorkspaceCategoriesProvider key={`${session.workspaceId}:${session.parent.id}`} refreshKey={`${screen.type}:${destination}:${adding ?? ""}:${historyVersion}`} canCreateCategory={isOwner}><div className="signed-in-shell min-h-dvh" data-destination={destination}><ActionFeedbackProvider lang={lang}
    initialSuccess={acceptedInvitation ? { title: acceptedInvitation === "pilot" ? t.pilotAccepted : t.workspaceInvitationAccepted, detail: <><bdi>{parentName(session.parent, lang)}</bdi> · {t.workspaceRoles[session.role]}</> } : undefined}>
    <WorkspaceInvitationProvider scope={membershipScope} lang={lang}>
    <AppNavigation lang={lang} workspaceId={session.workspaceId} current={destination} onNavigate={navigate} onAdd={canManage ? openAdd : undefined} addDisabled={screen.type === "edit"} isOwner={isOwner} />
    <div className="app-surface">
      <header className="app-header sticky top-0 z-20 border-b border-border bg-card">
        <div className="flex min-h-15 flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-10">
          <button onClick={() => navigate("month")} className="flex items-center gap-2 rounded-md font-bold text-primary lg:hidden">
            <img src={logo} alt="" width="32" height="32" className="rounded-md" />{t.app}
          </button>
          <div className="ms-auto flex items-center gap-2"><LanguageSwitch lang={lang} toggle={toggle} /><Button variant="ghost" onClick={signOut}>{t.signOut}</Button></div>
        </div>
      </header>
      <main className={pageStyle ? `${pageStyle}-page mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8` : "frame py-6 sm:py-9"}>
        {error != null && <p role="alert" className="mb-3 text-destructive">{errorMessage(error, lang)}</p>}
        {(destination === "month" || destination === "history" || destination === "transactions" || ("transaction" in screen && screen.transaction === "expense")) && <CatalogLoadError lang={lang} />}
        {screen.type === "detail" && screen.transaction === "expense" && <Button variant="ghost" className="mb-3" onClick={() => navigate(screen.backTo)}><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}</Button>}
        {screen.type === "month" && <MonthlyDashboard key={membershipScope} lang={lang} month={month} setMonth={setMonth}
          isOwner={isOwner} onOpenWallets={() => navigate("wallets")}
          onAdd={openAddExpense} onOpen={id => openTransaction("expense", id, "month")} />}
        {isTransactionTab(destination) && <div hidden={screen.type !== destination}>
          <TransactionsScreen key={session.workspaceId} tab={destination} lang={lang} version={historyVersion} canManage={canManage}
            onTabChange={navigate} onOpen={(type, id) => openTransaction(type, id, destination)} onEdit={(type, id) => openTransaction(type, id, destination, "edit")}
            onChanged={invalidateHistory} onAddIncome={event => openAdd("income", event.currentTarget)} />
        </div>}
        {destination === "members" && isOwner && <div hidden={screen.type !== "members"}><Members key={session.workspaceId} lang={lang} onMemberRemoved={memberRemoved} /></div>}
        {screen.type === "goals" && <SavingsGoalsScreen key={membershipScope} scope={membershipScope} lang={lang} isOwner={isOwner} canManage={canManage} onOpenWallets={() => navigate("wallets")} />}
        {screen.type === "debts" && <DebtsScreen key={membershipScope} lang={lang} canManage={canManage} />}
        {destination === "wallets" && <div hidden={screen.type !== "wallets"}><Suspense fallback={<p role="status">{t.loading}</p>}><WalletsScreen key={membershipScope} scope={membershipScope} lang={lang} isOwner={isOwner} canManage={canManage}
          visible={screen.type === "wallets"} version={historyVersion} onChanged={invalidateHistory}
          details={walletDetail} onDetails={setWalletDetail} onOpen={(type, id) => openTransaction(type, id, "wallets")}
          onEdit={(type, id) => openTransaction(type, id, "wallets", "edit")}
          onSavedAdjustment={entry => showSavedTransaction("adjustment", entry, "wallets")}
          onSavedTransfer={entry => showSavedTransaction(entry.exchange ? "exchange" : "transfer", entry, "wallets")} /></Suspense></div>}
        {"transaction" in screen && screen.transaction === "adjustment" &&
          <AdjustmentScreen key={`${membershipScope}:${screen.id}:${screen.version}`} id={screen.id} lang={lang} canManage={canManage} editing={screen.type === "edit"}
            onBack={() => navigate(screen.backTo)} onEdit={() => setScreen({ ...screen, type: "edit", fromDetail: true })}
            onCloseEdit={() => screen.fromDetail ? setScreen({ ...screen, type: "detail" }) : navigate(screen.backTo)}
            onSaved={entry => showSavedTransaction("adjustment", entry, screen.backTo)}
            onDeleted={() => { invalidateHistory(); navigate(screen.backTo); }} />}
        {"transaction" in screen && (screen.transaction === "transfer" || screen.transaction === "exchange") &&
          <TransferScreen key={`${membershipScope}:${screen.id}:${screen.version}`} id={screen.id} lang={lang} kind={screen.transaction} canManage={canManage} editing={screen.type === "edit"}
            onBack={() => navigate(screen.backTo)} onEdit={() => setScreen({ ...screen, type: "edit", fromDetail: true })}
            onCloseEdit={() => screen.fromDetail ? setScreen({ ...screen, type: "detail" }) : navigate(screen.backTo)}
            onSaved={entry => showSavedTransaction(entry.exchange ? "exchange" : "transfer", entry, screen.backTo)}
            onDeleted={() => { invalidateHistory(); navigate(screen.backTo); }} />}
        {screen.type === "settings" && <section className="grid gap-5 sm:gap-6" aria-labelledby="settings-title">
          <h1 id="settings-title" className="text-3xl font-bold sm:text-4xl">{t.settings}</h1>
          <WorkspaceExchangeRateSettings key={membershipScope} lang={lang} isOwner={isOwner} />
          {isOwner && <Suspense fallback={<p role="status">{t.loading}</p>}><CategoryCatalog key={session.workspaceId} lang={lang} /></Suspense>}
        </section>}
        {"transaction" in screen && screen.transaction === "income" && <IncomeDetailScreen key={`${screen.id}:${screen.type}:${screen.version}`} id={screen.id} lang={lang} canManage={canManage} isOwner={isOwner}
          startEditing={screen.type === "edit"} onBack={() => navigate(screen.backTo)} onSaved={entry => showSavedTransaction("income", entry, screen.backTo)}
          onRefreshHistory={invalidateHistory} onReviewCurrent={reviewCurrentIncome} onDeleted={() => { invalidateHistory(); navigate(screen.backTo); }} />}
        {screen.type === "edit" && screen.transaction === "expense" && canManage && <EditExpense key={screen.id} id={screen.id} lang={lang} parent={session.parent} parents={session.parents} isOwner={isOwner}
          onSaved={entry => showSavedTransaction("expense", entry, screen.backTo)}
          onReviewCurrent={() => { invalidateHistory(); openTransaction("expense", screen.id, screen.backTo); }}
          onBack={() => { invalidateHistory(); if (screen.fromDetail) openTransaction("expense", screen.id, screen.backTo); else navigate(screen.backTo); }} />}
        {screen.type === "detail" && screen.transaction === "expense" && <ExpenseDetails key={`${screen.id}:${screen.version}`} id={screen.id} lang={lang} writeActions={canManage ? {
          onDeleted: () => { invalidateHistory(); navigate(screen.backTo); },
          onEdit: () => setScreen({ ...screen, type: "edit", fromDetail: true }),
        } : undefined} />}
      </main>
      {adding === "choose" && canManage && <TransactionChooser lang={lang} onChoose={setAdding} onClose={closeAdd} />}
      {adding === "expense" && canManage && <ExpenseForm lang={lang} parent={session.parent} parents={session.parents} isOwner={isOwner}
        onSaved={entry => showSavedTransaction("expense", entry, destination)} onBack={closeAdd} />}
      {adding === "income" && canManage && <IncomeForm lang={lang} isOwner={isOwner} onSaved={entry => showSavedTransaction("income", entry, destination)} onClose={closeAdd} />}
    </div>
    </WorkspaceInvitationProvider>
  </ActionFeedbackProvider></div></WorkspaceCategoriesProvider>;
}
