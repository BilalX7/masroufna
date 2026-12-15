import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { UserCog } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import type { InvitedRole, WorkspaceMember } from "../shared/workspace-invitations.ts";
import { api, failureCode } from "./api.ts";
import { Button, Select } from "./components/ui.tsx";
import { copy, errorMessage, parentName } from "./copy.ts";

export function MemberAccessAction({ member, lang, onChanged, onRefresh }: {
  member: WorkspaceMember;
  lang: Language;
  onChanged: (updated: WorkspaceMember | null) => void;
  onRefresh: () => void;
}) {
  const t = copy[lang];
  const name = parentName(member, lang);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [role, setRole] = useState<InvitedRole>("viewer");
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const stale = error === "member-unavailable";

  useEffect(() => { if (confirmRemoval) cancel.current?.focus(); }, [confirmRemoval]);

  function open() {
    setRole(member.role === "editor" ? "editor" : "viewer");
    setConfirmRemoval(false);
    setError(null);
    dialog.current?.showModal();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || (!confirmRemoval && role === member.role)) return;
    setBusy(true);
    setError(null);
    try {
      let updated = null;
      if (confirmRemoval) await api.removeMember(member.id);
      else updated = await api.changeMemberRole(member.id, role);
      dialog.current?.close();
      onChanged(updated);
    } catch (failure) {
      setError(failureCode(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button variant="ghost" className="rounded-full text-primary" aria-haspopup="dialog"
      aria-label={`${t.manageMemberAccess} · ${name}`} onClick={open}>
      <UserCog size={17} strokeWidth={1.8} aria-hidden />{t.manageMemberAccess}
    </Button>
    <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-member${confirmRemoval ? ` ${id}-effect` : ""}`}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (stale) onRefresh(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-[1.75rem] border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45 sm:p-6">
      <h2 id={`${id}-title`} className="text-2xl font-bold">{confirmRemoval ? t.confirmRemoveMember : t.manageMemberAccess}</h2>
      <p id={`${id}-member`} className="mt-2 font-semibold [overflow-wrap:anywhere]"><bdi>{name}</bdi></p>
      {confirmRemoval && <p id={`${id}-effect`} className="mt-2 text-sm text-muted-foreground">{t.removeMemberEffect}</p>}
      <form className="mt-4 grid gap-4" onSubmit={save}>
        {!confirmRemoval && <div className="grid gap-1.5 text-sm font-medium">
          <label htmlFor={`${id}-role`}>{t.inviteRole}</label>
          <Select id={`${id}-role`} className="rounded-xl" value={role} disabled={busy || stale}
            onChange={event => setRole(event.target.value === "editor" ? "editor" : "viewer")}>
            <option value="editor">{t.workspaceRoles.editor}</option>
            <option value="viewer">{t.workspaceRoles.viewer}</option>
          </Select>
        </div>}
        {error != null && <p role="alert" className="rounded-xl bg-destructive-surface px-4 py-3 text-sm">{errorMessage(error, lang)}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!confirmRemoval && <Button variant="ghost" className="me-auto w-full justify-start rounded-full text-destructive sm:w-auto"
            disabled={busy || stale} onClick={() => { setConfirmRemoval(true); setError(null); }}>{t.removeMember}</Button>}
          <Button ref={cancel} autoFocus variant="outline" className="rounded-full" disabled={busy} onClick={() => dialog.current?.close()}>
            {t.cancel}
          </Button>
          {confirmRemoval ?
            <Button type="submit" variant="destructive" className="rounded-full" disabled={busy || stale}>{busy ? t.removingMember : t.removeMember}</Button> :
            <Button type="submit" className="rounded-full" disabled={busy || stale || role === member.role}>{busy ? t.savingMemberRole : t.saveMemberRole}</Button>}
        </div>
      </form>
    </dialog>
  </>;
}
