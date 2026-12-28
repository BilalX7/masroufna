import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { expenseNoteMaxLength, expenseWriterRoles, type Currency, type Member } from "../shared/expenses.ts";
import { effectiveExchangeRate, parseAmount } from "../shared/money.ts";
import { transferEffects, type Transfer, type TransferCorrection, type TransferDetails, type TransferValues, type WalletMovementKind } from "../shared/transfers.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { assertSameMembership, requireActiveMembership, writerStillActive } from "./workspace-memberships.ts";
import { loadWalletsForMovement, reviewWalletEffects } from "./wallet-balances.ts";

type TransferFields = Omit<TransferValues, "from" | "to" | "exchange"> & {
  fromWalletId: string; toWalletId: string; receivedAmount?: string | null; receivedCurrency?: Currency | null;
};
export type TransferRow = TransferFields & Omit<Transfer, keyof TransferValues | "recorder"> & {
  fromName: string; toName: string; recorderId: string; recorderName: string; recorderNameAr: string; creationInput: string;
};

export const transferSource = `SELECT tr.id, tr.from_wallet_id AS fromWalletId, tr.to_wallet_id AS toWalletId,
  fw.name AS fromName, tw.name AS toName, tr.currency, tr.original_amount AS originalAmount, tr.effective_date AS effectiveDate,
  tr.received_amount AS receivedAmount, tr.received_currency AS receivedCurrency,
  tr.note, tr.revision, tr.created_at AS createdAt, tr.creation_input AS creationInput,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM wallet_transfers tr JOIN wallets fw ON fw.id = tr.from_wallet_id JOIN wallets tw ON tw.id = tr.to_wallet_id
  JOIN household_members m ON m.id = tr.recorder_id`;

function transferValues({ fromWalletId, toWalletId, currency, originalAmount, effectiveDate, note, receivedAmount, receivedCurrency }: TransferFields, fromName: string, toName: string): TransferValues {
  return { currency, originalAmount, effectiveDate, note, from: { id: fromWalletId, name: fromName }, to: { id: toWalletId, name: toName },
    ...(receivedAmount && receivedCurrency && { exchange: { receivedAmount, receivedCurrency,
      effectiveRate: effectiveExchangeRate(originalAmount, currency, receivedAmount) } }) };
}

export function asTransfer(row: TransferRow): Transfer {
  return { ...transferValues(row, row.fromName, row.toName), id: row.id, revision: row.revision, createdAt: row.createdAt,
    recorder: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr } };
}

function bodyOf(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  return input as Record<string, unknown>;
}

function transferInput(input: Record<string, unknown>, exchange: boolean) {
  const { fromWalletId, toWalletId, effectiveDate, note, afterOpeningCounts } = input;
  if (typeof fromWalletId !== "string" || !fromWalletId || typeof toWalletId !== "string" || !toWalletId || fromWalletId === toWalletId) {
    throw new RequestError("transfer-pair");
  }
  const amount = parseAmount(input.amount);
  if (amount === null) throw new RequestError("amount");
  const receivedAmount = exchange ? parseAmount(input.receivedAmount) : null;
  if (exchange && receivedAmount === null) throw new RequestError("exchange-received");
  const { sentCurrency, receivedCurrency } = input;
  if (exchange && !((sentCurrency === "USD" && receivedCurrency === "LBP") ||
    (sentCurrency === "LBP" && receivedCurrency === "USD"))) throw new RequestError("exchange-currency");
  if (!exchange && (input.receivedAmount !== undefined || sentCurrency !== undefined || receivedCurrency !== undefined)) throw new RequestError("request");
  if (!isCalendarDate(effectiveDate) || effectiveDate > dateToday()) throw new RequestError("transfer-date");
  if (note != null && (typeof note !== "string" || note.trim().length > expenseNoteMaxLength)) throw new RequestError("note");
  if (afterOpeningCounts !== undefined && typeof afterOpeningCounts !== "boolean") throw new RequestError("transfer-opening");
  return { fromWalletId, toWalletId, effectiveDate, originalAmount: amount, ...(receivedAmount && {
    receivedAmount, sentCurrency, expectedReceivedCurrency: receivedCurrency }),
    note: typeof note === "string" ? note.trim() || null : null, afterOpeningCounts };
}

async function reviewTransfer(db: D1Database, workspaceId: string, submitted: Record<string, unknown>, draft?: ReturnType<typeof transferInput>, current?: TransferRow) {
  const { active, rows } = await loadWalletsForMovement(db, workspaceId);
  if (!active) throw new RequestError("wallet-tracking-inactive", 409);
  const previous = current && asTransfer(current);
  let next: TransferValues | undefined;
  if (draft) {
    const from = rows.find(row => row.id === draft.fromWalletId);
    const to = rows.find(row => row.id === draft.toWalletId);
    if (!from || !to || (from.archived && current?.fromWalletId !== from.id) || (to.archived && current?.toWalletId !== to.id)) {
      throw new RequestError("wallet-unavailable", 409);
    }
    const exchange = draft.receivedAmount !== undefined;
    if (exchange && (from.currency !== draft.sentCurrency || to.currency !== draft.expectedReceivedCurrency)) {
      throw new RequestError("exchange-currency-changed", 409);
    }
    if (!exchange && from.currency !== to.currency) throw new RequestError("transfer-currency");
    const openingDate = from.openingDate > to.openingDate ? from.openingDate : to.openingDate;
    if (draft.effectiveDate < openingDate) throw new RequestError("transfer-date");
    const unchangedOccurrence = current?.effectiveDate === draft.effectiveDate && current.fromWalletId === from.id && current.toWalletId === to.id;
    if (draft.effectiveDate === openingDate && draft.afterOpeningCounts !== true && (!unchangedOccurrence || draft.afterOpeningCounts === false)) {
      throw new RequestError("transfer-opening");
    }
    next = transferValues({ ...draft, currency: from.currency, receivedCurrency: exchange ? to.currency : null }, from.name, to.name);
  }
  const beforeEffects = transferEffects(previous);
  const afterEffects = transferEffects(next);
  const ids = new Set([...beforeEffects, ...afterEffects].map(effect => effect.id));
  return { next, ...reviewWalletEffects(db, workspaceId, active, rows.filter(row => ids.has(row.id)),
    beforeEffects, afterEffects, submitted.confirmedBalances) };
}

export function workspaceTransfers(db: D1Database, identity: string | null, kind: WalletMovementKind = "transfer") {
  const exchange = kind === "exchange";
  async function writer() {
    const actor = await requireActiveMembership(db, identity);
    if (!expenseWriterRoles.some(role => role === actor.role)) throw new RequestError("forbidden", 403);
    return actor;
  }
  const selectTransfer = (workspaceId: string, id: string) => db.prepare(`${transferSource} WHERE tr.workspace_id = ? AND tr.id = ?
    AND tr.received_amount IS ${exchange ? "NOT " : ""}NULL`)
    .bind(workspaceId, id);
  async function submittedTransfer(workspaceId: string, id: string) {
    const [record, submission] = await db.batch([
      selectTransfer(workspaceId, id),
      db.prepare("SELECT 1 FROM transfer_submissions WHERE id = ?").bind(id),
    ]);
    const row = record.results[0] as TransferRow | undefined;
    if (!row && submission.results.length) throw new RequestError("transfer-submission-gone", 410);
    return row;
  }
  async function requireTransfer(workspaceId: string, id: string) {
    const row = await selectTransfer(workspaceId, id).first<TransferRow>();
    if (!row) throw new RequestError("not-found", 404);
    return row;
  }
  const target = `id = ? AND workspace_id = ? AND revision = ? AND ${writerStillActive}`;

  return {
    async read(id: string): Promise<TransferDetails> {
      const actor = await requireActiveMembership(db, identity);
      const row = await requireTransfer(actor.workspaceId, id);
      const { results } = await db.prepare(`SELECT c.id AS correctionId, c.corrected_at AS correctedAt, c.previous_values AS previousValues,
        m.id, m.name, m.name_ar AS nameAr, COALESCE(fw.name, df.name) AS fromName, COALESCE(tw.name, dt.name) AS toName
        FROM transfer_corrections c JOIN household_members m ON m.id = c.corrected_by
        LEFT JOIN wallets fw ON fw.id = json_extract(c.previous_values, '$.fromWalletId') AND fw.workspace_id = ?
        LEFT JOIN wallets tw ON tw.id = json_extract(c.previous_values, '$.toWalletId') AND tw.workspace_id = ?
        LEFT JOIN deleted_wallet_names df ON df.id = json_extract(c.previous_values, '$.fromWalletId') AND df.workspace_id = ?
        LEFT JOIN deleted_wallet_names dt ON dt.id = json_extract(c.previous_values, '$.toWalletId') AND dt.workspace_id = ?
        WHERE c.transfer_id = ? AND c.revision <= ? ORDER BY c.revision DESC`)
        .bind(actor.workspaceId, actor.workspaceId, actor.workspaceId, actor.workspaceId, id, row.revision)
        .all<Member & { correctionId: string; correctedAt: string; previousValues: string; fromName: string; toName: string }>();
      const corrections: TransferCorrection[] = results.map(({ correctionId, correctedAt, previousValues, fromName, toName, ...correctedBy }) =>
        ({ id: correctionId, correctedAt, correctedBy, previous: transferValues(JSON.parse(previousValues) as TransferFields, fromName, toName) }));
      return { ...asTransfer(row), corrections };
    },
    async lookupSubmission(key: string) {
      const actor = await requireActiveMembership(db, identity);
      const id = await submissionRecordId(kind, actor, key);
      const row = await submittedTransfer(actor.workspaceId, id);
      if (row) return asTransfer(row);
      throw new RequestError("not-found", 404);
    },
    async record(input: unknown, key: string | null) {
      const actor = await writer();
      if (!key) throw new RequestError("request");
      const submitted = bodyOf(input);
      const draft = transferInput(submitted, exchange);
      const payload = JSON.stringify(draft);
      const id = await submissionRecordId(kind, actor, key);
      const replay = async () => {
        const existing = await submittedTransfer(actor.workspaceId, id);
        if (!existing) return null;
        if (existing.creationInput !== payload) throw new RequestError("transfer-submission-used", 409);
        return asTransfer(existing);
      };
      const existing = await replay();
      if (existing) return existing;
      let review: Awaited<ReturnType<typeof reviewTransfer>>;
      try { review = await reviewTransfer(db, actor.workspaceId, submitted, draft); }
      catch (error) {
        const existing = await replay();
        if (existing) return existing;
        throw error;
      }
      const next = review.next!;
      // Keep only the opaque submission ID after deletion so a late retry cannot recreate the Transfer.
      const [inserted] = await db.batch([
        db.prepare(`INSERT INTO transfer_submissions (id) SELECT ?
          WHERE ${writerStillActive} AND ${review.guard} ON CONFLICT DO NOTHING`)
          .bind(id, actor.workspaceId, actor.id, ...review.values),
        db.prepare(`INSERT INTO wallet_transfers
          (id, workspace_id, from_wallet_id, to_wallet_id, currency, original_amount, effective_date, note, recorder_id, created_at, creation_input, received_amount, received_currency)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
          .bind(id, actor.workspaceId, next.from.id, next.to.id, next.currency, next.originalAmount, next.effectiveDate, next.note, actor.id,
            new Date().toISOString(), payload, next.exchange?.receivedAmount ?? null, next.exchange?.receivedCurrency ?? null),
      ]);
      if (inserted.meta.changes) return asTransfer(await requireTransfer(actor.workspaceId, id));
      assertSameMembership(actor, await writer());
      const repeated = await replay();
      if (repeated) return repeated;
      throw new RequestError("conflict", 409);
    },
    async correct(id: string, input: unknown) {
      const actor = await writer();
      const current = await requireTransfer(actor.workspaceId, id);
      const submitted = bodyOf(input);
      const revision = requireReviewedRevision(submitted, current.revision);
      const review = await reviewTransfer(db, actor.workspaceId, submitted, transferInput(submitted, exchange), current);
      const next = review.next!;
      const previous: TransferFields = { fromWalletId: current.fromWalletId, toWalletId: current.toWalletId,
        currency: current.currency, originalAmount: current.originalAmount, effectiveDate: current.effectiveDate, note: current.note,
        receivedAmount: current.receivedAmount, receivedCurrency: current.receivedCurrency };
      const values = [id, actor.workspaceId, revision, actor.workspaceId, actor.id, ...review.values];
      if (next.from.id === previous.fromWalletId && next.to.id === previous.toWalletId && next.originalAmount === previous.originalAmount &&
          (next.exchange?.receivedAmount ?? null) === previous.receivedAmount && next.effectiveDate === previous.effectiveDate && next.note === previous.note) {
        if (await db.prepare(`SELECT 1 FROM wallet_transfers WHERE ${target} AND ${review.guard}`).bind(...values).first()) return asTransfer(current);
        throw new RequestError("conflict", 409);
      }
      const correctionId = crypto.randomUUID();
      const [history] = await db.batch([
        db.prepare(`INSERT INTO transfer_corrections (id, transfer_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM wallet_transfers WHERE ${target} AND ${review.guard}`)
          .bind(correctionId, actor.id, new Date().toISOString(), JSON.stringify(previous), ...values),
        db.prepare(`UPDATE wallet_transfers SET from_wallet_id = ?, to_wallet_id = ?, currency = ?, original_amount = ?, effective_date = ?, note = ?,
          received_amount = ?, received_currency = ?, revision = revision + 1
          WHERE id = (SELECT transfer_id FROM transfer_corrections WHERE id = ?)`)
          .bind(next.from.id, next.to.id, next.currency, next.originalAmount, next.effectiveDate, next.note,
            next.exchange?.receivedAmount ?? null, next.exchange?.receivedCurrency ?? null, correctionId),
        ...(review.restore ? [review.restore] : []),
      ]);
      if (!history.meta.changes) {
        assertSameMembership(actor, await writer());
        throw new RequestError("conflict", 409);
      }
      return { ...asTransfer(await requireTransfer(actor.workspaceId, id)), restoredWallets: review.restoredWallets };
    },
    async remove(id: string, input: unknown) {
      const actor = await writer();
      const current = await requireTransfer(actor.workspaceId, id);
      const submitted = bodyOf(input);
      const revision = requireReviewedRevision(submitted, current.revision);
      const review = await reviewTransfer(db, actor.workspaceId, submitted, undefined, current);
      const [removed] = await db.batch([
        db.prepare(`DELETE FROM wallet_transfers WHERE ${target} AND ${review.guard}`)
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
