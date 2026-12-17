import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { canManageExpenses, isMonth } from "../shared/expenses.ts";
import { incomeNoteMaxLength, type Income } from "../shared/income.ts";
import { parseAmount, parseExchangeRate } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { requireActiveMembership, writerStillActive } from "./workspace-memberships.ts";

type IncomeRow = Omit<Income, "recorder"> & {
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
};

const entries = `SELECT i.id, i.original_amount AS originalAmount, i.currency, i.received_on AS receivedOn, i.note, i.rate,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr
  FROM income i JOIN household_members m ON m.id = i.recorder_id
  WHERE i.household_id = ?`;

function asIncome({ recorderId, recorderName, recorderNameAr, ...entry }: IncomeRow): Income {
  return { ...entry, recorder: { id: recorderId, name: recorderName, nameAr: recorderNameAr } };
}

function validateIncome(input: unknown, today: string): Omit<Income, "id" | "recorder"> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { currency, receivedOn, amount, note, rate: submittedRate } = input as Record<string, unknown>;
  if (currency !== "USD" && currency !== "LBP") throw new RequestError("currency");
  if (!isCalendarDate(receivedOn) || receivedOn > today) throw new RequestError("income-date");
  const originalAmount = parseAmount(amount);
  if (originalAmount === null) throw new RequestError("amount");
  const rate = currency === "LBP" ? parseExchangeRate(submittedRate) : null;
  if (currency === "LBP" && rate === null) throw new RequestError("rate");
  if (note != null && (typeof note !== "string" || note.trim().length > incomeNoteMaxLength)) {
    throw new RequestError("note");
  }
  return { currency, originalAmount, receivedOn, note: note?.trim() || null, rate };
}

export function workspaceIncome(db: D1Database, identity: string | null) {
  const requireMembership = () => requireActiveMembership(db, identity);

  return {
    async record(input: unknown): Promise<Income> {
      const actor = await requireMembership();
      if (!canManageExpenses(actor.role)) throw new RequestError("forbidden", 403);
      const now = new Date();
      const entry = validateIncome(input, dateToday(now));
      const id = crypto.randomUUID();
      const result = await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive}`)
        .bind(id, actor.workspaceId, actor.id, entry.originalAmount, entry.currency, entry.receivedOn, entry.note, now.toISOString(), entry.rate, actor.workspaceId, actor.id)
        .run();
      if (result.meta.changes === 0) throw new RequestError("forbidden", 403);
      const { workspaceId, role, ...recorder } = actor;
      return { ...entry, id, recorder };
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
    async lookup(id: string): Promise<Income> {
      const actor = await requireMembership();
      const row = await db.prepare(`${entries} AND i.id = ?`).bind(actor.workspaceId, id).first<IncomeRow>();
      if (!row) throw new RequestError("not-found", 404);
      return asIncome(row);
    },
  };
}
