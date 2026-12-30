import { dateToday } from "../shared/calendar.ts";
import { compareAmounts } from "../shared/money.ts";
import { validateWalletInput, walletNameKey, walletTotals, sameWalletInput, walletCorrectionReasonMaxLength, type WalletDeletionResult,
  type Wallet, type WalletOverview, type WalletInput, type OpeningBalanceCorrection } from "../shared/wallets.ts";
import { checkWalletEarmarks, requireNoSavingsEarmarks, walletEarmarkAmounts, walletHasSavingsHistory } from "./savings-earmarks.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, requireWorkspaceOwner, type Membership } from "./workspace-memberships.ts";
import { walletProjection, walletFromRow, walletHasFinancialReferences, walletMovementGuard, walletMovementValues, requireBalanceConfirmation, type WalletRow } from "./wallet-balances.ts";
import { asTransfer, transferSource, type TransferRow } from "./workspace-transfers.ts";
import { asAdjustment, adjustmentSource, type AdjustmentRow } from "./workspace-adjustments.ts";
import { asIncome, incomeDetails, type IncomeRow, asExpense, expenseDetails, type ExpenseRow } from "./transaction-sources.ts";

export const ownerStillActive = `EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')`;
const managementProjection = `${walletProjection}, ${walletHasFinancialReferences} AS hasFinancialReferences, ${walletEarmarkAmounts()} AS savingsAmounts,
  ${walletHasSavingsHistory} AS hasSavingsHistory`;
const projection = "id, name, currency, type, opening_balance AS openingBalance, opening_date AS openingDate, is_default AS isDefault, archived, revision";
type CreatedWalletRow = Omit<WalletRow, "applicableIncome" | "applicablePayments" | "applicableTransfers" | "applicableAdjustments" | "hasFinancialReferences">;
const createdWallet = (row: CreatedWalletRow) => walletFromRow({ ...row, applicableIncome: "[]", applicablePayments: "[]",
  applicableTransfers: "[]", applicableAdjustments: "[]", hasFinancialReferences: 0 });

export async function activateWallets(db: D1Database, identity: string | null, input: unknown, submissionId: string | null): Promise<WalletOverview> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!submissionId || !Array.isArray(input) || input.length === 0) throw new RequestError("request");
  const wallets: WalletInput[] = [];
  for (const item of input) {
    const validated = validateWalletInput(item);
    if ("error" in validated) throw new RequestError(validated.error);
    const wallet = validated.wallet;
    if (wallets.some(existing => walletNameKey(existing.name) === walletNameKey(wallet.name))) throw new RequestError("wallet-name-taken");
    if (wallet.isDefault && wallets.some(existing => existing.currency === wallet.currency && existing.isDefault)) throw new RequestError("wallet-default-taken");
    wallets.push(wallet);
  }
  const id = await submissionRecordId("wallet-activation", owner, submissionId);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(wallets)));
  const key = id + ":" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const rows = wallets.map(wallet => ({ ...wallet, id: crypto.randomUUID(), nameKey: walletNameKey(wallet.name), isDefault: Number(wallet.isDefault) }));
  const [activation] = await db.batch([
    db.prepare(`UPDATE workspaces SET wallet_tracking_active = 1, wallet_activation_key = ?
      WHERE id = ? AND wallet_tracking_active = 0 AND ${ownerStillActive}`).bind(key, owner.workspaceId, owner.workspaceId, owner.id),
    db.prepare(`INSERT INTO wallets (id, workspace_id, name, name_key, currency, type, opening_balance, opening_date, is_default)
      SELECT json_extract(value, '$.id'), ?, json_extract(value, '$.name'), json_extract(value, '$.nameKey'),
        json_extract(value, '$.currency'), json_extract(value, '$.type'), json_extract(value, '$.openingBalance'), ?, json_extract(value, '$.isDefault')
      FROM json_each(?) WHERE changes() = 1`).bind(owner.workspaceId, dateToday(), JSON.stringify(rows)),
  ]);
  const current = await requireWorkspaceOwner(db, identity);
  assertSameMembership(owner, current);
  if (activation.meta.changes === 0) {
    const existing = await db.prepare("SELECT wallet_activation_key AS key FROM workspaces WHERE id = ?").bind(owner.workspaceId).first<{ key: string | null }>();
    if (existing?.key !== key) throw new RequestError("conflict", 409);
  }
  return listWallets(db, identity);
}

export async function listWallets(db: D1Database, identity: string | null): Promise<WalletOverview> {
  const member = await requireActiveMembership(db, identity);
  const { results } = await db.prepare(`SELECT ${managementProjection}, ws.wallet_tracking_active AS trackingActive, ws.exchange_rate AS rate
    FROM workspaces ws LEFT JOIN wallets w ON w.workspace_id = ws.id
    WHERE ws.id = ? AND EXISTS (${activeWorkspaceMember}) ORDER BY w.name_key, w.id`)
    .bind(member.workspaceId, member.workspaceId, member.id).all<WalletRow & { trackingActive: number; rate: string }>();
  const first = results[0];
  if (!first) throw new RequestError("forbidden", 403);
  const catalog = results.filter(row => row.id !== null).map(({ trackingActive, rate, ...row }) => walletFromRow(row));
  const wallets = catalog.filter(wallet => !wallet.archived);
  const archivedWallets = catalog.filter(wallet => wallet.archived);
  return { trackingActive: first.trackingActive === 1, rate: first.rate, wallets,
    ...(archivedWallets.length && { archivedWallets }), ...walletTotals(wallets, first.rate) };
}

export async function readWallet(db: D1Database, identity: string | null, id: string, includeMovements = true): Promise<Wallet> {
  const member = await requireActiveMembership(db, identity);
  const [walletResult, history, entries, paymentEntries, movements, counts] = await db.batch([
    db.prepare(`SELECT ${managementProjection} FROM wallets w WHERE workspace_id = ? AND id = ? AND EXISTS (${activeWorkspaceMember})`)
      .bind(member.workspaceId, id, member.workspaceId, member.id),
    db.prepare(`SELECT edits.id, edited_at AS correctedAt, previous_currency AS previousCurrency,
      previous_opening_balance AS previousBalance, json_extract(input, '$.currency') AS currency,
      json_extract(input, '$.openingBalance') AS balance, json_extract(input, '$.reason') AS reason,
      m.id AS editorId, m.name AS editorName, m.name_ar AS editorNameAr
      FROM wallet_edits edits JOIN wallets w ON w.id = edits.wallet_id JOIN household_members m ON m.id = edits.edited_by
      WHERE w.workspace_id = ? AND w.id = ? AND previous_opening_balance IS NOT NULL AND EXISTS (${activeWorkspaceMember})
      ORDER BY edits.revision DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
    ...(includeMovements ? [
      db.prepare(`${incomeDetails} WHERE i.household_id = ? AND i.wallet_id = ? AND EXISTS (${activeWorkspaceMember})
        ORDER BY i.received_on DESC, i.created_at DESC, i.id DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
      db.prepare(`${expenseDetails} WHERE e.household_id = ? AND p.wallet_id = ? AND EXISTS (${activeWorkspaceMember})
        ORDER BY p.paid_on DESC, e.created_at DESC, e.id DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
      db.prepare(`${transferSource} WHERE tr.workspace_id = ? AND (tr.from_wallet_id = ? OR tr.to_wallet_id = ?)
        AND EXISTS (${activeWorkspaceMember}) ORDER BY tr.effective_date DESC, tr.created_at DESC, tr.id DESC`)
        .bind(member.workspaceId, id, id, member.workspaceId, member.id),
      db.prepare(`${adjustmentSource} WHERE a.workspace_id = ? AND a.wallet_id = ? AND EXISTS (${activeWorkspaceMember})
        ORDER BY a.effective_date DESC, a.created_at DESC, a.id DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
    ] : []),
  ]);
  const row = walletResult.results[0] as WalletRow | undefined;
  if (!row) throw new RequestError("wallet-not-found", 404);
  type HistoryRow = Omit<OpeningBalanceCorrection, "correctedBy"> & { editorId: string; editorName: string; editorNameAr: string };
  const openingBalanceCorrections = (history.results as HistoryRow[]).map(({ editorId, editorName, editorNameAr, ...entry }) => ({
    ...entry, correctedBy: { id: editorId, name: editorName, nameAr: editorNameAr },
  }));
  const summary = { ...walletFromRow(row), ...(openingBalanceCorrections.length && { openingBalanceCorrections }) };
  if (!includeMovements) return summary;
  const income = (entries.results as IncomeRow[]).map(asIncome);
  const expenses = (paymentEntries.results as ExpenseRow[]).map(asExpense);
  const transfers = (movements.results as TransferRow[]).map(asTransfer);
  const adjustments = (counts.results as AdjustmentRow[]).map(asAdjustment);
  return { ...summary, ...(income.length && { income }), ...(expenses.length && { expenses }), ...(transfers.length && { transfers }),
    ...(adjustments.length && { adjustments }) };
}

export async function editWallet(db: D1Database, identity: string | null, id: string, input: unknown, submissionId: string | null): Promise<Wallet> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!submissionId || !input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { revision, reason, reviewedCurrency, confirmedBalances, ...details } = input as Record<string, unknown>;
  const validated = validateWalletInput(details);
  if ("error" in validated) throw new RequestError(validated.error);
  if (reason !== undefined && (typeof reason !== "string" || reason.trim().length > walletCorrectionReasonMaxLength)) throw new RequestError("wallet-opening-reason");
  if (reviewedCurrency !== undefined && typeof reviewedCurrency !== "boolean") throw new RequestError("request");
  const next = validated.wallet;
  const payload = JSON.stringify({ ...next, revision, reason: typeof reason === "string" ? reason.trim() : "", reviewedCurrency: reviewedCurrency === true });
  const key = await submissionRecordId("wallet-edit", owner, submissionId);
  const replay = async () => {
    const saved = await db.prepare(`SELECT e.wallet_id AS walletId, e.input FROM wallet_edits e JOIN wallets w ON w.id = e.wallet_id
      WHERE e.submission_id = ? AND w.workspace_id = ? AND ${ownerStillActive}`)
      .bind(key, owner.workspaceId, owner.workspaceId, owner.id).first<{ walletId: string; input: string }>();
    if (!saved) return null;
    if (saved.walletId !== id || saved.input !== payload) throw new RequestError("wallet-submission-used", 409);
    return readWallet(db, identity, id);
  };
  const existing = await replay();
  if (existing) return existing;
  const row = await db.prepare(`SELECT ${managementProjection} FROM wallets w WHERE id = ? AND workspace_id = ? AND ${ownerStillActive}`)
    .bind(id, owner.workspaceId, owner.workspaceId, owner.id).first<WalletRow>();
  if (!row) throw new RequestError("wallet-not-found", 404);
  const current = walletFromRow(row);
  // A replay can commit between the lookup above and this snapshot.
  if (revision !== current.revision) {
    const saved = await replay();
    if (saved) return saved;
  }
  requireReviewedRevision({ revision }, current.revision);
  if (current.archived) throw new RequestError("wallet-unavailable", 409);
  const currencyChanged = current.currency !== next.currency;
  const openingChanged = current.openingBalance !== next.openingBalance;
  if (currencyChanged && (current.hasFinancialReferences || current.hasSavingsHistory)) throw new RequestError("wallet-currency-referenced", 409);
  if (currencyChanged && reviewedCurrency !== true) throw new RequestError("wallet-currency-review");
  if (openingChanged && (typeof reason !== "string" || !reason.trim())) throw new RequestError("wallet-opening-reason");
  const balance = walletFromRow({ ...row, openingBalance: next.openingBalance }).balance;
  if (compareAmounts(balance, "0") < 0 && compareAmounts(balance, current.balance) < 0) {
    requireBalanceConfirmation([{ id, name: next.name, currency: next.currency, balance }], confirmedBalances);
  }
  const nameKey = walletNameKey(next.name);
  const editId = crypto.randomUUID();
  // The uniquely identified edit authorizes both the default handoff and the Wallet update in this batch.
  const [write] = await db.batch([
    db.prepare(`INSERT INTO wallet_edits (id, submission_id, wallet_id, revision, input, edited_by, edited_at, previous_currency, previous_opening_balance)
      SELECT ?, ?, w.id, w.revision + 1, ?, ?, ?, ?, ? FROM wallets w
      WHERE w.id = ? AND w.workspace_id = ? AND w.revision = ? AND w.archived = 0 AND ${ownerStillActive}
        AND NOT EXISTS (SELECT 1 FROM wallets other WHERE other.workspace_id = w.workspace_id AND other.name_key = ? AND other.id <> w.id)
        AND (? = 0 OR (NOT ${walletHasFinancialReferences} AND NOT ${walletHasSavingsHistory}))
        AND (? = 0 OR (${walletMovementGuard}))
      ON CONFLICT DO NOTHING`)
      .bind(editId, key, payload, owner.id, new Date().toISOString(), openingChanged || currencyChanged ? current.currency : null,
        openingChanged || currencyChanged ? current.openingBalance : null, id, owner.workspaceId, current.revision,
        owner.workspaceId, owner.id, nameKey, Number(currencyChanged), Number(openingChanged), ...walletMovementValues(row)),
    db.prepare(`UPDATE wallets SET is_default = 0, revision = revision + 1
      WHERE workspace_id = ? AND currency = ? AND is_default = 1 AND id <> ? AND ? = 1
      AND EXISTS (SELECT 1 FROM wallet_edits WHERE id = ?)`).bind(owner.workspaceId, next.currency, id, Number(next.isDefault), editId),
    db.prepare(`UPDATE wallets SET name = ?, name_key = ?, currency = ?, type = ?, opening_balance = ?, is_default = ?, revision = revision + 1
      WHERE id = (SELECT wallet_id FROM wallet_edits WHERE id = ?)`)
      .bind(next.name, nameKey, next.currency, next.type, next.openingBalance, Number(next.isDefault), editId),
  ]);
  if (write.meta.changes) return readWallet(db, identity, id);
  assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
  const saved = await replay();
  if (saved) return saved;
  const taken = await db.prepare("SELECT 1 FROM wallets WHERE workspace_id = ? AND name_key = ? AND id <> ?")
    .bind(owner.workspaceId, nameKey, id).first();
  throw new RequestError(taken ? "wallet-name-taken" : "conflict", 409);
}


export function lifecycleReceipt(db: D1Database, owner: Membership, key: string) {
  return db.prepare(`SELECT wallet_id AS walletId, action, input FROM wallet_lifecycle_submissions WHERE submission_id = ? AND workspace_id = ? AND ${ownerStillActive}`)
    .bind(key, owner.workspaceId, owner.workspaceId, owner.id);
}

export type LifecycleReceipt = { walletId: string; action: string; input: string };

export function walletLifecycleResult(receipt: LifecycleReceipt): WalletDeletionResult {
  const { restoredWallets } = JSON.parse(receipt.input) as { restoredWallets?: string[] };
  return { applied: true, ...(restoredWallets?.length && { restoredWallets }) };
}

export async function reviewWalletLifecycleSubmission(db: D1Database, identity: string | null, submissionId: string) {
  const owner = await requireWorkspaceOwner(db, identity);
  const key = await submissionRecordId("wallet-lifecycle", owner, submissionId);
  const saved = await lifecycleReceipt(db, owner, key).first<LifecycleReceipt>();
  if (!saved) {
    assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
    throw new RequestError("not-found", 404);
  }
  return walletLifecycleResult(saved);
}

export async function changeWalletLifecycle(db: D1Database, identity: string | null, id: string, input: unknown, submissionId: string | null, deleting = false) {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!submissionId || !input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { archived, revision, replacement: requested } = input as Record<string, unknown>;
  if (deleting ? archived !== undefined || requested !== undefined : typeof archived !== "boolean" || (!archived && requested !== undefined)) {
    throw new RequestError("request");
  }
  let replacement: { id: string; revision: number } | undefined;
  if (requested !== undefined) {
    if (!requested || typeof requested !== "object" || !("id" in requested) || typeof requested.id !== "string" ||
      !("revision" in requested) || typeof requested.revision !== "number" || !Number.isSafeInteger(requested.revision) || requested.revision < 0) {
      throw new RequestError("request");
    }
    replacement = { id: requested.id, revision: requested.revision };
  }
  const action = deleting ? "delete" : archived ? "archive" : "restore";
  const payload = JSON.stringify({ revision, replacement });
  const key = await submissionRecordId("wallet-lifecycle", owner, submissionId);
  const receipt = lifecycleReceipt(db, owner, key);
  function result(saved: LifecycleReceipt) {
    if (saved.walletId !== id || saved.action !== action || saved.input !== payload) throw new RequestError("wallet-submission-used", 409);
    return { applied: true as const };
  }
  const [reviewedReceipt, reviewedWallets] = await db.batch([
    receipt, db.prepare(`SELECT ${managementProjection} FROM wallets w WHERE workspace_id = ? AND ${ownerStillActive}`)
      .bind(owner.workspaceId, owner.workspaceId, owner.id),
  ]);
  const saved = reviewedReceipt.results[0] as LifecycleReceipt | undefined;
  if (saved) {
    assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
    return result(saved);
  }
  const rows = reviewedWallets.results as WalletRow[];
  const row = rows.find(wallet => wallet.id === id);
  if (!row) {
    assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
    throw new RequestError("wallet-not-found", 404);
  }
  requireReviewedRevision({ revision }, row.revision);
  if (action !== "restore") requireNoSavingsEarmarks(row.savingsAmounts);
  if (action === "delete" && row.hasFinancialReferences) throw new RequestError("wallet-delete-referenced", 409);
  if (action !== "delete" && Boolean(row.archived) === (action === "archive")) throw new RequestError("conflict", 409);
  const candidates = rows.filter(wallet => !wallet.archived && wallet.currency === row.currency && wallet.id !== id);
  if (action === "archive") {
    if (walletFromRow(row).balance !== "0") throw new RequestError("wallet-archive-nonzero", 409);
    if (row.isDefault && candidates.length && !replacement) throw new RequestError("wallet-replacement-required", 409);
    if (replacement && (!row.isDefault || !candidates.some(wallet => wallet.id === replacement.id && wallet.revision === replacement.revision))) {
      throw new RequestError("wallet-replacement-unavailable", 409);
    }
  }

  const eligibleReplacement = "other.workspace_id = w.workspace_id AND other.currency = w.currency AND other.archived = 0 AND other.id <> w.id";
  const defaultGuard = action !== "archive" || !row.isDefault ? "" : replacement ?
    `AND EXISTS (SELECT 1 FROM wallets other WHERE ${eligibleReplacement} AND other.id = ? AND other.revision = ?)` :
    `AND NOT EXISTS (SELECT 1 FROM wallets other WHERE ${eligibleReplacement})`;
  const eligibility = action === "restore" ? "" : `AND ${walletEarmarkAmounts()} = ? ${action === "delete"
    ? `AND NOT ${walletHasFinancialReferences}`
    : `AND ${walletMovementGuard} ${defaultGuard}`}`;
  const operationId = crypto.randomUUID();
  // An operation's receipt authorizes its writes once. Replays can acknowledge it after a later restore or deletion.
  const applied = "EXISTS (SELECT 1 FROM wallet_lifecycle_submissions WHERE id = ?)";
  const [written] = await db.batch([
    db.prepare(`INSERT INTO wallet_lifecycle_submissions (id, submission_id, wallet_id, workspace_id, action, input)
      SELECT ?, ?, w.id, w.workspace_id, ?, ? FROM wallets w
      WHERE w.id = ? AND w.workspace_id = ? AND w.revision = ? AND w.archived = ? AND ${ownerStillActive} ${eligibility}
      ON CONFLICT(submission_id) DO NOTHING`).bind(operationId, key, action, payload, id, owner.workspaceId, row.revision, row.archived,
        owner.workspaceId, owner.id, ...(action === "restore" ? [] : [row.savingsAmounts ?? "[]"]),
        ...(action === "archive" ? walletMovementValues(row) : []), ...(replacement ? [replacement.id, replacement.revision] : [])),
    action === "delete" ? db.prepare(`DELETE FROM wallets WHERE id = ? AND ${applied}`).bind(id, operationId) :
      db.prepare(`UPDATE wallets SET archived = ?, is_default = 0, revision = revision + 1 WHERE id = ? AND ${applied}`)
        .bind(Number(action === "archive"), id, operationId),
    ...(replacement ? [db.prepare(`UPDATE wallets SET is_default = 1, revision = revision + 1 WHERE id = ? AND ${applied}`)
      .bind(replacement.id, operationId)] : []),
  ]);
  if (written.meta.changes) return { applied: true as const };
  assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
  const replayed = await receipt.first<LifecycleReceipt>();
  if (replayed) return result(replayed);
  if (action !== "restore") await checkWalletEarmarks(db, owner.workspaceId, id);
  throw new RequestError("conflict", 409);
}

export async function createWallet(db: D1Database, identity: string | null, input: unknown, submissionId: string | null): Promise<Wallet> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!submissionId) throw new RequestError("request");
  const id = await submissionRecordId("wallet", owner, submissionId);
  const validated = validateWalletInput(input);
  if ("error" in validated) throw new RequestError(validated.error);
  const wallet = validated.wallet;
  const row = await db.prepare(`INSERT INTO wallets (id, workspace_id, name, name_key, currency, type, opening_balance, opening_date, is_default, creation_input)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${ownerStillActive}
      AND EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND wallet_tracking_active = 1)
      AND NOT EXISTS (SELECT 1 FROM wallet_lifecycle_submissions WHERE workspace_id = ? AND wallet_id = ? AND action = 'delete')
    ON CONFLICT DO NOTHING RETURNING ${projection}`)
    .bind(id, owner.workspaceId, wallet.name, walletNameKey(wallet.name), wallet.currency, wallet.type, wallet.openingBalance, dateToday(), Number(wallet.isDefault), JSON.stringify(wallet),
      owner.workspaceId, owner.id, owner.workspaceId, owner.workspaceId, id).first<CreatedWalletRow>();
  if (row) return createdWallet(row);
  const current = await requireWorkspaceOwner(db, identity);
  assertSameMembership(owner, current);
  const existing = await db.prepare(`SELECT ${managementProjection}, creation_input AS creationInput FROM wallets w WHERE workspace_id = ? AND id = ? AND ${ownerStillActive}`)
    .bind(owner.workspaceId, id, owner.workspaceId, owner.id).first<WalletRow & { creationInput: string | null }>();
  if (existing) {
    const { creationInput, ...saved } = existing;
    if (creationInput && sameWalletInput(JSON.parse(creationInput) as WalletInput, wallet)) return walletFromRow(saved);
    throw new RequestError("wallet-submission-used", 409);
  }
  if (await db.prepare("SELECT 1 FROM wallet_lifecycle_submissions WHERE workspace_id = ? AND wallet_id = ? AND action = 'delete'")
    .bind(owner.workspaceId, id).first()) throw new RequestError("wallet-submission-gone", 410);
  const status = await db.prepare(`SELECT wallet_tracking_active AS active,
    EXISTS (SELECT 1 FROM wallets WHERE workspace_id = ? AND name_key = ?) AS nameTaken
    FROM workspaces WHERE id = ? AND ${ownerStillActive}`)
    .bind(owner.workspaceId, walletNameKey(wallet.name), owner.workspaceId, owner.workspaceId, owner.id).first<{ active: number; nameTaken: number }>();
  if (!status) throw new RequestError("forbidden", 403);
  if (!status.active) throw new RequestError("wallet-tracking-inactive", 409);
  throw new RequestError(status.nameTaken ? "wallet-name-taken" : "wallet-default-taken", 409);
}
