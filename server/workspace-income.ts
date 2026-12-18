import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { canManageExpenses, isMonth, type Member } from "../shared/expenses.ts";
import { incomeNoteMaxLength, isIncomeCategory, type Income, type IncomeCorrection, type IncomeDetails } from "../shared/income.ts";
import { parseAmount, parseExchangeRate, usdEquivalent } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";

type IncomeRow = Omit<Income, "recorder" | "usdEquivalent"> & {
  revision: number;
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
};

const entries = `SELECT i.id, i.category, i.original_amount AS originalAmount, i.currency, i.received_on AS receivedOn, i.note, i.rate, i.revision,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM income i JOIN household_members m ON m.id = i.recorder_id
  WHERE i.household_id = ?`;

const reviewedIncomeTarget = `id = ? AND household_id = ? AND revision = ? AND ${writerStillActive}`;

function reviewedIncomeValues(id: string, actor: Membership, revision: number) {
  return [id, actor.workspaceId, revision, actor.workspaceId, actor.id];
}

function withUsdEquivalent(entry: Omit<Income, "usdEquivalent">): Income {
  return { ...entry, usdEquivalent: usdEquivalent(entry.originalAmount, entry.rate) };
}

function asIncome({ recorderId, recorderName, recorderNameAr, revision, ...entry }: IncomeRow): Income {
  return withUsdEquivalent({ ...entry, recorder: { id: recorderId, name: recorderName, nameAr: recorderNameAr } });
}

function validateIncome(input: unknown, today: string, savedRate: string | null = null): Omit<Income, "id" | "recorder" | "usdEquivalent"> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { currency, receivedOn, amount, category, note, rate: submittedRate } = input as Record<string, unknown>;
  if (currency !== "USD" && currency !== "LBP") throw new RequestError("currency");
  if (!isCalendarDate(receivedOn) || receivedOn > today) throw new RequestError("income-date");
  const originalAmount = parseAmount(amount);
  if (originalAmount === null) throw new RequestError("amount");
  const rate = currency === "LBP" ? (submittedRate === undefined ? savedRate : parseExchangeRate(submittedRate)) : null;
  if (currency === "LBP" && rate === null) throw new RequestError("rate");
  if (!isIncomeCategory(category)) throw new RequestError("income-category");
  if (note != null && (typeof note !== "string" || note.trim().length > incomeNoteMaxLength)) {
    throw new RequestError("note");
  }
  return { category, currency, originalAmount, receivedOn, note: note?.trim() || null, rate };
}

function previousValuesOfCorrection(current: Income, next: ReturnType<typeof validateIncome>): IncomeCorrection["previousValues"] {
  const previous: IncomeCorrection["previousValues"] = {};
  if (current.originalAmount !== next.originalAmount || current.currency !== next.currency) {
    previous.original = { originalAmount: current.originalAmount, currency: current.currency };
  }
  if (current.rate !== next.rate) previous.rate = current.rate;
  if (current.category !== next.category) previous.category = current.category;
  if (current.receivedOn !== next.receivedOn) previous.receivedOn = current.receivedOn;
  if (current.note !== next.note) previous.note = current.note;
  return previous;
}

export function workspaceIncome(db: D1Database, identity: string | null) {
  const requireMembership = () => requireActiveMembership(db, identity);
  async function requireWriter() {
    const actor = await requireMembership();
    if (!canManageExpenses(actor.role)) throw new RequestError("forbidden", 403);
    return actor;
  }

  async function getIncome(workspaceId: string, id: string) {
    const row = await db.prepare(`${entries} AND i.id = ?`).bind(workspaceId, id).first<IncomeRow>();
    if (!row) throw new RequestError("not-found", 404);
    return row;
  }

  async function rejectMutation(): Promise<never> {
    await requireWriter();
    throw new RequestError("conflict", 409);
  }

  return {
    async record(input: unknown): Promise<Income> {
      const actor = await requireWriter();
      const now = new Date();
      const entry = validateIncome(input, dateToday(now));
      const id = crypto.randomUUID();
      const result = await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, category)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive}`)
        .bind(id, actor.workspaceId, actor.id, entry.originalAmount, entry.currency, entry.receivedOn, entry.note, now.toISOString(), entry.rate, entry.category, actor.workspaceId, actor.id)
        .run();
      if (result.meta.changes === 0) throw new RequestError("forbidden", 403);
      const { workspaceId, role, ...recorder } = actor;
      return withUsdEquivalent({ ...entry, id, recorder });
    },
    async list(month: string): Promise<Income[]> {
      const actor = await requireMembership();
      if (!isMonth(month)) throw new RequestError("month");
      const { results } = await db.prepare(`${entries}
        AND i.received_on BETWEEN ? AND ?
        ORDER BY i.received_on DESC, i.created_at DESC, i.id DESC`)
        .bind(actor.workspaceId, `${month}-01`, `${month}-31`).all<IncomeRow>();
      return results.map(asIncome);
    },
    async lookup(id: string): Promise<IncomeDetails> {
      const actor = await requireMembership();
      const row = await getIncome(actor.workspaceId, id);
      const { results } = await db.prepare(`
        SELECT c.id AS correctionId, c.corrected_at AS correctedAt, c.previous_values AS previousValues,
          m.id, m.name, m.name_ar AS nameAr
        FROM income_corrections c JOIN household_members m ON m.id = c.corrected_by
        WHERE c.income_id = ? AND c.revision <= ?
        ORDER BY c.revision DESC`).bind(id, row.revision)
        .all<Member & { correctionId: string; correctedAt: string; previousValues: string }>();
      return { ...asIncome(row), revision: row.revision, corrections: results.map(({ correctionId, correctedAt, previousValues, ...correctedBy }) => ({
        id: correctionId, correctedAt, correctedBy, previousValues: JSON.parse(previousValues) as IncomeCorrection["previousValues"],
      })) };
    },
    async delete(id: string, input: unknown): Promise<void> {
      const actor = await requireWriter();
      const row = await getIncome(actor.workspaceId, id);
      const revision = requireReviewedRevision(input, row.revision);
      const result = await db.prepare(`DELETE FROM income WHERE ${reviewedIncomeTarget}`)
        .bind(...reviewedIncomeValues(id, actor, revision)).run();
      if (result.meta.changes === 0) await rejectMutation();
    },
    async correct(id: string, input: unknown): Promise<Income> {
      const actor = await requireWriter();
      const row = await getIncome(actor.workspaceId, id);
      const revision = requireReviewedRevision(input, row.revision);
      const current = asIncome(row);
      const now = new Date();
      const next = validateIncome(input, dateToday(now), current.rate);
      const previous = previousValuesOfCorrection(current, next);
      const targetValues = reviewedIncomeValues(id, actor, revision);
      if (Object.keys(previous).length === 0) {
        const unchanged = await db.prepare(`SELECT 1 FROM income WHERE ${reviewedIncomeTarget}`).bind(...targetValues).first();
        return unchanged ? current : rejectMutation();
      }

      // The batch can update Income only if it appended a Correction for the reviewed revision.
      const correctionId = crypto.randomUUID();
      const [history] = await db.batch([
        db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM income WHERE ${reviewedIncomeTarget}`)
          .bind(correctionId, actor.id, now.toISOString(), JSON.stringify(previous), ...targetValues),
        db.prepare(`UPDATE income SET original_amount = ?, currency = ?, received_on = ?, note = ?, rate = ?, category = ?, revision = revision + 1
          WHERE id = (SELECT income_id FROM income_corrections WHERE id = ?)`)
          .bind(next.originalAmount, next.currency, next.receivedOn, next.note, next.rate, next.category, correctionId),
      ]);
      if (history.meta.changes === 0) return rejectMutation();
      return withUsdEquivalent({ ...current, ...next });
    },
  };
}
