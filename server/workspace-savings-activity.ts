import { formatNativeMinorUnits, nativeMinorUnits } from "../shared/money.ts";
import { validateSavingsActivity, type SavingsActivity, type SavingsActivityKind, type SavingsActivityEntry, type SavingsContributionReview, type SavingsEarmark } from "../shared/savings-goals.ts";
import type { Currency } from "../shared/expenses.ts";
import { RequestError } from "./request-error.ts";
import { netSavedAmount, walletEarmarkAmounts } from "./savings-earmarks.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { walletFromRow, walletMovementGuard, walletMovementValues, walletProjection, type WalletRow } from "./wallet-balances.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";
import { requireGoalWriter } from "./workspace-savings-goals.ts";

type FundingWallet = WalletRow & { earmarked: string };
type ReleaseWallet = Pick<FundingWallet, "currency" | "earmarked">;
type ActivityRow = {
  id: string; goalId: string; amount: string; kind: SavingsActivityKind; currency: Currency; recordedAt: string; walletId: string; walletName: string;
  recorderId: string; recorderName: string; recorderNameAr: string;
};
const activityQuery = `SELECT a.id, a.goal_id AS goalId, a.amount, a.kind, g.currency, a.recorded_at AS recordedAt, a.wallet_id AS walletId, a.wallet_name AS walletName,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM savings_activity a JOIN household_members m ON m.id = a.recorded_by JOIN savings_goals g ON g.id = a.goal_id`;

function asEntry(row: ActivityRow): SavingsActivityEntry {
  return {
    id: row.id, amount: row.amount, currency: row.currency, recordedAt: row.recordedAt,
    wallet: { id: row.walletId, name: row.walletName },
    recordedBy: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr },
  };
}

function contributionCapacity(wallet: FundingWallet) {
  const balance = nativeMinorUnits(walletFromRow(wallet).balance);
  const earmarked = nativeMinorUnits(netSavedAmount(wallet.earmarked));
  return balance > earmarked ? balance - earmarked : 0n;
}

function goalCurrency(db: D1Database, actor: Membership, goalId: string) {
  return db.prepare(`SELECT currency FROM savings_goals WHERE workspace_id = ? AND id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(actor.workspaceId, goalId, actor.workspaceId, actor.id);
}

function fundingWalletsQuery(db: D1Database, actor: Membership, walletId?: string) {
  return db.prepare(`SELECT ${walletProjection}, ${walletEarmarkAmounts()} AS earmarked FROM wallets w
    JOIN workspaces ws ON ws.id = w.workspace_id WHERE w.workspace_id = ? AND ws.wallet_tracking_active = 1 AND w.archived = 0
    AND EXISTS (${activeWorkspaceMember}) ${walletId ? "AND w.id = ?" : ""} ORDER BY w.name_key, w.id`)
    .bind(actor.workspaceId, actor.workspaceId, actor.id, ...(walletId ? [walletId] : []));
}

function releaseWalletQuery(db: D1Database, actor: Membership, walletId: string, goalId: string) {
  return db.prepare(`SELECT w.currency, ${walletEarmarkAmounts("?")} AS earmarked FROM wallets w
    WHERE w.workspace_id = ? AND w.id = ? AND w.archived = 0 AND EXISTS (${activeWorkspaceMember})`)
    .bind(goalId, actor.workspaceId, walletId, actor.workspaceId, actor.id);
}

function currentEarmarks(activity: SavingsActivity[], walletNames: Map<string, string>): SavingsEarmark[] {
  const earmarks = new Map<string, { wallet: SavingsActivityEntry["wallet"]; amount: bigint }>();
  for (const { wallet, kind, amount } of activity) {
    const minorUnits = nativeMinorUnits(amount);
    const change = kind === "release" ? -minorUnits : minorUnits;
    const previous = earmarks.get(wallet.id);
    if (previous) previous.amount += change;
    else earmarks.set(wallet.id, { wallet: { ...wallet, name: walletNames.get(wallet.id) ?? wallet.name }, amount: change });
  }
  return [...earmarks.values()].filter(({ amount }) => amount > 0n)
    .sort((left, right) => left.wallet.name.localeCompare(right.wallet.name))
    .map(({ wallet, amount }) => ({ wallet, amount: formatNativeMinorUnits(amount) }));
}

export async function reviewSavingsActivity(db: D1Database, identity: string | null, goalId: string): Promise<SavingsContributionReview> {
  const actor = await requireActiveMembership(db, identity);
  const [goalResult, walletsResult, historyResult] = await db.batch([
    goalCurrency(db, actor, goalId),
    fundingWalletsQuery(db, actor),
    db.prepare(`${activityQuery} WHERE g.workspace_id = ? AND a.goal_id = ? AND EXISTS (${activeWorkspaceMember})
      ORDER BY a.recorded_at DESC, a.rowid DESC`).bind(actor.workspaceId, goalId, actor.workspaceId, actor.id),
  ]);
  const goal = goalResult.results[0] as { currency: Currency } | undefined;
  if (!goal) {
    assertSameMembership(actor, await requireActiveMembership(db, identity));
    throw new RequestError("not-found", 404);
  }
  const wallets = (walletsResult.results as FundingWallet[]).filter(wallet => wallet.currency === goal.currency);
  const activity = (historyResult.results as ActivityRow[]).map(row => ({ ...asEntry(row), kind: row.kind }));
  return {
    currency: goal.currency,
    activity,
    contributions: activity.filter(entry => entry.kind === "contribution").map(({ kind: _, ...entry }) => entry),
    earmarks: currentEarmarks(activity, new Map(wallets.map(wallet => [wallet.id, wallet.name]))),
    wallets: wallets.map(wallet => ({ id: wallet.id, name: wallet.name, available: formatNativeMinorUnits(contributionCapacity(wallet)) })),
  };
}

const submissionKind = (kind: SavingsActivityKind) => kind === "release" ? "savings-release" : "savings-contribution";

function activityReceipt(db: D1Database, actor: Membership, id: string) {
  return db.prepare(`${activityQuery} WHERE a.id = ? AND a.recorded_by = ? AND g.workspace_id = ? AND ${writerStillActive}`)
    .bind(id, actor.id, actor.workspaceId, actor.workspaceId, actor.id);
}

export async function reviewActivitySubmission(db: D1Database, identity: string | null, goalId: string, key: string, kind: SavingsActivityKind) {
  const actor = await requireGoalWriter(db, identity);
  const id = await submissionRecordId(submissionKind(kind), actor, key);
  const [goal, result] = await db.batch([goalCurrency(db, actor, goalId), activityReceipt(db, actor, id)]);
  assertSameMembership(actor, await requireGoalWriter(db, identity));
  if (!goal.results.length) throw new RequestError("not-found", 404);
  const row = result.results[0] as ActivityRow | undefined;
  return { [kind]: row?.goalId === goalId ? asEntry(row) : null };
}

function contributionGuard(wallet: FundingWallet) {
  return {
    sql: `EXISTS (SELECT 1 FROM workspaces WHERE id = g.workspace_id AND wallet_tracking_active = 1)
      AND w.revision = ? AND ${walletMovementGuard} AND ${walletEarmarkAmounts()} = ?`,
    values: [wallet.revision, ...walletMovementValues(wallet), wallet.earmarked],
    available: contributionCapacity(wallet),
  };
}

function releaseGuard(wallet: ReleaseWallet) {
  return {
    sql: `${walletEarmarkAmounts("g.id")} = ?`,
    values: [wallet.earmarked],
    available: nativeMinorUnits(netSavedAmount(wallet.earmarked)),
  };
}

export async function recordSavingsActivity(db: D1Database, identity: string | null, goalId: string, input: unknown, key: string | null, kind: SavingsActivityKind) {
  const actor = await requireGoalWriter(db, identity);
  const parsed = validateSavingsActivity(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  if (!key) throw new RequestError("request");
  const { walletId, amount, currency } = parsed.value;
  const id = await submissionRecordId(submissionKind(kind), actor, key);
  const releasing = kind === "release";

  // Reload after a competing write so the next attempt checks the latest eligible amount.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [goalResult, walletResult, receiptResult] = await db.batch([
      goalCurrency(db, actor, goalId),
      releasing ? releaseWalletQuery(db, actor, walletId, goalId) : fundingWalletsQuery(db, actor, walletId),
      activityReceipt(db, actor, id),
    ]);
    const goal = goalResult.results[0] as { currency: Currency } | undefined;
    const existing = receiptResult.results[0] as ActivityRow | undefined;
    if (existing) {
      if (existing.goalId !== goalId || existing.walletId !== walletId || existing.amount !== amount || existing.currency !== currency) {
        throw new RequestError(releasing ? "release-submission-used" : "contribution-submission-used", 409);
      }
      return asEntry(existing);
    }
    assertSameMembership(actor, await requireGoalWriter(db, identity));
    if (!goal) throw new RequestError("not-found", 404);
    if (goal.currency !== currency) throw new RequestError("goal-currency-changed", 409);
    const wallet = walletResult.results[0] as ReleaseWallet | undefined;
    if (!wallet || wallet.currency !== goal.currency) throw new RequestError("wallet-unavailable", 409);
    const guard = releasing ? releaseGuard(wallet) : contributionGuard(wallet as FundingWallet);
    if (nativeMinorUnits(amount) > guard.available) {
      throw new RequestError(releasing ? "release-exceeds-earmark" : "contribution-capacity", 409);
    }

    const saved = await db.prepare(`INSERT INTO savings_activity (id, goal_id, wallet_id, wallet_name, amount, recorded_by, recorded_at, kind)
      SELECT ?, g.id, w.id, w.name, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?
      FROM savings_goals g JOIN wallets w ON w.workspace_id = g.workspace_id
      WHERE g.id = ? AND g.workspace_id = ? AND g.currency = ? AND g.currency = w.currency AND w.id = ?
        AND w.archived = 0 AND ${guard.sql} AND ${writerStillActive}
      ON CONFLICT(id) DO NOTHING RETURNING recorded_at AS recordedAt, wallet_name AS walletName`)
      .bind(id, amount, actor.id, kind, goalId, actor.workspaceId, currency, walletId, ...guard.values,
        actor.workspaceId, actor.id).first<{ recordedAt: string; walletName: string }>();
    if (saved) return asEntry({ id, goalId, amount, kind, currency, ...saved, walletId,
      recorderId: actor.id, recorderName: actor.name, recorderNameAr: actor.nameAr });
  }
  throw new RequestError(releasing ? "release-conflict" : "contribution-conflict", 409);
}
