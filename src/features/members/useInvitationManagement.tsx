import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { InvitationSubmissionReview, InvitedRole, PendingWorkspaceInvitation, WorkspaceMembers } from "../../../shared/workspace-invitations.ts";
import { api, failureCode } from "../../lib/api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { useWorkspaceInvitationState } from "./WorkspaceInvitationState.tsx";

type InvitationFailure =
  { kind: "create"; code: unknown } |
  { kind: "withdraw"; code: unknown; invitation: PendingWorkspaceInvitation } |
  { kind: "copy" };

function uncertainWrite(code: unknown) {
  return !["request", "forbidden", "sign-in", "invite-email", "invite-role", "invite-not-pending"].includes(String(code));
}

export function useInvitationManagement({ lang, invitations, linkAvailable, changeInvitations, reconcileRoster }: {
  lang: Language; invitations: PendingWorkspaceInvitation[]; linkAvailable: boolean;
  changeInvitations: (update: (current: PendingWorkspaceInvitation[]) => PendingWorkspaceInvitation[]) => void;
  reconcileRoster: (roster: WorkspaceMembers, before: PendingWorkspaceInvitation[]) => void;
}) {
  const t = copy[lang];
  const { showSuccess } = useActionFeedback();
  const { pendingCreation, created, rejectedCreation, startAttempt, discardAttempt, isCurrentAttempt, confirmCreation, rejectCreation, clearRejection, clearLink } = useWorkspaceInvitationState();
  const [email, setEmail] = useState(pendingCreation?.email ?? rejectedCreation?.attempt.email ?? "");
  const [role, setRole] = useState<InvitedRole>(pendingCreation?.role ?? rejectedCreation?.attempt.role ?? "viewer");
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<InvitationFailure | null>(null);
  const [fieldError, setFieldError] = useState<unknown>(null);
  const [confirm, setConfirm] = useState<PendingWorkspaceInvitation | null>(null);
  const [needsCreationReview, setNeedsCreationReview] = useState(pendingCreation !== null);
  const [creationReview, setCreationReview] = useState<InvitationSubmissionReview | null>(null);
  const [blockedWithdrawal, setBlockedWithdrawal] = useState<Extract<InvitationFailure, { kind: "withdraw" }> | null>(null);
  const [withdrawalReviewed, setWithdrawalReviewed] = useState<boolean | null>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const submitting = useRef(false);
  const active = useRef(true);
  const reviewRequest = useRef<AbortController | null>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const pendingTitle = useRef<HTMLHeadingElement>(null);
  const withdrawalTrigger = useRef<HTMLButtonElement | null>(null);
  const focusPending = useRef(false);
  const observedCreated = useRef(created?.id);
  const focusedLink = useRef<string | null>(null);
  const reviewReturn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; reviewRequest.current?.abort(); };
  }, []);
  useEffect(() => {
    if (created && created.id !== observedCreated.current) {
      const { token: _token, ...pending } = created;
      putInvitation(pending);
      setEmail("");
      setNeedsCreationReview(false);
      setCreationReview(null);
      setFailure(current => current?.kind === "create" ? null : current);
    }
    observedCreated.current = created?.id;
  }, [created]);
  useEffect(() => {
    if (!pendingCreation) setNeedsCreationReview(false);
    if (!rejectedCreation) return;
    const { attempt, code } = rejectedCreation;
    setEmail(attempt.email);
    setRole(attempt.role);
    setFieldError(code === "invite-email" || code === "invite-role" ? code : null);
    setCreationReview(null);
    setReviewError(null);
    setFailure({ kind: "create", code });
    clearRejection(attempt.submissionId);
  }, [pendingCreation, rejectedCreation]);
  useEffect(() => {
    if (!created || !linkAvailable || focusedLink.current === created.id) return;
    focusedLink.current = created.id;
    const frame = requestAnimationFrame(() => linkInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [created, linkAvailable]);
  useEffect(() => {
    if (busy === null && ((failure?.kind === "create" && creationReview) || (failure?.kind === "withdraw" && withdrawalReviewed !== null))) reviewReturn.current?.focus();
  }, [failure, creationReview, withdrawalReviewed, busy]);
  useEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    const frame = requestAnimationFrame(() => { if (!document.querySelector("dialog:modal")) pendingTitle.current?.focus(); });
    return () => cancelAnimationFrame(frame);
  }, [invitations]);

  function start(operation: string) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(operation);
    return true;
  }

  function finish() {
    submitting.current = false;
    if (active.current) setBusy(null);
  }

  function putInvitation(invitation: PendingWorkspaceInvitation) {
    changeInvitations(current => [invitation, ...current.filter(existing => existing.id !== invitation.id)]);
  }

  function clearAttempt() {
    if (pendingCreation) discardAttempt(pendingCreation.submissionId);
    setNeedsCreationReview(false);
    setCreationReview(null);
  }

  function removeInvitation(id: string, resolveAttempt = true) {
    changeInvitations(current => current.filter(invitation => invitation.id !== id));
    clearLink(id);
    if (resolveAttempt && creationReview?.status === "pending" && creationReview.invitation.id === id) clearAttempt();
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (needsCreationReview) {
      setCreationReview(null);
      setReviewError(null);
      setFailure({ kind: "create", code: "unavailable" });
      return;
    }
    if (!start("create")) return;
    setFieldError(null);
    const attempt = pendingCreation ?? { submissionId: crypto.randomUUID(), email, role };
    startAttempt(attempt);
    try {
      const invitation = await api.createWorkspaceInvitation(attempt.email, attempt.role, attempt.submissionId);
      confirmCreation(attempt.submissionId, invitation);
    } catch (error) {
      const code = failureCode(error);
      if (!isCurrentAttempt(attempt.submissionId)) return;
      const validationRejected = code === "invite-email" || code === "invite-role" || code === "request";
      const needsReview = uncertainWrite(code) || (pendingCreation !== null && !validationRejected);
      if (!needsReview) {
        rejectCreation(attempt.submissionId, code);
        return;
      }
      if (!active.current) return;
      setCreationReview(null);
      setReviewError(null);
      setNeedsCreationReview(needsReview);
      setFailure({ kind: "create", code });
    } finally { finish(); }
  }

  function selectLink() {
    requestAnimationFrame(() => {
      linkInput.current?.focus();
      linkInput.current?.select();
    });
  }

  async function copyLink() {
    if (!created || !linkInput.current || !start("copy")) return;
    try {
      await navigator.clipboard.writeText(linkInput.current.value);
      if (active.current) showSuccess({ title: t.invitationCopied, detail: <bdi>{created.email}</bdi> });
    } catch {
      if (active.current) setFailure({ kind: "copy" });
    } finally { finish(); }
  }

  function beginWithdrawal(invitation: PendingWorkspaceInvitation, trigger: HTMLButtonElement) {
    if (submitting.current) return;
    if (blockedWithdrawal) setFailure(blockedWithdrawal);
    else { withdrawalTrigger.current = trigger; setConfirm(invitation); }
  }

  function cancelWithdrawal() {
    if (submitting.current) return;
    setConfirm(null);
    requestAnimationFrame(() => withdrawalTrigger.current?.focus());
  }

  async function withdraw(invitation: PendingWorkspaceInvitation) {
    if (!start(invitation.id)) return;
    try {
      await api.withdrawWorkspaceInvitation(invitation.id);
      if (!active.current) return;
      setConfirm(null);
      focusPending.current = true;
      removeInvitation(invitation.id);
      showSuccess({ title: t.invitationWithdrawn, detail: <bdi>{invitation.email}</bdi> });
    } catch (error) {
      if (!active.current) return;
      const result = { kind: "withdraw" as const, code: failureCode(error), invitation };
      setConfirm(null);
      setWithdrawalReviewed(null);
      setReviewError(null);
      if (uncertainWrite(result.code) || result.code === "invite-not-pending") setBlockedWithdrawal(result);
      setFailure(result);
      if (result.code === "invite-not-pending") {
        // The server confirmed that the warning's invitation can no longer be used.
        removeInvitation(invitation.id);
        const controller = new AbortController();
        reviewRequest.current = controller;
        try { await reviewWithdrawal(invitation, controller.signal); }
        catch (readFailure) { if (!controller.signal.aborted) setReviewError(failureCode(readFailure)); }
      }
    } finally { finish(); }
  }

  async function reviewWithdrawal(invitation: PendingWorkspaceInvitation, signal: AbortSignal) {
    const roster = await api.members(signal);
    if (signal.aborted) return;
    const pending = roster.invitations.some(current => current.id === invitation.id);
    setWithdrawalReviewed(pending);
    reconcileRoster(roster, invitations);
    if (!pending) removeInvitation(invitation.id);
  }

  async function review() {
    if (!failure || failure.kind === "copy" || !start("review")) return;
    const controller = new AbortController();
    reviewRequest.current = controller;
    setReviewError(null);
    try {
      if (failure.kind === "create" && pendingCreation) {
        const result = await api.reviewInvitationSubmission(pendingCreation.submissionId, controller.signal);
        if (controller.signal.aborted || !isCurrentAttempt(pendingCreation.submissionId)) return;
        if (result.status === "pending" && (result.invitation.email !== pendingCreation.email.trim().toLowerCase() || result.invitation.role !== pendingCreation.role)) {
          throw new Error("Unconfirmed invitation review response");
        }
        const roster = await api.members(controller.signal);
        if (controller.signal.aborted || !isCurrentAttempt(pendingCreation.submissionId)) return;
        reconcileRoster(roster, invitations);
        if (result.status === "pending" && !roster.invitations.some(invitation => invitation.id === result.invitation.id)) {
          setCreationReview({ status: "unavailable", id: result.invitation.id });
        } else setCreationReview(result);
        if (result.status === "unavailable") removeInvitation(result.id, false);
      } else if (failure.kind === "withdraw") {
        await reviewWithdrawal(failure.invitation, controller.signal);
      }
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(failureCode(error));
    } finally { finish(); }
  }

  function dismissFailure() {
    if (submitting.current || !failure) return;
    setFailure(null);
    if (failure.kind === "copy") { selectLink(); return; }
    if (failure.kind === "create") {
      if (creationReview?.status === "missing") setNeedsCreationReview(false);
      else if (creationReview?.status === "unavailable") clearAttempt();
      requestAnimationFrame(() => (pendingCreation ? createButton.current : emailInput.current)?.focus());
    } else {
      if (withdrawalReviewed !== null) setBlockedWithdrawal(null);
      requestAnimationFrame(() => {
        if (withdrawalTrigger.current?.isConnected) withdrawalTrigger.current.focus();
        else pendingTitle.current?.focus();
      });
    }
    setReviewError(null);
  }

  const isCreateFailure = failure?.kind === "create";
  const isWithdrawFailure = failure?.kind === "withdraw";
  const needsReview = isCreateFailure ? needsCreationReview : isWithdrawFailure && blockedWithdrawal !== null;
  const reviewDone = isCreateFailure ? creationReview !== null : isWithdrawFailure && withdrawalReviewed !== null;
  const reviewDescription = isCreateFailure && creationReview ?
    creationReview.status === "pending" ? t.invitationReviewPending : creationReview.status === "missing" ? t.invitationReviewMissing : t.invitationReviewUnavailable :
    isWithdrawFailure && withdrawalReviewed !== null ? withdrawalReviewed ? t.invitationWithdrawReviewPending : errorMessage("invite-not-pending", lang) : null;
  const code = failure?.kind === "create" || failure?.kind === "withdraw" ? failure.code : null;
  const description = failure?.kind === "copy" ? t.invitationCopyFailedDetail : reviewDescription ??
    (uncertainWrite(code) ? isCreateFailure ? t.invitationCreateUncertainDetail : t.invitationWithdrawUncertainDetail :
      code === "forbidden" ? t.memberAccessOwnerOnly : errorMessage(code, lang));

  const feedback = <>
    {confirm && <ActionFeedbackDialog lang={lang} warning pending={busy !== null} title={t.confirmWithdrawInvitation}
      description={t.withdrawInvitationEffect} onDismiss={cancelWithdrawal} actions={<>
        <Button autoFocus variant="outline" disabled={busy !== null} onClick={cancelWithdrawal}>{t.cancel}</Button>
        <Button variant="destructive" disabled={busy !== null} onClick={() => void withdraw(confirm)}>{busy === confirm.id ? t.withdrawingInvitation : t.withdrawInvitation}</Button>
      </>}>
      <div className="mt-4 rounded-xl bg-muted p-3 text-start font-semibold [overflow-wrap:anywhere]"><bdi>{confirm.email}</bdi> · {t.workspaceRoles[confirm.role]}</div>
    </ActionFeedbackDialog>}
    {failure && <ActionFeedbackDialog lang={lang} pending={busy !== null}
      title={failure.kind === "copy" ? t.invitationCopyFailed : isCreateFailure ?
        uncertainWrite(code) ? t.invitationCreateUncertain : t.invitationCreateFailed :
        uncertainWrite(code) ? t.invitationWithdrawUncertain : t.invitationWithdrawFailed}
      description={description} onDismiss={dismissFailure} actions={<>
        <Button ref={reviewReturn} variant={needsReview && !reviewDone ? "outline" : "default"} disabled={busy !== null} onClick={dismissFailure}>
          {failure.kind === "copy" ? t.copyManually : isCreateFailure && !reviewDone ? t.backToDraft : t.invitationReturnToMembers}
        </Button>
        {needsReview && !reviewDone && <Button disabled={busy !== null} onClick={() => void review()}>{busy === "review" ? t.loading : t.reviewPendingInvitations}</Button>}
      </>}>
      {isCreateFailure && pendingCreation && <p className="mt-3 font-semibold [overflow-wrap:anywhere]"><bdi>{pendingCreation.email}</bdi> · {t.workspaceRoles[pendingCreation.role]}</p>}
      {isWithdrawFailure && <p className="mt-3 font-semibold [overflow-wrap:anywhere]"><bdi>{failure.invitation.email}</bdi></p>}
      {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionFeedbackDialog>}
  </>;

  return {
    email, role, created, busy, fieldError, needsCreationReview, creationReview, feedback,
    linkInput, emailInput, createButton, pendingTitle, create, copyLink, beginWithdrawal,
    setEmail: (value: string) => { setEmail(value); setFieldError(null); },
    setRole: (value: InvitedRole) => { setRole(value); setFieldError(null); },
  };
}
