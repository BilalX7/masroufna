import { useState } from "react";
import { Mail } from "lucide-react";
import logo from "../assets/brand/masroufna-logo.png";
import { hostedAppPath, isHostedAppPath, type Language, type SignedInSession } from "../shared/expenses.ts";
import { pilotDemoAccounts } from "../shared/pilot-invitations.ts";
import { workspaceDemoAccounts } from "../shared/workspace-invitations.ts";
import { api, failureCode } from "./api.ts";
import { Button } from "./components/ui.tsx";
import { LanguageSwitch } from "./components/LanguageSwitch.tsx";
import { copy, errorMessage } from "./copy.ts";

const localDemo = import.meta.env.DEV;

export type InvitationKind = "pilot" | "workspace";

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
  const signedIn = error !== "sign-in" && (localDemo ? localSignedIn : isHostedAppPath(window.location.pathname));
  const wrongAccount = error === "invite-wrong-account";
  const existingWorkspace = error === "already-in-workspace";
  const canAccept = signedIn && (!error || error === "unavailable");

  async function chooseLocalAccount(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api.localSignIn(id);
      setLocalSignedIn(true);
    } catch (failure) { setError(failureCode(failure)); }
    finally { setBusy(false); }
  }

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const acceptInvitation = pilot ? api.acceptPilotInvitation : api.acceptWorkspaceInvitation;
      onAccepted(await acceptInvitation(token));
    }
    catch (failure) { setError(failureCode(failure)); }
    finally { setBusy(false); }
  }

  function switchAccount() {
    if (localDemo) {
      setLocalSignedIn(false);
      setError(null);
      return;
    }
    const home = new URL("/", window.location.origin);
    window.location.assign(`/cdn-cgi/access/logout?returnTo=${encodeURIComponent(home.href)}`);
  }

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
        {error != null && error !== "sign-in" && <p role="alert" className="mt-4 rounded-2xl bg-destructive-surface px-4 py-3 text-start text-sm">{errorMessage(error, lang)}</p>}
        <div className="mt-6 grid w-full max-w-xs gap-2">
          {!signedIn && (localDemo ? Object.entries(demoAccounts).map(([id, account]) =>
            <Button variant="outline" className={pilot ? "rounded-full" : "flex-col gap-0.5 rounded-full"} key={id} disabled={busy} onClick={() => void chooseLocalAccount(id)}>
              {account[lang]}{!pilot && <bdi className="text-xs font-normal text-muted-foreground">{account.email}</bdi>}
            </Button>
          ) : <Button className="min-h-11 rounded-full" onClick={() => window.location.assign(hostedAppPath)}>{t.signIn}</Button>)}
          {canAccept && <Button className="min-h-11 rounded-full" disabled={busy} onClick={() => void accept()}>{busy ? t.invitationAccepting : t.invitationAccept}</Button>}
          {existingWorkspace && <Button className="min-h-11 rounded-full" onClick={onContinue}>{t.invitationContinue}</Button>}
          {signedIn && (wrongAccount || localDemo && !error) && <Button variant="outline" className="min-h-11 rounded-full" disabled={busy} onClick={switchAccount}>{t.invitationSwitchAccount}</Button>}
          <Button variant="ghost" className="min-h-11 rounded-full" disabled={busy} onClick={onExit}>{t.invitationHome}</Button>
        </div>
      </section>
    </main>
  </div>;
}
