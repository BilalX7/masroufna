import { canManageExpenses, type Currency } from "../shared/expenses.ts";
import { validateSavingsGoal, type SavingsGoal, type SavingsGoals } from "../shared/savings-goals.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";

const goalFields = "id, name, target_amount AS targetAmount, currency, deadline, revision";
type GoalRow = Omit<SavingsGoal, "savedAmount">;
const asGoal = (row: GoalRow): SavingsGoal => ({ ...row, savedAmount: "0" });

async function requireGoalWriter(db: D1Database, identity: string | null) {
  const member = await requireActiveMembership(db, identity);
  if (!canManageExpenses(member.role)) throw new RequestError("forbidden", 403);
  return member;
}

function validatedGoal(input: unknown) {
  const result = validateSavingsGoal(input);
  if (result.error !== undefined) throw new RequestError(result.error);
  return result.value;
}

export async function listSavingsGoals(db: D1Database, identity: string | null): Promise<SavingsGoals> {
  const { workspaceId, id } = await requireActiveMembership(db, identity);
  const [workspaceResult, goalsResult] = await db.batch([
    db.prepare(`SELECT wallet_tracking_active AS trackingActive,
      (SELECT json_group_array(DISTINCT currency) FROM wallets WHERE workspace_id = ws.id AND archived = 0) AS currencies
      FROM workspaces ws WHERE id = ? AND EXISTS (${activeWorkspaceMember})`).bind(workspaceId, workspaceId, id),
    db.prepare(`SELECT ${goalFields} FROM savings_goals WHERE workspace_id = ? AND EXISTS (${activeWorkspaceMember})
      ORDER BY created_at DESC, id`).bind(workspaceId, workspaceId, id),
  ]);
  const workspace = workspaceResult.results[0] as { trackingActive: number; currencies: string } | undefined;
  if (!workspace) throw new RequestError("forbidden", 403);
  return {
    goals: (goalsResult.results as GoalRow[]).map(asGoal),
    fundingCurrencies: workspace.trackingActive ? JSON.parse(workspace.currencies) as Currency[] : [],
    trackingActive: workspace.trackingActive === 1,
  };
}

function readGoal(db: D1Database, actor: Membership, id: string) {
  return db.prepare(`SELECT ${goalFields}, creation_input AS creationInput FROM savings_goals
    WHERE workspace_id = ? AND id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(actor.workspaceId, id, actor.workspaceId, actor.id).first<GoalRow & { creationInput: string }>();
}

export async function createSavingsGoal(db: D1Database, identity: string | null, input: unknown, key: string | null) {
  const actor = await requireGoalWriter(db, identity);
  const goal = validatedGoal(input);
  if (!key) throw new RequestError("request");
  const id = await submissionRecordId("savings-goal", actor, key);
  const creationInput = JSON.stringify(goal);
  const inserted = await db.prepare(`INSERT INTO savings_goals (id, workspace_id, name, target_amount, currency, deadline, created_at, creation_input)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive} ON CONFLICT(id) DO NOTHING
    RETURNING ${goalFields}`)
    .bind(id, actor.workspaceId, goal.name, goal.targetAmount, goal.currency, goal.deadline,
      new Date().toISOString(), creationInput, actor.workspaceId, actor.id).first<GoalRow>();
  if (inserted) return asGoal(inserted);

  const current = await requireGoalWriter(db, identity);
  assertSameMembership(actor, current);
  const stored = await readGoal(db, actor, id);
  if (!stored) throw new RequestError("forbidden", 403);
  if (stored.creationInput !== creationInput) throw new RequestError("conflict", 409);
  const { creationInput: _, ...row } = stored;
  return asGoal(row);
}

export async function editSavingsGoal(db: D1Database, identity: string | null, id: string, input: unknown) {
  const actor = await requireGoalWriter(db, identity);
  const current = await readGoal(db, actor, id);
  if (!current) throw new RequestError("not-found", 404);
  const goal = validatedGoal(input);
  const revision = requireReviewedRevision(input, current.revision);
  const updated = await db.prepare(`UPDATE savings_goals SET name = ?, target_amount = ?, currency = ?, deadline = ?, revision = revision + 1
    WHERE workspace_id = ? AND id = ? AND revision = ? AND ${writerStillActive}
    RETURNING ${goalFields}`)
    .bind(goal.name, goal.targetAmount, goal.currency, goal.deadline, actor.workspaceId, id,
      revision, actor.workspaceId, actor.id).first<GoalRow>();
  if (!updated) {
    assertSameMembership(actor, await requireGoalWriter(db, identity));
    throw new RequestError("conflict", 409);
  }
  return asGoal(updated);
}
