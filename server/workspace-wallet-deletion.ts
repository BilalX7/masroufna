import { compareAmounts } from "../shared/money.ts";
import { transactionKinds, type TransactionKind } from "../shared/transactions.ts";
import { balanceAfterEffects, type WalletDeletionPreview } from "../shared/wallets.ts";
import { transferEffects } from "../shared/transfers.ts";
import { checkWalletEarmarks, requireNoSavingsEarmarks, walletEarmarkAmounts } from "./savings-earmarks.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { assertSameMembership, requireWorkspaceOwner, type Membership } from "./workspace-memberships.ts";
import { lifecycleReceipt, ownerStillActive, walletLifecycleResult, type LifecycleReceipt } from "./workspace-wallets.ts";
import { requireBalanceConfirmation, walletFromRow, walletHasFinancialReferences, walletProjection, type WalletRow } from "./wallet-balances.ts";

const walletFields = [
  "id", "name", "currency", "type", "openingBalance", "openingDate", "isDefault", "archived", "revision",
  "applicableIncome", "applicablePayments", "applicableTransfers", "applicableAdjustments", "savingsAmounts",
] as const;

// Use the same ordered snapshot for the preview, the confirmation token, and the write guard.
const deletionSnapshot = `WITH target AS (
  SELECT id, workspace_id FROM wallets WHERE id = ? AND workspace_id = ? AND ${ownerStillActive}
), linked(kind, id, revision, fromWalletId, toWalletId, amount, receivedAmount) AS (
  SELECT 'income', i.id, i.revision, NULL, NULL, NULL, NULL
    FROM income i JOIN target t ON i.wallet_id = t.id AND i.household_id = t.workspace_id
  UNION ALL
  SELECT 'expense', e.id, e.revision, NULL, NULL, NULL, NULL
    FROM payments p JOIN expenses e ON e.id = p.expense_id
    JOIN target t ON p.wallet_id = t.id AND e.household_id = t.workspace_id
  UNION ALL
  SELECT CASE WHEN tr.received_amount IS NULL THEN 'transfer' ELSE 'exchange' END, tr.id, tr.revision,
    tr.from_wallet_id, tr.to_wallet_id, tr.original_amount, tr.received_amount
    FROM wallet_transfers tr JOIN target t ON tr.workspace_id = t.workspace_id AND (tr.to_wallet_id = t.id OR tr.from_wallet_id = t.id)
  UNION ALL
  SELECT 'adjustment', a.id, a.revision, NULL, NULL, NULL, NULL
    FROM wallet_adjustments a JOIN target t ON a.wallet_id = t.id AND a.workspace_id = t.workspace_id
), affected AS (
  SELECT ${walletProjection}, CASE WHEN w.id = t.id THEN ${walletEarmarkAmounts()} ELSE '[]' END AS savingsAmounts FROM wallets w JOIN target t ON w.workspace_id = t.workspace_id
  WHERE w.id = t.id OR w.id IN (SELECT fromWalletId FROM linked UNION SELECT toWalletId FROM linked)
  ORDER BY w.id
)
SELECT json_array(
  json((SELECT json_group_array(json_object(${walletFields.map(field => `'${field}', ${field}`).join(", ")})) FROM affected)),
  json((SELECT json_group_array(json_array(kind, id, revision, fromWalletId, toWalletId, amount, receivedAmount))
    FROM (SELECT * FROM linked ORDER BY kind, id)))
) AS snapshot`;

type LinkedRow = [TransactionKind, string, number, string | null, string | null, string | null, string | null];
const snapshotValues = (owner: Membership, id: string) => [id, owner.workspaceId, owner.workspaceId, owner.id];

async function readPlan(db: D1Database, owner: Membership, id: string) {
  const { snapshot } = (await db.prepare(deletionSnapshot).bind(...snapshotValues(owner, id)).first<{ snapshot: string }>())!;
  const [rows, records] = JSON.parse(snapshot) as [WalletRow[], LinkedRow[]];
  const target = rows.find(row => row.id === id);
  if (!target) throw new RequestError("wallet-not-found", 404);
  requireNoSavingsEarmarks(target.savingsAmounts);
  const { name, currency, balance } = walletFromRow(target);
  const effects = records.flatMap(([, , , from, to, originalAmount, receivedAmount]) =>
    from && to && originalAmount ? transferEffects({ from: { id: from }, to: { id: to }, originalAmount,
      ...(receivedAmount && { exchange: { receivedAmount } }),
    }) : []);
  const affected = rows.filter(row => row.id !== id).map(row => {
    const wallet = walletFromRow(row);
    const projected = { id: wallet.id, name: wallet.name, currency: wallet.currency, balance: balanceAfterEffects(wallet, effects, []) };
    return { wallet, projected };
  });
  const balances = affected.map(({ projected }) => projected);
  const requiresNegativeConfirmation = affected.some(({ wallet, projected }) =>
    compareAmounts(projected.balance, "0") < 0 && compareAmounts(projected.balance, wallet.balance) < 0);
  const restored = affected.filter(({ wallet, projected }) => wallet.archived && projected.balance !== "0");
  const counts = Object.fromEntries(transactionKinds.map(kind => [kind, records.filter(([type]) => type === kind).length])) as WalletDeletionPreview["counts"];
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(snapshot));
  const reviewToken = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const preview: WalletDeletionPreview = { wallet: { id, name, currency, balance }, reviewToken, counts, balances, requiresNegativeConfirmation };
  return { snapshot, records, restored, preview };
}

export function workspaceWalletDeletion(db: D1Database, identity: string | null) {
  return {
    async preview(id: string) {
      const owner = await requireWorkspaceOwner(db, identity);
      return (await readPlan(db, owner, id)).preview;
    },
    async remove(id: string, input: unknown, submissionId: string | null) {
      const owner = await requireWorkspaceOwner(db, identity);
      if (!submissionId || !input || typeof input !== "object" || !("reviewToken" in input) ||
        typeof input.reviewToken !== "string" || !/^[0-9a-f]{64}$/.test(input.reviewToken)) throw new RequestError("request");
      const { reviewToken } = input;
      const key = await submissionRecordId("wallet-lifecycle", owner, submissionId);
      const receipt = lifecycleReceipt(db, owner, key);
      async function replay() {
        const saved = await receipt.first<LifecycleReceipt>();
        if (!saved) return null;
        if (saved.walletId !== id || saved.action !== "delete" || JSON.parse(saved.input).reviewToken !== reviewToken) {
          throw new RequestError("wallet-submission-used", 409);
        }
        return walletLifecycleResult(saved);
      }
      const original = await replay();
      if (original) return original;
      let plan: Awaited<ReturnType<typeof readPlan>>;
      try { plan = await readPlan(db, owner, id); }
      catch (error) {
        const existing = await replay();
        if (existing) return existing;
        assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
        throw error;
      }
      if (plan.preview.reviewToken !== reviewToken) throw new RequestError("conflict", 409);
      requireBalanceConfirmation(plan.preview.requiresNegativeConfirmation ? plan.preview.balances : [],
        "confirmedBalances" in input ? input.confirmedBalances : undefined);

      const operationId = crypto.randomUUID();
      const restoredIds = plan.restored.map(({ wallet }) => wallet.id);
      const restoredWallets = plan.restored.map(({ wallet }) => wallet.name);
      const payload = JSON.stringify({ reviewToken, restoredWallets });
      const applied = "EXISTS (SELECT 1 FROM wallet_lifecycle_submissions WHERE id = ?)";
      const idsFor = (...kinds: TransactionKind[]) => JSON.stringify(plan.records.filter(([kind]) => kinds.includes(kind)).map(([, recordId]) => recordId));
      const expenseIds = idsFor("expense");
      const deleteRows = (table: string, column: string, ids: string) =>
        db.prepare(`DELETE FROM ${table} WHERE ${column} IN (SELECT value FROM json_each(?)) AND ${applied}`).bind(ids, operationId);
      const [written] = await db.batch([
        db.prepare(`INSERT INTO wallet_lifecycle_submissions (id, submission_id, wallet_id, workspace_id, action, input)
          SELECT ?, ?, ?, ?, 'delete', ? WHERE (${deletionSnapshot}) = ? ON CONFLICT(submission_id) DO NOTHING`)
          .bind(operationId, key, id, owner.workspaceId, payload, ...snapshotValues(owner, id), plan.snapshot),
        deleteRows("expense_corrections", "expense_id", expenseIds),
        deleteRows("expense_voids", "expense_id", expenseIds),
        deleteRows("payments", "expense_id", expenseIds),
        deleteRows("expenses", "id", expenseIds),
        deleteRows("income", "id", idsFor("income")),
        deleteRows("wallet_transfers", "id", idsFor("transfer", "exchange")),
        deleteRows("wallet_adjustments", "id", idsFor("adjustment")),
        // At this point any remaining references are previous values of surviving Corrections.
        db.prepare(`INSERT INTO deleted_wallet_names (id, workspace_id, name)
          SELECT w.id, w.workspace_id, w.name FROM wallets w WHERE w.id = ? AND ${applied} AND ${walletHasFinancialReferences}`)
          .bind(id, operationId),
        db.prepare(`DELETE FROM wallets WHERE id = ? AND ${applied}`).bind(id, operationId),
        ...(restoredIds.length ? [db.prepare(`UPDATE wallets SET archived = 0, revision = revision + 1
          WHERE workspace_id = ? AND id IN (SELECT value FROM json_each(?)) AND ${applied}`)
          .bind(owner.workspaceId, JSON.stringify(restoredIds), operationId)] : []),
      ]);
      if (written.meta.changes) return { applied: true as const, ...(restoredWallets.length && { restoredWallets }) };
      assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
      const repeated = await replay();
      if (repeated) return repeated;
      await checkWalletEarmarks(db, owner.workspaceId, id);
      throw new RequestError("conflict", 409);
    },
  };
}
