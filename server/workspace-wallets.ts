import { dateToday } from "../shared/calendar.ts";
import { validateWalletInput, walletNameKey, walletTotals, sameWalletInput, type Wallet, type WalletOverview, type WalletInput } from "../shared/wallets.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, requireWorkspaceOwner } from "./workspace-memberships.ts";
import { walletProjection, walletFromRow, type WalletRow } from "./wallet-balances.ts";
import { asIncome, incomeDetails, type IncomeRow, asExpense, expenseDetails, type ExpenseRow } from "./transaction-sources.ts";

const ownerStillActive = `EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')`;
const projection = "id, name, currency, type, opening_balance AS openingBalance, opening_date AS openingDate, is_default AS isDefault, archived";
type CreatedWalletRow = Omit<WalletRow, "applicableIncome" | "applicablePayments">;
const createdWallet = (row: CreatedWalletRow) => walletFromRow({ ...row, applicableIncome: "[]", applicablePayments: "[]" });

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
  const { results } = await db.prepare(`SELECT ${walletProjection}, ws.wallet_tracking_active AS trackingActive, ws.exchange_rate AS rate
    FROM workspaces ws LEFT JOIN wallets w ON w.workspace_id = ws.id AND w.archived = 0
    WHERE ws.id = ? AND EXISTS (${activeWorkspaceMember}) ORDER BY w.name_key, w.id`)
    .bind(member.workspaceId, member.workspaceId, member.id).all<WalletRow & { trackingActive: number; rate: string }>();
  const first = results[0];
  if (!first) throw new RequestError("forbidden", 403);
  const wallets = results.filter(row => row.id !== null).map(({ trackingActive, rate, ...row }) => walletFromRow(row));
  return { trackingActive: first.trackingActive === 1, rate: first.rate, wallets, ...walletTotals(wallets, first.rate) };
}

export async function readWallet(db: D1Database, identity: string | null, id: string): Promise<Wallet> {
  const member = await requireActiveMembership(db, identity);
  const [walletResult, entries, paymentEntries] = await db.batch([
    db.prepare(`SELECT ${walletProjection} FROM wallets w WHERE workspace_id = ? AND id = ? AND EXISTS (${activeWorkspaceMember})`)
      .bind(member.workspaceId, id, member.workspaceId, member.id),
    db.prepare(`${incomeDetails} WHERE i.household_id = ? AND i.wallet_id = ? AND EXISTS (${activeWorkspaceMember})
      ORDER BY i.received_on DESC, i.created_at DESC, i.id DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
    db.prepare(`${expenseDetails} WHERE e.household_id = ? AND p.wallet_id = ? AND EXISTS (${activeWorkspaceMember})
      ORDER BY p.paid_on DESC, e.created_at DESC, e.id DESC`).bind(member.workspaceId, id, member.workspaceId, member.id),
  ]);
  const row = walletResult.results[0] as WalletRow | undefined;
  if (!row) throw new RequestError("wallet-not-found", 404);
  const income = (entries.results as IncomeRow[]).map(asIncome);
  const expenses = (paymentEntries.results as ExpenseRow[]).map(asExpense);
  return { ...walletFromRow(row), ...(income.length && { income }), ...(expenses.length && { expenses }) };
}


export async function createWallet(db: D1Database, identity: string | null, input: unknown, submissionId: string | null): Promise<Wallet> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!submissionId) throw new RequestError("request");
  const id = await submissionRecordId("wallet", owner, submissionId);
  const validated = validateWalletInput(input);
  if ("error" in validated) throw new RequestError(validated.error);
  const wallet = validated.wallet;
  const row = await db.prepare(`INSERT INTO wallets (id, workspace_id, name, name_key, currency, type, opening_balance, opening_date, is_default)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${ownerStillActive}
      AND EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND wallet_tracking_active = 1)
    ON CONFLICT DO NOTHING RETURNING ${projection}`)
    .bind(id, owner.workspaceId, wallet.name, walletNameKey(wallet.name), wallet.currency, wallet.type, wallet.openingBalance, dateToday(), Number(wallet.isDefault),
      owner.workspaceId, owner.id, owner.workspaceId).first<CreatedWalletRow>();
  if (row) return createdWallet(row);
  const current = await requireWorkspaceOwner(db, identity);
  assertSameMembership(owner, current);
  const existing = await db.prepare(`SELECT ${walletProjection} FROM wallets w WHERE workspace_id = ? AND id = ? AND ${ownerStillActive}`)
    .bind(owner.workspaceId, id, owner.workspaceId, owner.id).first<WalletRow>();
  if (existing) {
    const saved = walletFromRow(existing);
    if (sameWalletInput(saved, wallet)) return saved;
    throw new RequestError("wallet-submission-used", 409);
  }
  const status = await db.prepare(`SELECT wallet_tracking_active AS active,
    EXISTS (SELECT 1 FROM wallets WHERE workspace_id = ? AND name_key = ?) AS nameTaken
    FROM workspaces WHERE id = ? AND ${ownerStillActive}`)
    .bind(owner.workspaceId, walletNameKey(wallet.name), owner.workspaceId, owner.workspaceId, owner.id).first<{ active: number; nameTaken: number }>();
  if (!status) throw new RequestError("forbidden", 403);
  if (!status.active) throw new RequestError("wallet-tracking-inactive", 409);
  throw new RequestError(status.nameTaken ? "wallet-name-taken" : "wallet-default-taken", 409);
}
