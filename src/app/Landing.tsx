import { useState } from "react";
import { CircleUserRound } from "lucide-react";
import logo from "../../assets/brand/masroufna-logo.png";
import type { Language, Session } from "../../shared/expenses.ts";
import { Button } from "../components/ui.tsx";
import { copy, errorMessage, parentName } from "../i18n/copy.ts";
import { hostedSignInPath } from "./app-routes.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";

export function Landing({ localDemo, onHostedLanding, lang, session, error, toggle, onSignIn, onSignOut, retry }: {
  localDemo: boolean; onHostedLanding: boolean;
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
        {!localDemo && (onHostedLanding || error === "sign-in") && <Button className="landing-action min-h-12" onClick={() => window.location.assign(hostedSignInPath(new URL(window.location.href)))}>{t.signIn}</Button>}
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
