import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { UserCog } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import type { InvitedRole, WorkspaceMember, WorkspaceMembers } from "../../../shared/workspace-invitations.ts";
import { api, failureCode } from "../../lib/api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Button, Select } from "../../components/ui.tsx";
import { copy, errorMessage, parentName } from "../../i18n/copy.ts";

type AccessOperation = "role" | "remove";
type AccessFailure = { operation: AccessOperation; code: unknown };

function outcomeUncertain(code: unknown) {
  return !["member-role", "member-unavailable", "request", "forbidden", "sign-in"].includes(String(code));
}

export function MemberAccessAction({ member, lang, onChanged, readForReview, onReviewed }: {
  member: WorkspaceMember;
  lang: Language;
  onChanged: (updated: WorkspaceMember | null) => void;
  readForReview: (signal: AbortSignal) => Promise<WorkspaceMembers>;
  onReviewed: (roster: WorkspaceMembers) => void;
}) {
  const t = copy[lang];
  const name = parentName(member, lang);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const selectRole = useRef<HTMLSelectElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const active = useRef(true);
  const reviewRequest = useRef<AbortController | null>(null);
  const [role, setRole] = useState<InvitedRole>("viewer");
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [pending, setPending] = useState<AccessOperation | "review" | null>(null);
  const [failure, setFailure] = useState<AccessFailure | null>(null);
  const [errorOpen, setErrorOpen] = useState(false);
  const [reviewedRoster, setReviewedRoster] = useState<WorkspaceMembers | null>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [roleError, setRoleError] = useState(false);
  const { showSuccess } = useActionFeedback();
  const needsReview = failure !== null && (outcomeUncertain(failure.code) || failure.code === "member-unavailable");
  const reviewed = reviewedRoster ? reviewedRoster.members.find(current => current.id === member.id) ?? null : undefined;

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; reviewRequest.current?.abort(); };
  }, []);
  useEffect(() => { if (reviewed !== undefined) reviewHeading.current?.focus(); }, [reviewed]);

  function open() {
    if (!needsReview) {
      setRole(member.role === "editor" ? "editor" : "viewer");
      setRoleError(false);
    }
    setConfirmRemoval(false);
    setErrorOpen(needsReview);
    dialog.current?.showModal();
  }

  function closeManagement() {
    if (submitting.current) return;
    dialog.current?.close();
    setConfirmRemoval(false);
    setErrorOpen(false);
  }

  function cancelRemoval() {
    if (submitting.current) return;
    setConfirmRemoval(false);
    requestAnimationFrame(() => removeButton.current?.focus());
  }

  async function save(operation: AccessOperation) {
    if (submitting.current || needsReview || (operation === "role" && role === member.role)) return;
    submitting.current = true;
    setRoleError(false);
    setPending(operation);
    try {
      let updated: WorkspaceMember | null = null;
      if (operation === "remove") await api.removeMember(member.id);
      else updated = await api.changeMemberRole(member.id, role);
      if (!active.current) return;
      setConfirmRemoval(false);
      setFailure(null);
      dialog.current?.close();
      showSuccess({
        title: updated ? t.memberRoleSaved : t.memberRemoved,
        detail: <><bdi>{name}</bdi>{updated && ` · ${t.workspaceRoles[updated.role]}`}</>,
      });
      onChanged(updated);
    } catch (error) {
      if (!active.current) return;
      setConfirmRemoval(false);
      const code = failureCode(error);
      setRoleError(code === "member-role");
      setReviewedRoster(null);
      setReviewError(null);
      setFailure({ operation, code });
      setErrorOpen(true);
    } finally {
      submitting.current = false;
      if (active.current) setPending(null);
    }
  }

  async function review() {
    if (submitting.current) return;
    const controller = new AbortController();
    reviewRequest.current = controller;
    submitting.current = true;
    setPending("review");
    setReviewError(null);
    try {
      const roster = await readForReview(controller.signal);
      if (!controller.signal.aborted) setReviewedRoster(roster);
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(failureCode(error));
    } finally {
      submitting.current = false;
      if (active.current) setPending(null);
    }
  }

  function dismissError() {
    if (submitting.current) return;
    setErrorOpen(false);
    if (!needsReview || reviewed !== undefined) setFailure(null);
    if (reviewedRoster) {
      if (!reviewed || reviewed.role === "owner") closeManagement();
      onReviewed(reviewedRoster);
      setReviewedRoster(null);
    }
    setReviewError(null);
    requestAnimationFrame(() => {
      if (dialog.current?.open) (selectRole.current?.disabled ? submitButton.current : selectRole.current)?.focus();
    });
  }

  function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsReview) setErrorOpen(true);
    else void save("role");
  }

  const failureDescription = (code: unknown) => code === "forbidden" ? t.memberAccessOwnerOnly : code === "sign-in" ? t.memberAccessSignIn : errorMessage(code, lang);
  const unavailableAfterReview = reviewed === null || reviewed?.role === "owner";
  const failedRemoval = failure?.operation === "remove";
  const uncertainTitle = failedRemoval ? t.memberRemovalUncertain : t.memberRoleUncertain;
  const uncertainDetail = failedRemoval ? t.memberRemovalUncertainDetail : t.memberRoleUncertainDetail;

  return <>
    <Button variant="ghost" className="rounded-full text-primary" aria-haspopup="dialog"
      aria-label={`${t.manageMemberAccess} · ${name}`} onClick={open}>
      <UserCog size={17} strokeWidth={1.8} aria-hidden />{t.manageMemberAccess}
    </Button>
    <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-member`}
      onCancel={event => { if (submitting.current || confirmRemoval || errorOpen) event.preventDefault(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-[1.75rem] border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45 sm:p-6">
      <h2 id={`${id}-title`} className="text-2xl font-bold">{t.manageMemberAccess}</h2>
      <p id={`${id}-member`} className="mt-2 font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></p>
      <form className="mt-4 grid gap-4" onSubmit={submitRole}>
        <div className="grid gap-1.5 text-sm font-medium">
          <label htmlFor={`${id}-role`}>{t.inviteRole}</label>
          <Select ref={selectRole} id={`${id}-role`} className="rounded-xl" value={role} disabled={pending !== null || needsReview} aria-invalid={roleError || undefined}
            aria-describedby={roleError ? `${id}-role-error` : undefined}
            onChange={event => { setRole(event.target.value === "editor" ? "editor" : "viewer"); setRoleError(false); }}>
            <option value="editor">{t.workspaceRoles.editor}</option>
            <option value="viewer">{t.workspaceRoles.viewer}</option>
          </Select>
          {roleError && <p id={`${id}-role-error`} role="alert" className="text-sm text-destructive">{errorMessage("member-role", lang)}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button ref={removeButton} variant="ghost" className="me-auto w-full justify-start rounded-full text-destructive sm:w-auto"
            disabled={pending !== null || needsReview} onClick={() => setConfirmRemoval(true)}>{t.removeMember}</Button>
          <Button autoFocus variant="outline" className="rounded-full" disabled={pending !== null} onClick={closeManagement}>{t.cancel}</Button>
          <Button ref={submitButton} type="submit" className="rounded-full" disabled={pending !== null || (!needsReview && role === member.role)}>
            {pending === "role" ? t.savingMemberRole : needsReview ? t.reviewMembers : t.saveMemberRole}
          </Button>
        </div>
      </form>
    </dialog>
    {confirmRemoval && <ActionFeedbackDialog lang={lang} warning pending={pending !== null}
      title={t.confirmRemoveMember} description={t.removeMemberEffect} onDismiss={cancelRemoval} actions={<>
        <Button autoFocus variant="outline" disabled={pending !== null} onClick={cancelRemoval}>{t.cancel}</Button>
        <Button variant="destructive" disabled={pending !== null} onClick={() => void save("remove")}>{pending === "remove" ? t.removingMember : t.removeMember}</Button>
      </>}>
      <div className="mt-4 rounded-xl bg-muted p-3 text-start font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></div>
    </ActionFeedbackDialog>}
    {errorOpen && failure && <ActionFeedbackDialog lang={lang} pending={pending !== null}
      title={outcomeUncertain(failure.code) ? uncertainTitle : failedRemoval ? t.memberRemovalFailed : t.memberRoleFailed}
      description={outcomeUncertain(failure.code) ? uncertainDetail : failureDescription(failure.code)}
      onDismiss={dismissError} actions={<>
        <Button variant={needsReview && reviewed === undefined ? "outline" : "default"} disabled={pending !== null}
          onClick={dismissError}>{unavailableAfterReview ? t.returnToMembers : t.backToDraft}</Button>
        {needsReview && reviewed === undefined && <Button disabled={pending !== null} onClick={() => void review()}>{pending === "review" ? t.loading : t.reviewMembers}</Button>}
      </>}>
      <p className="mt-3 font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></p>
      {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{failureDescription(reviewError)}</p>}
      {reviewed !== undefined && <section className="mt-4 space-y-2 rounded-xl border border-border p-3 text-start">
        <h3 ref={reviewHeading} tabIndex={-1} className="font-semibold">{t.currentMemberAccess}</h3>
        <p className="text-sm text-muted-foreground">{reviewed ? t.workspaceRoles[reviewed.role] : t.memberNoLongerCurrent}</p>
      </section>}
    </ActionFeedbackDialog>}
  </>;
}
