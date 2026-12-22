import { RequestError } from "./request-error.ts";
import { activeMembershipFilter, loadWorkspaceSession, membershipSignInIdentity } from "./workspace-memberships.ts";

export const invitationNow = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
export const invitationExpired = `expires_at <= ${invitationNow}`;

export type InvitationState = {
  identity: string;
  expired: 0 | 1;
  withdrawnAt: number | null;
  acceptedMemberId: string | null;
};

export const invitationStateFields = `invited_identity AS identity, ${invitationExpired} AS expired,
  withdrawn_at AS withdrawnAt, accepted_member_id AS acceptedMemberId`;

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export function createInvitationToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function invitationHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return hex(new Uint8Array(digest));
}

export async function hashPresentedInvitationToken(input: unknown) {
  const token = input && typeof input === "object" && "token" in input ? input.token : null;
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) throw new RequestError("invite-invalid", 404);
  return invitationHash(token);
}

export function invitedMemberName(identity: string) {
  return identity.slice("access:".length).split("@")[0];
}

export async function resolveInvitationAcceptance(db: D1Database, identity: string, invite: InvitationState | null) {
  if (!invite) throw new RequestError("invite-invalid", 404);
  if (invite.identity !== identity) throw new RequestError("invite-wrong-account", 403);
  if (invite.acceptedMemberId) {
    const session = await loadWorkspaceSession(db, identity).catch(error => {
      if (error instanceof RequestError && error.code === "forbidden") throw new RequestError("invite-used", 410);
      throw error;
    });
    if (session.parent.id !== invite.acceptedMemberId) throw new RequestError("invite-used", 410);
    return session;
  }
  if (invite.withdrawnAt !== null) throw new RequestError("invite-withdrawn", 410);
  if (invite.expired) throw new RequestError("invite-expired", 410);
  throw new RequestError("already-in-workspace", 409);
}

export async function reviewInvitationAcceptance(db: D1Database, identity: string | null, input: unknown, kind: "pilot" | "workspace") {
  if (identity === null) throw new RequestError("sign-in", 401);
  const hash = await hashPresentedInvitationToken(input);
  const table = kind === "pilot" ? "pilot_invitations" : "workspace_invitations";
  const [invitations, memberships] = await db.batch([
    db.prepare(`SELECT ${invitationStateFields} FROM ${table} WHERE token_hash = ?`).bind(hash),
    db.prepare(`SELECT id FROM household_members WHERE ${membershipSignInIdentity} = ? AND ${activeMembershipFilter}`).bind(identity),
  ]);
  const invite = (invitations.results[0] as InvitationState | undefined) ?? null;
  if (invite && invite.identity === identity && !invite.acceptedMemberId && invite.withdrawnAt === null && !invite.expired && memberships.results.length === 0) {
    return { status: "pending" as const };
  }
  // The existing acceptance resolver checks identity, lifecycle and the current accepted Membership.
  return { status: "accepted" as const, membership: await resolveInvitationAcceptance(db, identity, invite) };
}
