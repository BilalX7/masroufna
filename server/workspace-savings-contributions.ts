import { formatNativeMinorUnits, nativeMinorUnits, sumNativeAmounts } from "../shared/money.ts";
import { validateSavingsContribution, type SavingsContribution, type SavingsContributionReview, type SavingsEarmark } from "../shared/savings-goals.ts";
import type { Currency } from "../shared/expenses.ts";
import { RequestError } from "./request-error.ts";
import { walletContributions } from "./savings-earmarks.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { walletFromRow, walletMovementGuard, walletMovementValues, walletProjection, type WalletRow } from "./wallet-balances.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";
import { requireGoalWriter } from "./workspace-savings-goals.ts";

type FundingWallet = WalletRow & { earmarked: string };
type ContributionRow = {
  id: string; goalId: string; amount: string; currency: Currency; recordedAt: string; walletId: string; walletName: string;
  recorderId: string; recorderName: string; recorderNameAr: string;
};
const contributionQuery = `SELECT c.id, c.goal_id AS goalId, c.amount, g.currency, c.recorded_at AS recordedAt, c.wallet_id AS walletId, c.wallet_name AS walletName,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM savings_contributions c JOIN household_members m ON m.id = c.recorded_by`;

function asContribution(row: ContributionRow): SavingsContribution {
  return {
    id: row.id, amount: row.amount, currency: row.currency, recordedAt: row.recordedAt,
    wallet: { id: row.walletId, name: row.walletName },
    recordedBy: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr },
  };
}

function contributionCapacity(wallet: FundingWallet) {
  const balance = nativeMinorUnits(walletFromRow(wallet).balance);
  const earmarked = nativeMinorUnits(sumNativeAmounts(JSON.parse(wallet.earmarked) as string[]));
  return balance > earmarked ? balance - earmarked : 0n;
}

function contributionGoal(db: D1Database, actor: Membership, goalId: string) {
  return db.prepare(`SELECT currency FROM savings_goals WHERE workspace_id = ? AND id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(actor.workspaceId, goalId, actor.workspaceId, actor.id);
}

function fundingWalletsQuery(db: D1Database, actor: Membership, walletId?: string) {
  return db.prepare(`SELECT ${walletProjection}, ${walletContributions} AS earmarked FROM wallets w
    JOIN workspaces ws ON ws.id = w.workspace_id WHERE w.workspace_id = ? AND ws.wallet_tracking_active = 1 AND w.archived = 0
    AND EXISTS (${activeWorkspaceMember}) ${walletId ? "AND w.id = ?" : ""} ORDER BY w.name_key, w.id`)
    .bind(actor.workspaceId, actor.workspaceId, actor.id, ...(walletId ? [walletId] : []));
}

export async function reviewSavingsContributions(db: D1Database, identity: string | null, goalId: string): Promise<SavingsContributionReview> {
  const actor = await requireActiveMembership(db, identity);
  const [goalResult, walletsResult, historyResult] = await db.batch([
    contributionGoal(db, actor, goalId),
    fundingWalletsQuery(db, actor),
    db.prepare(`${contributionQuery} JOIN savings_goals g ON g.id = c.goal_id
      WHERE g.workspace_id = ? AND c.goal_id = ? AND EXISTS (${activeWorkspaceMember})
      ORDER BY c.recorded_at DESC, c.rowid DESC`).bind(actor.workspaceId, goalId, actor.workspaceId, actor.id),
  ]);
  const goal = goalResult.results[0] as { currency: Currency } | undefined;
  if (!goal) {
    assertSameMembership(actor, await requireActiveMembership(db, identity));
    throw new RequestError("not-found", 404);
  }
  const wallets = (walletsResult.results as FundingWallet[]).filter(wallet => wallet.currency === goal.currency);
  const walletNames = new Map(wallets.map(wallet => [wallet.id, wallet.name]));
  const contributions = (historyResult.results as ContributionRow[]).map(asContribution);
  const earmarks = new Map<string, SavingsEarmark>();
  for (const { wallet, amount } of contributions) {
    const previous = earmarks.get(wallet.id);
    if (previous) previous.amount = sumNativeAmounts([previous.amount, amount]);
    else earmarks.set(wallet.id, { wallet: { ...wallet, name: walletNames.get(wallet.id) ?? wallet.name }, amount });
  }
  return {
    currency: goal.currency,
    contributions,
    earmarks: [...earmarks.values()].sort((left, right) => left.wallet.name.localeCompare(right.wallet.name)),
    wallets: wallets.map(wallet => ({ id: wallet.id, name: wallet.name, available: formatNativeMinorUnits(contributionCapacity(wallet)) })),
  };
}

function contributionReceipt(db: D1Database, actor: Membership, id: string) {
  return db.prepare(`${contributionQuery} JOIN savings_goals g ON g.id = c.goal_id WHERE c.id = ? AND c.recorded_by = ?
    AND g.workspace_id = ? AND ${writerStillActive}`)
    .bind(id, actor.id, actor.workspaceId, actor.workspaceId, actor.id);
}

export async function reviewContributionSubmission(db: D1Database, identity: string | null, goalId: string, key: string) {
  const actor = await requireGoalWriter(db, identity);
  const id = await submissionRecordId("savings-contribution", actor, key);
  const [goal, result] = await db.batch([contributionGoal(db, actor, goalId), contributionReceipt(db, actor, id)]);
  assertSameMembership(actor, await requireGoalWriter(db, identity));
  if (!goal.results.length) throw new RequestError("not-found", 404);
  const row = result.results[0] as ContributionRow | undefined;
  return { contribution: row?.goalId === goalId ? asContribution(row) : null };
}

export async function recordSavingsContribution(db: D1Database, identity: string | null, goalId: string, input: unknown, key: string | null) {
  const actor = await requireGoalWriter(db, identity);
  const parsed = validateSavingsContribution(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  if (!key) throw new RequestError("request");
  const { walletId, amount, currency } = parsed.value;
  const id = await submissionRecordId("savings-contribution", actor, key);

  // A concurrent change may still leave enough capacity. Reload the authoritative state before retrying.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [goalResult, walletResult, receiptResult] = await db.batch([
      contributionGoal(db, actor, goalId), fundingWalletsQuery(db, actor, walletId),
      contributionReceipt(db, actor, id),
    ]);
    const goal = goalResult.results[0] as { currency: Currency } | undefined;
    const existing = receiptResult.results[0] as ContributionRow | undefined;
    if (existing) {
      if (existing.goalId !== goalId || existing.walletId !== walletId || existing.amount !== amount || existing.currency !== currency) {
        throw new RequestError("contribution-submission-used", 409);
      }
      return asContribution(existing);
    }
    assertSameMembership(actor, await requireGoalWriter(db, identity));
    if (!goal) throw new RequestError("not-found", 404);
    if (goal.currency !== currency) throw new RequestError("goal-currency-changed", 409);
    const wallet = walletResult.results[0] as FundingWallet | undefined;
    if (!wallet || wallet.currency !== goal.currency) throw new RequestError("wallet-unavailable", 409);
    if (nativeMinorUnits(amount) > contributionCapacity(wallet)) throw new RequestError("contribution-capacity", 409);

    // Guard both the Wallet Balance inputs and every earmark in the same statement that records the contribution.
    const saved = await db.prepare(`INSERT INTO savings_contributions (id, goal_id, wallet_id, wallet_name, amount, recorded_by, recorded_at)
      SELECT ?, g.id, w.id, w.name, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      FROM savings_goals g JOIN workspaces ws ON ws.id = g.workspace_id JOIN wallets w ON w.workspace_id = g.workspace_id
      WHERE g.id = ? AND g.workspace_id = ? AND g.currency = ? AND g.currency = w.currency AND w.id = ?
        AND ws.wallet_tracking_active = 1 AND w.archived = 0 AND w.revision = ?
        AND ${walletMovementGuard} AND ${walletContributions} = ? AND ${writerStillActive}
      ON CONFLICT(id) DO NOTHING RETURNING recorded_at AS recordedAt`)
      .bind(id, amount, actor.id, goalId, actor.workspaceId, currency, walletId, wallet.revision, ...walletMovementValues(wallet),
        wallet.earmarked, actor.workspaceId, actor.id).first<{ recordedAt: string }>();
    if (saved) return asContribution({ id, goalId, amount, currency, recordedAt: saved.recordedAt, walletId, walletName: wallet.name,
      recorderId: actor.id, recorderName: actor.name, recorderNameAr: actor.nameAr });
  }
  throw new RequestError("contribution-conflict", 409);
}
