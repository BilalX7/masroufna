import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { adjustmentDifference, adjustmentEffects, type Adjustment, type AdjustmentDetails, type AdjustmentPreview, type AdjustmentValues } from "../shared/adjustments.ts";
import { canManageExpenses, expenseNoteMaxLength, type Member } from "../shared/expenses.ts";
import { parseOpeningBalance } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { assertSameMembership, requireActiveMembership, writerStillActive } from "./workspace-memberships.ts";
import { loadWalletsForMovement, reviewWalletEffects, walletFromRow } from "./wallet-balances.ts";

export type AdjustmentRow = Omit<Adjustment, "wallet" | "recorder" | "reason"> & {
  walletId: string; walletName: string; recorderId: string; recorderName: string; recorderNameAr: string;
  note: string; creationInput: string;
};

export const adjustmentSource = `SELECT a.id, a.wallet_id AS walletId, w.name AS walletName, a.currency,
  a.prior_balance AS priorBalance, a.counted_amount AS countedAmount, a.original_amount AS originalAmount,
  a.reason AS note, a.effective_date AS effectiveDate, a.created_at AS createdAt, a.revision, a.creation_input AS creationInput,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM wallet_adjustments a JOIN wallets w ON w.id = a.wallet_id AND w.workspace_id = a.workspace_id
  JOIN household_members m ON m.id = a.recorder_id`;

export function asAdjustment(row: AdjustmentRow): Adjustment {
  return { id: row.id, wallet: { id: row.walletId, name: row.walletName }, currency: row.currency,
    effectiveDate: row.effectiveDate, priorBalance: row.priorBalance, countedAmount: row.countedAmount,
    originalAmount: row.originalAmount, reason: row.note, createdAt: row.createdAt, revision: row.revision,
    recorder: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr } };
}

export class StaleAdjustmentPreview extends RequestError {
  readonly preview: AdjustmentPreview;
  constructor(preview: AdjustmentPreview) {
    super("adjustment-stale", 409);
    this.preview = preview;
  }
}

function bodyOf(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  return input as Record<string, unknown>;
}

function countFrom(input: Record<string, unknown>) {
  const countedAmount = parseOpeningBalance(input.countedAmount);
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (countedAmount === null) throw new RequestError("adjustment-count");
  if (!reason || reason.length > expenseNoteMaxLength) throw new RequestError("adjustment-reason");
  return { countedAmount, reason };
}

function countedValues(input: ReturnType<typeof countFrom>, priorBalance: string) {
  const originalAmount = adjustmentDifference(input.countedAmount, priorBalance);
  if (originalAmount === "0") throw new RequestError("adjustment-zero");
  return { ...input, originalAmount };
}

export function workspaceAdjustments(db: D1Database, identity: string | null) {
  async function writer() {
    const actor = await requireActiveMembership(db, identity);
    if (!canManageExpenses(actor.role)) throw new RequestError("forbidden", 403);
    return actor;
  }

  const select = (workspaceId: string, id: string) => db.prepare(`${adjustmentSource} WHERE a.workspace_id = ? AND a.id = ?`).bind(workspaceId, id);
  async function requireAdjustment(workspaceId: string, id: string) {
    const row = await select(workspaceId, id).first<AdjustmentRow>();
    if (!row) throw new RequestError("not-found", 404);
    return asAdjustment(row);
  }

  async function submittedAdjustment(workspaceId: string, id: string) {
    const [record, submission] = await db.batch([
      select(workspaceId, id), db.prepare("SELECT 1 FROM adjustment_submissions WHERE id = ?").bind(id),
    ]);
    const row = record.results[0] as AdjustmentRow | undefined;
    if (!row && submission.results.length) throw new RequestError("adjustment-submission-gone", 410);
    return row;
  }

  async function reviewExisting(workspaceId: string, entry: Adjustment, submitted: Record<string, unknown>, next?: AdjustmentValues) {
    const { active, rows } = await loadWalletsForMovement(db, workspaceId);
    const row = rows.find(wallet => wallet.id === entry.wallet.id && wallet.currency === entry.currency && wallet.openingDate <= entry.effectiveDate);
    if (!active || !row) throw new RequestError("wallet-unavailable", 409);
    return reviewWalletEffects(db, workspaceId, active, [row], adjustmentEffects(entry), adjustmentEffects(next), submitted.confirmedBalances);
  }

  const target = `id = ? AND workspace_id = ? AND revision = ? AND ${writerStillActive}`;

  return {
    async read(id: string): Promise<AdjustmentDetails> {
      const actor = await requireActiveMembership(db, identity);
      const entry = await requireAdjustment(actor.workspaceId, id);
      const { results } = await db.prepare(`SELECT c.id AS correctionId, c.corrected_at AS correctedAt,
        c.previous_values AS previousValues, m.id, m.name, m.name_ar AS nameAr
        FROM adjustment_corrections c JOIN household_members m ON m.id = c.corrected_by
        WHERE c.adjustment_id = ? AND c.revision <= ? ORDER BY c.revision DESC`).bind(id, entry.revision)
        .all<Member & { correctionId: string; correctedAt: string; previousValues: string }>();
      return { ...entry, corrections: results.map(({ correctionId, correctedAt, previousValues, ...correctedBy }) => ({
        id: correctionId, correctedAt, correctedBy, previous: { ...JSON.parse(previousValues) as AdjustmentValues, wallet: entry.wallet },
      })) };
    },

    async lookupSubmission(key: string) {
      const actor = await requireActiveMembership(db, identity);
      const row = await submittedAdjustment(actor.workspaceId, await submissionRecordId("adjustment", actor, key));
      if (!row) throw new RequestError("not-found", 404);
      return asAdjustment(row);
    },

    async record(input: unknown, key: string | null) {
      const actor = await writer();
      if (!key) throw new RequestError("request");
      const submitted = bodyOf(input);
      const { walletId, currency, reviewedBalance, reviewedOn } = submitted;
      if (typeof walletId !== "string" || !walletId || (currency !== "USD" && currency !== "LBP") ||
        typeof reviewedBalance !== "string" || !isCalendarDate(reviewedOn)) throw new RequestError("request");
      const count = countFrom(submitted);
      const payload = JSON.stringify({ walletId, currency, reviewedBalance, reviewedOn, ...count });
      const id = await submissionRecordId("adjustment", actor, key);

      const replay = async () => {
        const row = await submittedAdjustment(actor.workspaceId, id);
        if (!row) return null;
        if (row.creationInput !== payload) throw new RequestError("adjustment-submission-used", 409);
        return asAdjustment(row);
      };

      async function review() {
        const { active, rows } = await loadWalletsForMovement(db, actor.workspaceId);
        if (!active) throw new RequestError("wallet-tracking-inactive", 409);
        const date = dateToday();
        const row = rows.find(wallet => wallet.id === walletId && !wallet.archived && wallet.openingDate <= date);
        if (!row) throw new RequestError("wallet-unavailable", 409);
        const wallet = walletFromRow(row);
        if (wallet.balance !== reviewedBalance || wallet.currency !== currency || date !== reviewedOn) {
          throw new StaleAdjustmentPreview({ balance: wallet.balance, currency: wallet.currency, date });
        }
        const next: AdjustmentValues = { ...countedValues(count, wallet.balance), wallet, currency: wallet.currency,
          effectiveDate: date, priorBalance: wallet.balance };
        return { next, ...reviewWalletEffects(db, actor.workspaceId, active, [row], [], adjustmentEffects(next), undefined) };
      }

      const existing = await replay();
      if (existing) return existing;
      let reviewed: Awaited<ReturnType<typeof review>>;
      try { reviewed = await review(); }
      catch (error) {
        const repeated = await replay();
        if (repeated) return repeated;
        throw error;
      }
      const { next } = reviewed;
      const [inserted] = await db.batch([
        db.prepare(`INSERT INTO adjustment_submissions (id) SELECT ? WHERE ${writerStillActive} AND ${reviewed.guard}
          ON CONFLICT DO NOTHING`).bind(id, actor.workspaceId, actor.id, ...reviewed.values),
        db.prepare(`INSERT INTO wallet_adjustments
          (id, workspace_id, wallet_id, currency, prior_balance, counted_amount, original_amount, reason, effective_date, recorder_id, created_at, creation_input)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
          .bind(id, actor.workspaceId, walletId, currency, next.priorBalance, next.countedAmount, next.originalAmount,
            next.reason, next.effectiveDate, actor.id, new Date().toISOString(), payload),
      ]);
      if (inserted.meta.changes) return requireAdjustment(actor.workspaceId, id);
      assertSameMembership(actor, await writer());
      const repeated = await replay();
      if (repeated) return repeated;
      await review();
      throw new RequestError("conflict", 409);
    },

    async correct(id: string, input: unknown) {
      const actor = await writer();
      const current = await requireAdjustment(actor.workspaceId, id);
      const submitted = bodyOf(input);
      const revision = requireReviewedRevision(submitted, current.revision);
      const { id: _id, revision: _revision, createdAt: _createdAt, recorder: _recorder, ...previous } = current;
      // Correct the original count against the balance reviewed for that count.
      const next = { ...previous, ...countedValues(countFrom(submitted), current.priorBalance) };
      const review = await reviewExisting(actor.workspaceId, current, submitted, next);
      const values = [id, actor.workspaceId, revision, actor.workspaceId, actor.id, ...review.values];
      if (next.countedAmount === previous.countedAmount && next.reason === previous.reason) {
        if (await db.prepare(`SELECT 1 FROM wallet_adjustments WHERE ${target} AND ${review.guard}`).bind(...values).first()) return current;
        throw new RequestError("conflict", 409);
      }
      const correctionId = crypto.randomUUID();
      const [history] = await db.batch([
        db.prepare(`INSERT INTO adjustment_corrections (id, adjustment_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM wallet_adjustments WHERE ${target} AND ${review.guard}`)
          .bind(correctionId, actor.id, new Date().toISOString(), JSON.stringify(previous), ...values),
        db.prepare(`UPDATE wallet_adjustments SET counted_amount = ?, original_amount = ?, reason = ?, revision = revision + 1
          WHERE id = (SELECT adjustment_id FROM adjustment_corrections WHERE id = ?)`)
          .bind(next.countedAmount, next.originalAmount, next.reason, correctionId),
        ...(review.restore ? [review.restore] : []),
      ]);
      if (!history.meta.changes) {
        assertSameMembership(actor, await writer());
        throw new RequestError("conflict", 409);
      }
      return { ...await requireAdjustment(actor.workspaceId, id), restoredWallets: review.restoredWallets };
    },

    async remove(id: string, input: unknown) {
      const actor = await writer();
      const current = await requireAdjustment(actor.workspaceId, id);
      const submitted = bodyOf(input);
      const revision = requireReviewedRevision(submitted, current.revision);
      const review = await reviewExisting(actor.workspaceId, current, submitted);
      const [removed] = await db.batch([
        db.prepare(`DELETE FROM wallet_adjustments WHERE ${target} AND ${review.guard}`)
          .bind(id, actor.workspaceId, revision, actor.workspaceId, actor.id, ...review.values),
        ...(review.restore ? [review.restore] : []),
      ]);
      if (!removed.meta.changes) {
        assertSameMembership(actor, await writer());
        throw new RequestError("conflict", 409);
      }
      return { deleted: true, restoredWallets: review.restoredWallets };
    },
  };
}
