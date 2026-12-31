import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import logo from "../../assets/brand/masroufna-logo.png";
import { canManageExpenses, isHostedAppPath, type Language, type Session } from "../../shared/expenses.ts";
import { pilotFragment } from "../../shared/pilot-invitations.ts";
import { workspaceFragment } from "../../shared/workspace-invitations.ts";
import type { TransactionKind } from "../../shared/transactions.ts";
import { api, failureCode, hostedSessionExpired, workspaceAccessNeedsRefresh } from "../lib/api.ts";
import { copy, dateToday, errorMessage, parentName } from "../i18n/copy.ts";
import { Button } from "../components/ui.tsx";
import { AppNavigation, type AddTarget } from "./AppNavigation.tsx";
import { isTransactionTab, pagePaths, recordPath, routeOrigin, screenForPath, transactionDestination, transactionPath, type Destination, type RouteOrigin } from "./app-routes.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { ExpenseForm } from "../features/expenses/ExpenseForm.tsx";
import { MonthlyDashboard } from "../features/home/MonthlyDashboard.tsx";
import { EditExpense, ExpenseDetails } from "../features/expenses/ExpenseDetails.tsx";
import { Invitation, type InvitationKind } from "../features/members/Invitation.tsx";
import { Members } from "../features/members/Members.tsx";
import { WorkspaceInvitationProvider } from "../features/members/WorkspaceInvitationState.tsx";
import { WorkspaceCategoriesProvider, useWorkspaceCategories } from "../features/categories/WorkspaceCategories.tsx";
import { Landing } from "./Landing.tsx";
import { ActionFeedbackProvider } from "../components/ActionFeedback.tsx";
import { SavingsGoalsScreen } from "../features/goals/SavingsGoalsScreen.tsx";
import { DebtsScreen } from "../features/debts/DebtsScreen.tsx";
import { TransferScreen } from "../features/wallet-movements/TransferScreen.tsx";
import { IncomeDetailScreen } from "../features/income/IncomeScreen.tsx";
import { TransactionsScreen } from "../features/transactions/TransactionsScreen.tsx";
import { WorkspaceExchangeRateSettings } from "../features/exchange-rate/WorkspaceExchangeRateSettings.tsx";
import { AdjustmentScreen } from "../features/wallet-movements/AdjustmentScreen.tsx";
import { IncomeForm } from "../features/income/IncomeForm.tsx";
import { TransactionChooser } from "../features/transactions/TransactionChooser.tsx";

const WalletsScreen = lazy(() => import("../features/wallets/WalletsScreen.tsx").then(module => ({ default: module.WalletsScreen })));
const CategoryCatalog = lazy(() => import("../features/categories/CategoryCatalog.tsx").then(module => ({ default: module.CategoryCatalog })));

function CatalogLoadError({ lang }: { lang: Language }) {
  const { error, refresh } = useWorkspaceCategories();
  if (error == null) return null;
  return <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-soft p-3 text-sm text-destructive">
    <p role="alert">{errorMessage(error, lang)}</p><Button variant="outline" className="rounded-full" onClick={refresh}>{copy[lang].retry}</Button>
  </div>;
}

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

export function App() {
  const location = useLocation();
  const changeRoute = useNavigate();
  const activeLocation = useRef(location.key);
  useLayoutEffect(() => { activeLocation.current = location.key; }, [location.key]);
  const [lang, setLang] = useState<Language>(() => localStorage.getItem("masroufna-language") === "ar" ? "ar" : "en");
  const [session, setSession] = useState<Session | null>(null);
  const [invitation, setInvitation] = useState(() => fragmentInvitation() ?? storedInvitation());
  const [acceptedInvitation, setAcceptedInvitation] = useState<InvitationKind | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState<AddTarget | null>(null);
  const addTrigger = useRef<HTMLElement | null>(null);
  const [month, setMonth] = useState(() => dateToday().slice(0, 7));
  const [historyVersion, setHistoryVersion] = useState(0);
  const t = copy[lang];
  const activeMemberId = session?.parent?.id;
  const canManage = !!session?.parent && canManageExpenses(session.role);
  const isOwner = !!session?.parent && session.role === "owner";
  const requestedScreen = screenForPath(location.pathname);
  const screen = requestedScreen.type === "edit" && !canManage ? { ...requestedScreen, type: "detail" as const } : requestedScreen;
  const origin = routeOrigin(location.state);
  const destination = "transaction" in screen ? origin?.backTo ?? transactionDestination(screen.transaction) : screen.type === "not-found" ? "month" : screen.type;
  const recordId = "recordId" in screen ? screen.recordId : undefined;
  const walletDetail = destination === "wallets" ? "transaction" in screen ? origin?.walletId : recordId : undefined;
  const backPath = walletDetail && destination === "wallets" ? recordPath("wallets", walletDetail) : pagePaths[destination];
  useEffect(() => { if (acceptedInvitation) setAcceptedInvitation(null); }, [acceptedInvitation]);
  useEffect(() => { setAdding(null); }, [location.key]);
  useEffect(() => {
    if (!activeMemberId || invitation) return;
    if (location.pathname === "/" || (requestedScreen.type === "members" && !isOwner)) {
      changeRoute(pagePaths.month, { replace: true });
    } else if (requestedScreen.type === "edit" && !canManage) {
      changeRoute(transactionPath(requestedScreen.transaction, requestedScreen.id), { replace: true, state: origin });
    }
  }, [activeMemberId, invitation, isOwner, canManage, location.pathname, location.state, changeRoute]);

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
          changeRoute(pagePaths.month, { replace: true });
          setAdding(null);
        } else if (!canManageExpenses(next.role)) {
          setAdding(null);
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
  }, [activeMemberId, invitation, changeRoute]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("masroufna-language", lang);
  }, [lang]);
  const toggle = () => setLang(lang === "en" ? "ar" : "en");
  function navigate(type: Destination) {
    setAdding(null);
    if (location.pathname !== pagePaths[type]) changeRoute(pagePaths[type]);
  }

  const invalidateHistory = () => setHistoryVersion(version => version + 1);

  function openRecord(page: "wallets" | "goals" | "debts", id: string) {
    changeRoute(recordPath(page, id), { state: { backTo: page, previous: "page" } satisfies RouteOrigin });
  }

  function closeRecord(page: "wallets" | "goals" | "debts") {
    if (activeLocation.current !== location.key) return;
    if (origin?.backTo === page && origin.previous === "page") changeRoute(-1);
    else changeRoute(pagePaths[page], { replace: true });
  }

  function openTransaction(transaction: TransactionKind, id: string, backTo: Destination, type: "detail" | "edit" = "detail") {
    const previous = "transaction" in screen ? "detail" : "page";
    changeRoute(transactionPath(transaction, id, type), { state: { backTo, walletId: walletDetail, previous } satisfies RouteOrigin });
  }

  function closeTransaction() {
    if (activeLocation.current !== location.key || !("transaction" in screen)) return;
    if (origin) changeRoute(-1);
    else changeRoute(screen.type === "edit" ? transactionPath(screen.transaction, screen.id) : backPath, { replace: true });
  }

  function showCurrentTransaction() {
    if (activeLocation.current !== location.key || screen.type !== "edit" || !("transaction" in screen)) return;
    if (origin?.previous === "detail") changeRoute(-1);
    else changeRoute(transactionPath(screen.transaction, screen.id), { replace: true, state: origin });
  }

  function showSavedTransaction(transaction: TransactionKind, entry: { id: string }, backTo: Destination) {
    invalidateHistory();
    if (activeLocation.current !== location.key) return;
    setAdding(null);
    if (screen.type === "edit" && origin?.previous === "detail") {
      changeRoute(-1);
      return;
    }
    const state = "transaction" in screen ? origin : { backTo, walletId: walletDetail, previous: "page" };
    changeRoute(transactionPath(transaction, entry.id), { replace: "transaction" in screen, state });
  }

  function leaveDeletedTransaction() {
    invalidateHistory();
    if (activeLocation.current !== location.key) return;
    if (origin?.previous === "page") changeRoute(-1);
    else changeRoute(backPath, { replace: true });
  }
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
      if (!isHostedAppPath(location.pathname)) changeRoute(pagePaths.month, { replace: true });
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
      changeRoute(pagePaths.month, { replace: true });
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
  if (!session?.parent) return <Landing localDemo={localDemo} onHostedLanding={onHostedLanding} lang={lang} session={session} error={error} toggle={toggle} onSignIn={signIn} onSignOut={signOut} retry={loadSession} />;
  const membershipScope = `${session.workspaceId}:${session.parent.id}`;
  const openAddExpense = canManage ? (event: MouseEvent<HTMLButtonElement>) => openAdd("expense", event.currentTarget) : undefined;
  const pageStyle = "transaction" in screen ? screen.transaction === "income" ? "income" : screen.transaction === "expense" ? null : "wallets" : isTransactionTab(screen.type) ? "transactions" : screen.type === "members" || screen.type === "settings" || screen.type === "wallets" || screen.type === "debts" || screen.type === "goals" ? screen.type : screen.type === "month" ? "home" : null;
  return <WorkspaceCategoriesProvider key={`${session.workspaceId}:${session.parent.id}`} refreshKey={`${screen.type}:${destination}:${adding ?? ""}:${historyVersion}`} canCreateCategory={isOwner}><div className="signed-in-shell min-h-dvh" data-destination={destination}><ActionFeedbackProvider lang={lang}
    initialSuccess={acceptedInvitation ? { title: acceptedInvitation === "pilot" ? t.pilotAccepted : t.workspaceInvitationAccepted, detail: <><bdi>{parentName(session.parent, lang)}</bdi> · {t.workspaceRoles[session.role]}</> } : undefined}>
    <WorkspaceInvitationProvider scope={membershipScope} lang={lang}>
    <AppNavigation lang={lang} workspaceId={session.workspaceId} current={destination} onAdd={canManage ? openAdd : undefined} addDisabled={screen.type === "edit"} isOwner={isOwner} />
    <div className="app-surface">
      <header className="app-header sticky top-0 z-20 border-b border-border bg-card">
        <div className="flex min-h-15 flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-10">
          <Link to={pagePaths.month} className="flex items-center gap-2 rounded-md font-bold text-primary lg:hidden">
            <img src={logo} alt="" width="32" height="32" className="rounded-md" />{t.app}
          </Link>
          <div className="ms-auto flex items-center gap-2"><LanguageSwitch lang={lang} toggle={toggle} /><Button variant="ghost" onClick={signOut}>{t.signOut}</Button></div>
        </div>
      </header>
      <main className={pageStyle ? `${pageStyle}-page mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8` : "frame py-6 sm:py-9"}>
        {error != null && <p role="alert" className="mb-3 text-destructive">{errorMessage(error, lang)}</p>}
        {screen.type === "not-found" && <section className="page-card grid justify-items-start gap-3 p-5">
          <h1 className="text-2xl font-bold">{t.pageNotFound}</h1>
          <Link className="font-semibold text-primary underline" to={pagePaths.month} replace>{t.home}</Link>
        </section>}
        {(destination === "month" || destination === "history" || destination === "transactions" || ("transaction" in screen && screen.transaction === "expense")) && <CatalogLoadError lang={lang} />}
        {screen.type === "detail" && screen.transaction === "expense" && <Button variant="ghost" className="mb-3" onClick={closeTransaction}><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}</Button>}
        {screen.type === "month" && <MonthlyDashboard key={membershipScope} lang={lang} month={month} setMonth={setMonth}
          isOwner={isOwner} onOpenWallets={() => navigate("wallets")}
          onAdd={openAddExpense} onOpen={id => openTransaction("expense", id, "month")} />}
        {isTransactionTab(destination) && <div hidden={screen.type !== destination}>
          <TransactionsScreen key={session.workspaceId} tab={destination} lang={lang} version={historyVersion} canManage={canManage}
            onTabChange={navigate} onOpen={(type, id) => openTransaction(type, id, destination)} onEdit={(type, id) => openTransaction(type, id, destination, "edit")}
            onChanged={invalidateHistory} onAddIncome={event => openAdd("income", event.currentTarget)} />
        </div>}
        {destination === "members" && isOwner && <div hidden={screen.type !== "members"}><Members key={session.workspaceId} lang={lang} onMemberRemoved={memberRemoved} /></div>}
        {screen.type === "goals" && <SavingsGoalsScreen key={membershipScope} scope={membershipScope} lang={lang} isOwner={isOwner} canManage={canManage}
          activityId={recordId} onOpenActivity={id => openRecord("goals", id)} onCloseActivity={() => closeRecord("goals")} onOpenWallets={() => navigate("wallets")} />}
        {screen.type === "debts" && <DebtsScreen key={membershipScope} lang={lang} canManage={canManage}
          selectedId={recordId} onOpenDebt={id => openRecord("debts", id)} onCloseDebt={() => closeRecord("debts")} />}
        {destination === "wallets" && <div hidden={screen.type !== "wallets"}><Suspense fallback={<p role="status">{t.loading}</p>}><WalletsScreen key={membershipScope} scope={membershipScope} lang={lang} isOwner={isOwner} canManage={canManage}
          visible={screen.type === "wallets"} version={historyVersion} onChanged={invalidateHistory}
          details={walletDetail ?? null} onDetails={id => id ? openRecord("wallets", id) : closeRecord("wallets")} onOpen={(type, id) => openTransaction(type, id, "wallets")}
          onEdit={(type, id) => openTransaction(type, id, "wallets", "edit")}
          onSavedAdjustment={entry => showSavedTransaction("adjustment", entry, "wallets")}
          onSavedTransfer={entry => showSavedTransaction(entry.exchange ? "exchange" : "transfer", entry, "wallets")} /></Suspense></div>}
        {"transaction" in screen && screen.transaction === "adjustment" &&
          <AdjustmentScreen key={`${membershipScope}:${screen.id}:${historyVersion}`} id={screen.id} lang={lang} canManage={canManage} editing={screen.type === "edit"}
            onBack={closeTransaction} onEdit={() => openTransaction(screen.transaction, screen.id, destination, "edit")}
            onCloseEdit={closeTransaction}
            onSaved={entry => showSavedTransaction("adjustment", entry, destination)}
            onDeleted={leaveDeletedTransaction} />}
        {"transaction" in screen && (screen.transaction === "transfer" || screen.transaction === "exchange") &&
          <TransferScreen key={`${membershipScope}:${screen.id}:${historyVersion}`} id={screen.id} lang={lang} kind={screen.transaction} canManage={canManage} editing={screen.type === "edit"}
            onBack={closeTransaction} onEdit={() => openTransaction(screen.transaction, screen.id, destination, "edit")}
            onCloseEdit={closeTransaction}
            onSaved={entry => showSavedTransaction(entry.exchange ? "exchange" : "transfer", entry, destination)}
            onDeleted={leaveDeletedTransaction} />}
        {screen.type === "settings" && <section className="grid gap-5 sm:gap-6" aria-labelledby="settings-title">
          <h1 id="settings-title" className="text-3xl font-bold sm:text-4xl">{t.settings}</h1>
          <WorkspaceExchangeRateSettings key={membershipScope} lang={lang} isOwner={isOwner} />
          {isOwner && <Suspense fallback={<p role="status">{t.loading}</p>}><CategoryCatalog key={session.workspaceId} lang={lang} /></Suspense>}
        </section>}
        {"transaction" in screen && screen.transaction === "income" && <IncomeDetailScreen key={`${screen.id}:${screen.type}:${historyVersion}`} id={screen.id} lang={lang} canManage={canManage} isOwner={isOwner}
          startEditing={screen.type === "edit"} onBack={closeTransaction} onSaved={entry => showSavedTransaction("income", entry, destination)}
          onRefreshHistory={invalidateHistory} onReviewCurrent={showCurrentTransaction} onDeleted={leaveDeletedTransaction} />}
        {screen.type === "edit" && screen.transaction === "expense" && canManage && <EditExpense key={screen.id} id={screen.id} lang={lang} parent={session.parent} parents={session.parents} isOwner={isOwner}
          onSaved={entry => showSavedTransaction("expense", entry, destination)}
          onReviewCurrent={() => { invalidateHistory(); showCurrentTransaction(); }}
          onBack={closeTransaction} />}
        {screen.type === "detail" && screen.transaction === "expense" && <ExpenseDetails key={`${screen.id}:${historyVersion}`} id={screen.id} lang={lang} writeActions={canManage ? {
          onDeleted: leaveDeletedTransaction,
          onEdit: () => openTransaction("expense", screen.id, destination, "edit"),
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
