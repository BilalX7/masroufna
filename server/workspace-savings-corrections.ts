import { nativeMinorUnits } from "../shared/money.ts";
import { validateSavingsActivity, type SavingsActivityInput, type SavingsReleaseConflict } from "../shared/savings-goals.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { walletEarmarkAmounts } from "./savings-earmarks.ts";
import { walletMovementGuard, walletMovementValues } from "./wallet-balances.ts";
import { activityQuery, asActivity, type ActivityRow } from "./workspace-savings-activity.ts";
import { fundingWalletsQuery, walletSavingsCoverage, type FundingWallet } from "./workspace-savings-coverage.ts";
import { activeWorkspaceMember, assertSameMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";
import { requireGoalWriter } from "./workspace-savings-goals.ts";

export class ConflictingSavingsRelease extends RequestError {
  readonly release: SavingsReleaseConflict;

  constructor(release: SavingsReleaseConflict) {
    super("savings-release-conflict", 409);
    this.release = release;
  }
}

const change = (row: Pick<ActivityRow, "kind" | "amount">) =>
  (row.kind === "release" ? -1n : 1n) * nativeMinorUnits(row.amount);

function checkRunningEarmarks(history: ActivityRow[], current: ActivityRow, draft?: SavingsActivityInput & { walletName: string }) {
  const running = new Map<string, bigint>();
  const affected = new Set([current.walletId, draft?.walletId]);
  for (const row of history) {
    const entry = row.id !== current.id ? row : draft && { ...row, ...draft };
    if (!entry || !affected.has(entry.walletId)) continue;
    const amount = (running.get(entry.walletId) ?? 0n) + change(entry);
    if (amount < 0n) throw new ConflictingSavingsRelease({
      id: entry.id, wallet: { id: entry.walletId, name: entry.walletName }, amount: entry.amount,
      currency: entry.currency, recordedAt: entry.recordedAt,
    });
    running.set(entry.walletId, amount);
  }
}

function reviewedHistory(db: D1Database, actor: Membership, goalId: string) {
  return db.prepare(`${activityQuery} WHERE a.goal_id = ? AND g.workspace_id = ? AND EXISTS (${activeWorkspaceMember})
    ORDER BY a.rowid`).bind(goalId, actor.workspaceId, actor.workspaceId, actor.id);
}

function fundingGuard(wallet: FundingWallet) {
  return {
    sql: `AND EXISTS (SELECT 1 FROM wallets w JOIN workspaces ws ON ws.id = w.workspace_id
      WHERE w.id = ? AND w.workspace_id = g.workspace_id AND w.archived = 0 AND w.currency = g.currency
      AND ws.wallet_tracking_active = 1 AND w.revision = ? AND ${walletMovementGuard} AND ${walletEarmarkAmounts()} = ?)`,
    values: [wallet.id, wallet.revision, ...walletMovementValues(wallet), wallet.earmarked],
  };
}

export async function changeSavingsActivity(db: D1Database, identity: string | null, goalId: string, id: string, input: unknown, deleting: boolean) {
  const actor = await requireGoalWriter(db, identity);
  const parsed = deleting ? undefined : validateSavingsActivity(input);
  if (parsed?.error !== undefined) throw new RequestError(parsed.error);
  const draft = parsed?.value;

  for (let attempt = 0; attempt < 3; attempt++) {
    const [historyResult, walletsResult, deletedResult] = await db.batch([
      reviewedHistory(db, actor, goalId),
      fundingWalletsQuery(db, actor),
      db.prepare(`SELECT revision FROM deleted_savings_activity WHERE id = ? AND goal_id = ? AND workspace_id = ? AND deleted_by = ?`)
        .bind(id, goalId, actor.workspaceId, actor.id),
    ]);
    assertSameMembership(actor, await requireGoalWriter(db, identity));
    const history = historyResult.results as ActivityRow[];
    const current = history.find(row => row.id === id);
    if (!current) {
      const deleted = deletedResult.results[0] as { revision: number } | undefined;
      if (deleting && deleted) {
        requireReviewedRevision(input, deleted.revision);
        return { deleted: true as const };
      }
      throw new RequestError("not-found", 404);
    }
    const walletChanged = draft && draft.walletId !== current.walletId;
    const amountChanged = draft && draft.amount !== current.amount;
    if (draft && draft.currency !== current.currency) throw new RequestError("goal-currency-changed", 409);
    if (draft && !walletChanged && !amountChanged) {
      const entry = asActivity(current);
      // An immediate retry by the same Member can recognize its saved Correction.
      const previous = entry.corrections[0];
      const submittedRevision = (input as { revision?: number }).revision;
      if (submittedRevision === current.revision - 1 && previous?.correctedBy.id === actor.id) return entry;
      requireReviewedRevision(input, current.revision);
      return entry;
    }
    const revision = requireReviewedRevision(input, current.revision);
    const wallets = walletsResult.results as FundingWallet[];
    const destination = draft && wallets.find(wallet => wallet.id === draft.walletId && wallet.currency === current.currency);
    if (walletChanged && !destination) throw new RequestError("wallet-unavailable", 409);
    const walletName = walletChanged ? destination!.name : current.walletName;
    checkRunningEarmarks(history, current, draft && { ...draft, walletName });
    const deltas = new Map([[current.walletId, -change(current)]]);
    if (draft) deltas.set(draft.walletId, (deltas.get(draft.walletId) ?? 0n) + change({ ...current, amount: draft.amount }));

    const walletGuards = [];
    for (const [walletId, delta] of deltas) {
      if (delta <= 0n) continue;
      const wallet = wallets.find(wallet => wallet.id === walletId && wallet.currency === current.currency);
      if (!wallet) throw new RequestError("wallet-unavailable", 409);
      if (delta > walletSavingsCoverage(wallet).available) throw new RequestError("savings-activity-capacity", 409);
      walletGuards.push(fundingGuard(wallet));
    }
    // A changed release destination must still be active even when its earmark decreases.
    if (walletChanged && (deltas.get(draft.walletId) ?? 0n) <= 0n) {
      walletGuards.push(fundingGuard(destination!));
    }

    const reviewed = `FROM savings_activity a JOIN savings_goals g ON g.id = a.goal_id
      WHERE a.id = ? AND g.id = ? AND g.workspace_id = ? AND a.revision = ? AND g.activity_version = ?
      AND ${writerStillActive} ${walletGuards.map(guard => guard.sql).join(" ")}`;
    const values = [id, goalId, actor.workspaceId, revision, current.activityVersion, actor.workspaceId, actor.id,
      ...walletGuards.flatMap(guard => guard.values)];

    if (deleting) {
      const [receipt] = await db.batch([
        db.prepare(`INSERT INTO deleted_savings_activity (id, goal_id, workspace_id, revision, deleted_by)
          SELECT a.id, g.id, g.workspace_id, a.revision, ? ${reviewed} ON CONFLICT(id) DO NOTHING`).bind(actor.id, ...values),
        db.prepare("DELETE FROM savings_activity WHERE id = ? AND changes() = 1").bind(id),
      ]);
      if (receipt.meta.changes) return { deleted: true as const };
    } else if (draft) {
      const patchId = crypto.randomUUID();
      const correctedAt = new Date().toISOString();
      const previousValues = {
        ...(amountChanged && { amount: current.amount }),
        ...(walletChanged && { wallet: { id: current.walletId, name: current.walletName } }),
      };
      const [saved] = await db.batch([
        db.prepare(`INSERT INTO savings_activity_corrections (id, activity_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, a.id, a.revision + 1, ?, ?, ? ${reviewed}`)
          .bind(patchId, actor.id, correctedAt, JSON.stringify(previousValues), ...values),
        db.prepare(`UPDATE savings_activity SET amount = ?, wallet_id = ?, wallet_name = ?, revision = revision + 1
          WHERE id = (SELECT activity_id FROM savings_activity_corrections WHERE id = ?)`)
          .bind(draft.amount, draft.walletId, walletName, patchId),
      ]);
      if (saved.meta.changes) {
        const entry = asActivity(current);
        return { ...entry, amount: draft.amount, wallet: { id: draft.walletId, name: walletName }, revision: revision + 1,
          corrections: [{ id: patchId, correctedAt, correctedBy: { id: actor.id, name: actor.name, nameAr: actor.nameAr }, previousValues }, ...entry.corrections] };
      }
    }
  }

  assertSameMembership(actor, await requireGoalWriter(db, identity));
  throw new RequestError("conflict", 409);
}
