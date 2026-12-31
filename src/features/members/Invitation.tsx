import { useEffect, useRef, useState } from "react";
import { Mail } from "lucide-react";
import logo from "../../../assets/brand/masroufna-logo.png";
import { hostedAppPath, isHostedAppPath, type Language, type SignedInSession } from "../../../shared/expenses.ts";
import { pilotDemoAccounts, type InvitationAcceptanceReview } from "../../../shared/pilot-invitations.ts";
import { workspaceDemoAccounts } from "../../../shared/workspace-invitations.ts";
import { api, failureCode } from "../../lib/api.ts";
import { ActionFeedbackDialog } from "../../components/ActionFeedback.tsx";
import { Button } from "../../components/ui.tsx";
import { LanguageSwitch } from "../../app/LanguageSwitch.tsx";
import { copy, errorMessage, parentName } from "../../i18n/copy.ts";

const localDemo = import.meta.env.DEV;

export type InvitationKind = "pilot" | "workspace";

function uncertainAcceptance(code: unknown) {
  return !["sign-in", "forbidden", "request", "invite-invalid", "invite-wrong-account", "invite-expired",
    "invite-withdrawn", "invite-used", "already-in-workspace"].includes(String(code));
}

export function Invitation({ kind, token, lang, toggle, onAccepted, onContinue, onExit }: {
  kind: InvitationKind;
  token: string;
  lang: Language;
  toggle: () => void;
  onAccepted: (session: SignedInSession) => void;
  onContinue: () => void;
  onExit: () => void;
}) {
  const t = copy[lang];
  const pilot = kind === "pilot";
  const demoAccounts = pilot ? pilotDemoAccounts : { ...workspaceDemoAccounts, ...pilotDemoAccounts };
  const [localSignedIn, setLocalSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [accountFailure, setAccountFailure] = useState(false);
  const [errorOpen, setErrorOpen] = useState(false);
  const [review, setReview] = useState<InvitationAcceptanceReview | null>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const submitting = useRef(false);
  const active = useRef(true);
  const reviewRequest = useRef<AbortController | null>(null);
  const acceptButton = useRef<HTMLButtonElement>(null);
  const switchButton = useRef<HTMLButtonElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const homeButton = useRef<HTMLButtonElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const signInButton = useRef<HTMLButtonElement>(null);
  const reviewAction = useRef<HTMLButtonElement>(null);
  const signedIn = error !== "sign-in" && (localDemo ? localSignedIn : isHostedAppPath(window.location.pathname));
  const wrongAccount = error === "invite-wrong-account";
  const existingWorkspace = error === "already-in-workspace";
  const uncertain = error !== null && !accountFailure && uncertainAcceptance(error);
  const canAccept = signedIn && (error === null || uncertain);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; reviewRequest.current?.abort(); };
  }, []);
  useEffect(() => {
    if (review && !busy && errorOpen) reviewAction.current?.focus();
  }, [review, busy, errorOpen]);

  function start() {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    return true;
  }

  function finish() {
    submitting.current = false;
    if (active.current) setBusy(false);
  }

  function fail(code: unknown, account = false) {
    setAccountFailure(account);
    setError(code);
    setReview(null);
    setReviewError(null);
    setErrorOpen(true);
  }

  async function chooseLocalAccount(id: string) {
    if (!start()) return;
    setError(null);
    try {
      await api.localSignIn(id);
      if (active.current) {
        setLocalSignedIn(true);
        requestAnimationFrame(() => acceptButton.current?.focus());
      }
    } catch (failure) { if (active.current) fail(failureCode(failure), true); }
    finally { finish(); }
  }

  async function accept() {
    if (uncertain) { setErrorOpen(true); return; }
    if (!start()) return;
    setError(null);
    try {
      const acceptInvitation = pilot ? api.acceptPilotInvitation : api.acceptWorkspaceInvitation;
      const membership = await acceptInvitation(token);
      if (active.current) onAccepted(membership);
    } catch (failure) { if (active.current) fail(failureCode(failure)); }
    finally { finish(); }
  }

  async function reviewAcceptance(enter = false) {
    if (!start()) return;
    const controller = new AbortController();
    reviewRequest.current = controller;
    setReviewError(null);
    try {
      const read = pilot ? api.reviewPilotInvitation : api.reviewWorkspaceInvitation;
      const result = await read(token, controller.signal);
      if (active.current && !controller.signal.aborted) {
        if (enter && result.status === "accepted") onAccepted(result.session);
        else setReview(result);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      const code = failureCode(failure);
      if (uncertainAcceptance(code)) setReviewError(code);
      else fail(code);
    } finally { finish(); }
  }

  function dismissError() {
    if (submitting.current) return;
    setErrorOpen(false);
    if (review?.status === "pending" || accountFailure) {
      setError(null);
      setReview(null);
    }
    requestAnimationFrame(() => (acceptButton.current ?? switchButton.current ?? continueButton.current ?? accountButton.current ?? signInButton.current ?? homeButton.current)?.focus());
  }

  function switchAccount() {
    if (localDemo) {
      setLocalSignedIn(false);
      setError(null);
      setErrorOpen(false);
      setReview(null);
      requestAnimationFrame(() => accountButton.current?.focus());
      return;
    }
    const home = new URL("/", window.location.origin);
    window.location.assign(`/cdn-cgi/access/logout?returnTo=${encodeURIComponent(home.href)}`);
  }

  const description = review?.status === "pending" ? t.invitationStillPending : review?.status === "accepted" ? t.invitationAcceptedAlready :
    uncertain ? t.invitationAcceptUncertainDetail : error === "sign-in" ? t.invitationSignInAgain : errorMessage(error, lang);

  return <div className="invitation min-h-dvh bg-background">
    <header className="app-header border-b border-border bg-card">
      <div className="mx-auto flex min-h-15 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        <span className="flex items-center gap-2 font-bold text-primary">
          <img src={logo} alt="" width="32" height="32" className="rounded-md" />{t.app}
        </span>
        <LanguageSwitch lang={lang} toggle={toggle} />
      </div>
    </header>
    <main className="invitation-page mx-auto max-w-xl px-4 py-6 sm:px-6 sm:py-12">
      <section aria-labelledby="invitation-title" className="page-card grid justify-items-center px-5 py-10 text-center shadow-sm sm:px-8 sm:py-14">
        <span className="invitation-icon mb-5 grid size-20 place-items-center rounded-[1.75rem]"><Mail size={32} strokeWidth={1.8} aria-hidden /></span>
        <h1 id="invitation-title" className="text-3xl font-bold">{pilot ? t.pilotTitle : t.workspaceInviteTitle}</h1>
        {(!signedIn || canAccept) && <p className="mt-2 max-w-sm text-muted-foreground">
          {pilot ? (signedIn ? t.pilotReady : t.pilotSignIn) : (signedIn ? t.workspaceInviteReady : t.workspaceInviteSignIn)}
        </p>}
        {error !== null && !errorOpen && <p className="mt-4 text-sm text-muted-foreground">{description}</p>}
        <div className="mt-6 grid w-full max-w-xs gap-2">
          {!signedIn && (localDemo ? Object.entries(demoAccounts).map(([id, account], index) =>
            <Button ref={index === 0 ? accountButton : undefined} variant="outline" className={pilot ? "rounded-full" : "flex-col gap-0.5 rounded-full"} key={id} disabled={busy} onClick={() => void chooseLocalAccount(id)}>
              {account[lang]}{!pilot && <bdi className="text-xs font-normal text-muted-foreground">{account.email}</bdi>}
            </Button>
          ) : <Button ref={signInButton} className="min-h-11 rounded-full" onClick={() => window.location.assign(hostedAppPath)}>{t.signIn}</Button>)}
          {canAccept && <Button ref={acceptButton} className="min-h-11 rounded-full" disabled={busy} onClick={() => void accept()}>
            {busy ? t.invitationAccepting : uncertain ? t.reviewInvitation : t.invitationAccept}
          </Button>}
          {existingWorkspace && <Button ref={continueButton} className="min-h-11 rounded-full" onClick={onContinue}>{t.invitationContinue}</Button>}
          {signedIn && (wrongAccount || localDemo && !error) && <Button ref={switchButton} variant="outline" className="min-h-11 rounded-full" disabled={busy} onClick={switchAccount}>{t.invitationSwitchAccount}</Button>}
          <Button ref={homeButton} variant="ghost" className="min-h-11 rounded-full" disabled={busy} onClick={onExit}>{t.invitationHome}</Button>
        </div>
      </section>
    </main>
    {errorOpen && error !== null && <ActionFeedbackDialog lang={lang} pending={busy} resolved={review?.status === "accepted"}
      title={review?.status === "accepted" ? t.reviewInvitation : accountFailure ? t.invitationAccountFailed : uncertain ? t.invitationAcceptUncertain : t.invitationAcceptFailed}
      description={description} onDismiss={dismissError} actions={<>
        <Button ref={review?.status === "pending" ? reviewAction : undefined} variant={wrongAccount || existingWorkspace || (uncertain && review?.status !== "pending") ? "outline" : "default"} disabled={busy} onClick={dismissError}>{t.back}</Button>
        {wrongAccount && <Button onClick={switchAccount}>{t.invitationSwitchAccount}</Button>}
        {existingWorkspace && <Button onClick={onContinue}>{t.invitationContinue}</Button>}
        {uncertain && !review && <Button disabled={busy} onClick={() => void reviewAcceptance()}>{busy ? t.loading : t.reviewInvitation}</Button>}
        {review?.status === "accepted" && <Button ref={reviewAction} disabled={busy} onClick={() => void reviewAcceptance(true)}>{busy ? t.loading : t.invitationContinue}</Button>}
      </>}>
      {review?.status === "accepted" && <p className="mt-3 font-semibold [overflow-wrap:anywhere]"><bdi>{parentName(review.session.parent, lang)}</bdi> · {t.workspaceRoles[review.session.role]}</p>}
      {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionFeedbackDialog>}
  </div>;
}
