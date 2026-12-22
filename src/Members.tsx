import { useEffect, useRef, useState, type FormEvent } from "react";
import { Copy, Mail, UserPlus, Users } from "lucide-react";
import type { Language, WorkspaceRole } from "../shared/expenses.ts";
import { workspaceFragment, type InvitedRole, type PendingWorkspaceInvitation, type WorkspaceMember, type WorkspaceMembers } from "../shared/workspace-invitations.ts";
import { api, failureCode, workspaceAccessNeedsRefresh } from "./api.ts";
import { Button, Input, Select } from "./components/ui.tsx";
import { copy, errorMessage, parentName, readableDateTime } from "./copy.ts";
import { MemberAccessAction } from "./MemberAccessAction.tsx";

function RoleBadge({ role, lang }: { role: WorkspaceRole; lang: Language }) {
  return <span className="members-role shrink-0 rounded-full px-2.5 py-1 text-xs font-medium" data-role={role}>{copy[lang].workspaceRoles[role]}</span>;
}

export function Members({ lang, onMemberRemoved }: { lang: Language; onMemberRemoved: (id: string) => void }) {
  const t = copy[lang];
  const [data, setData] = useState<WorkspaceMembers | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [createError, setCreateError] = useState<unknown>(null);
  const [withdrawError, setWithdrawError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitedRole>("viewer");
  const [created, setCreated] = useState<{ id: string; token: string } | null>(null);
  const [copyStatus, setCopyStatus] = useState<"copied" | "selected" | null>(null);
  const [withdrawn, setWithdrawn] = useState(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const pendingTitle = useRef<HTMLHeadingElement>(null);
  const membersTitle = useRef<HTMLHeadingElement>(null);
  const focusMembersAfterChange = useRef(false);
  const invitationsBeforeReview = useRef<PendingWorkspaceInvitation[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    api.members(controller.signal).then(next => {
      if (!controller.signal.aborted) setData(next);
    }, failure => {
      if (!controller.signal.aborted) setLoadError(failureCode(failure));
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => { if (created) linkInput.current?.focus(); }, [created]);
  useEffect(() => {
    if (!focusMembersAfterChange.current) return;
    focusMembersAfterChange.current = false;
    const frame = requestAnimationFrame(() => {
      if (!document.querySelector("dialog:modal")) membersTitle.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [data]);

  function refresh() {
    setLoadError(null);
    setAttempt(previous => previous + 1);
  }

  function memberChanged(id: string, updated: WorkspaceMember | null) {
    if (!updated || updated.role === "owner") focusMembersAfterChange.current = true;
    setData(current => current && {
      ...current,
      members: updated ?
        current.members.map(member => member.id === id ? updated : member) :
        current.members.filter(member => member.id !== id),
    });
    if (!updated) {
      onMemberRemoved(id);
    }
  }

  function membersReviewed(id: string, roster: WorkspaceMembers) {
    const removed = (data?.members ?? []).filter(member => !roster.members.some(current => current.id === member.id));
    for (const member of removed) onMemberRemoved(member.id);
    if (removed.length === 0) window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
    if (!roster.members.some(member => member.id === id && member.role !== "owner")) focusMembersAfterChange.current = true;
    const before = invitationsBeforeReview.current;
    setData(current => {
      if (!current) return current;
      // Reconcile the reviewed roster while retaining invitation writes completed locally since the read began.
      const added = current.invitations.filter(invitation => !before.some(previous => previous.id === invitation.id));
      const withdrawn = before.filter(invitation => !current.invitations.some(currentInvitation => currentInvitation.id === invitation.id));
      const invitations = [...added, ...roster.invitations.filter(invitation =>
        !added.some(newInvitation => newInvitation.id === invitation.id) && !withdrawn.some(oldInvitation => oldInvitation.id === invitation.id))];
      return { members: roster.members, invitations };
    });
  }

  function readForReview(signal: AbortSignal) {
    invitationsBeforeReview.current = data?.invitations ?? [];
    return api.members(signal);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("create");
    setCreateError(null);
    try {
      const { token, ...invitation } = await api.createWorkspaceInvitation(email, role);
      setCreated({ id: invitation.id, token });
      setCopyStatus(null);
      setData(current => current && { ...current, invitations: [invitation, ...current.invitations.filter(existing => existing.id !== invitation.id)] });
      setEmail("");
    } catch (failure) {
      setCreateError(failureCode(failure));
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    const input = linkInput.current;
    if (!input) return;
    try {
      await navigator.clipboard.writeText(input.value);
      setCopyStatus("copied");
    } catch {
      input.focus();
      input.select();
      setCopyStatus("selected");
    }
  }

  async function withdraw(id: string) {
    setBusy(id);
    setWithdrawError(null);
    setWithdrawn(false);
    try {
      await api.withdrawWorkspaceInvitation(id);
      setWithdrawn(true);
    } catch (failure) {
      const code = failureCode(failure);
      setWithdrawError(code);
      if (code !== "invite-not-pending") return;
      refresh();
    } finally {
      setBusy(null);
    }
    pendingTitle.current?.focus();
    if (created?.id === id) setCreated(null);
    setData(current => current && { ...current, invitations: current.invitations.filter(invitation => invitation.id !== id) });
  }

  return <>
    <h1 className="mb-6 text-3xl font-bold sm:mb-8 sm:text-4xl">{t.members}</h1>
    {loadError != null && <div className="page-card mb-4 grid justify-items-start gap-3 p-5">
      <p role="alert">{errorMessage(loadError, lang)}</p><Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button>
    </div>}
    {!data && loadError == null && <p role="status">{t.loading}</p>}
    {data && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] xl:gap-6">
      <section className="page-card members-card p-5 sm:p-6" aria-labelledby="invite-someone">
        <h2 id="invite-someone" className="mb-4 flex items-center gap-2 text-lg font-semibold"><UserPlus size={20} strokeWidth={1.8} aria-hidden />{t.inviteSomeone}</h2>
        <form className="grid gap-4" onSubmit={create}>
          <label className="grid gap-1.5 text-sm font-medium">
            {t.inviteEmail}
            <Input type="email" dir="ltr" className="rounded-xl text-start" autoComplete="email" value={email}
              maxLength={254} required disabled={busy !== null} onChange={event => setEmail(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            {t.inviteRole}
            <Select className="rounded-xl" value={role} disabled={busy !== null} onChange={event => setRole(event.target.value === "editor" ? "editor" : "viewer")}>
              <option value="viewer">{t.workspaceRoles.viewer}</option>
              <option value="editor">{t.workspaceRoles.editor}</option>
            </Select>
          </label>
          <Button type="submit" className="justify-self-start rounded-full" disabled={busy !== null}>
            <Mail size={17} strokeWidth={1.8} aria-hidden />{busy === "create" ? t.creatingInvitation : t.createInvitation}
          </Button>
        </form>
        {created && <div className="mt-5 grid gap-2 border-t border-border pt-4">
          <label className="grid gap-1.5 text-sm font-medium">
            {t.invitationLink}
            <Input ref={linkInput} className="min-w-0 rounded-xl text-sm" readOnly dir="ltr"
              value={`${window.location.origin}/#${workspaceFragment}=${created.token}`} onFocus={event => event.target.select()} />
          </label>
          <p className="text-sm text-muted-foreground">{t.shareInvitation}</p>
          <Button variant="outline" className="justify-self-start rounded-full" onClick={() => void copyLink()}><Copy size={16} strokeWidth={1.8} aria-hidden />{t.copyInvitation}</Button>
          <p role="status" className="text-sm text-primary">{copyStatus && (copyStatus === "copied" ? t.invitationCopied : t.selectInvitation)}</p>
        </div>}
        {createError != null && <p role="alert" className="mt-4 rounded-xl bg-destructive-surface px-4 py-3 text-sm">{errorMessage(createError, lang)}</p>}
      </section>
      <div className="grid min-w-0 gap-4 xl:gap-6">
        <section className="page-card members-card p-5 sm:p-6" aria-labelledby="current-members">
          <h2 id="current-members" ref={membersTitle} tabIndex={-1} className="mb-2 flex items-center gap-2 text-lg font-semibold"><Users size={20} strokeWidth={1.8} aria-hidden />{t.currentMembers}</h2>
          <ul className="divide-y divide-border">
            {data.members.map(member => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={member.id}>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <bdi className="min-w-0 font-medium [overflow-wrap:anywhere]">{parentName(member, lang)}</bdi>
                <RoleBadge role={member.role} lang={lang} />
              </div>
              {member.role !== "owner" && <MemberAccessAction member={member} lang={lang} readForReview={readForReview}
                onChanged={updated => memberChanged(member.id, updated)} onReviewed={roster => membersReviewed(member.id, roster)} />}
            </li>)}
          </ul>
        </section>
        <section className="page-card members-card p-5 sm:p-6" aria-labelledby="pending-invitations">
          <h2 id="pending-invitations" ref={pendingTitle} tabIndex={-1} className="text-lg font-semibold">{t.pendingInvitations}</h2>
          {data.invitations.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{t.noPendingInvitations}</p> :
            <ul className="mt-2 divide-y divide-border">
              {data.invitations.map(invitation => <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                <div className="grid min-w-0 gap-1">
                  <bdi className="font-medium [overflow-wrap:anywhere]">{invitation.email}</bdi>
                  <span className="text-xs text-muted-foreground">{t.invitationExpires} <time dir="ltr" className="money" dateTime={new Date(invitation.expiresAt).toISOString()}>
                    {readableDateTime(new Date(invitation.expiresAt).toISOString(), lang)}
                  </time></span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <RoleBadge role={invitation.role} lang={lang} />
                  <Button variant="ghost" className="rounded-full text-sm text-destructive" disabled={busy !== null}
                    aria-label={`${t.withdrawInvitation} ${invitation.email}`} onClick={() => void withdraw(invitation.id)}>
                    {busy === invitation.id ? t.withdrawingInvitation : t.withdrawInvitation}
                  </Button>
                </div>
              </li>)}
            </ul>}
          {withdrawn && <p role="status" className="mt-2 text-sm text-primary">{t.invitationWithdrawn}</p>}
          {withdrawError != null && <p role="alert" className="mt-3 rounded-xl bg-destructive-surface px-4 py-3 text-sm">{errorMessage(withdrawError, lang)}</p>}
        </section>
      </div>
    </div>}
  </>;
}
