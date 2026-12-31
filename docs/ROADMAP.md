# Masroufna product roadmap

Proposed implementation order. Each future feature will go through requirements clarification, a specification, a ticket breakdown, implementation, testing and code review before its scope is considered approved.

## Phase 1 — Financial recording and history (complete)

- Private Workspaces with Owner, Editor and Viewer access.
- Income and Expense recording in USD and LBP with confirmed exchange rates, Categories and Notes.
- Source-specific Corrections and confirmed deletion.
- Income and Expenses history with search, filters, summaries and pagination.
- Unified Transaction read model, All Transactions tab and context-aware add action.

The five [Transaction Ledgers tickets](tickets/README.md) are complete. All subsequent financial features can use the shared Transaction contract. [ADR 0006](adr/0006-share-transaction-read-model.md)

## Phase 2 — Financial management

| Order | Feature | Proposed scope |
| --- | --- | --- |
| 1 | Monthly Net Cash Flow (complete) | Add the selected month's Income, spending and surplus or deficit to Home, using the existing exact Transaction calculations. |
| 2 | Custom Categories (complete) | Manage personalized Income and Expense Categories for budgeting, filtering and reporting. |
| 3 | Wallets and Balances | Track actual USD and LBP balances, opening balances, Wallet-linked Transactions, transfers, currency exchange and balance adjustments. Define transfer rules before calculating balances. |
| 4 | Monthly Budgets | Set overall and Category spending limits and compare actual spending with the selected month's budget. |
| 5 | Recurring Bills and Planned Income | Schedule recurring obligations and expected receipts, track due dates and connect actual Payments or Income to their schedule. |
| 6 | [Debts and Loans](../.scratch/debts-and-loans/spec.md) | Track amounts owed and receivable in USD or LBP, with one optional due date, partial repayments and remaining balances. |
| 7 | Savings Goals | Set targets and deadlines, track contributions and progress, and define a protected emergency reserve. |
| 8 | Available Money | Calculate the money the household can spend today after accounting for Wallet balances, existing commitments and its protected reserve. |
| 9 | Financial Calendar | Show upcoming bills, expected Income, repayments and savings deadlines, with planned cash-flow projections based on scheduled amounts. |
| 10 | Notifications | Provide configurable bill, repayment, budget and goal reminders. |
| 11 | Monthly Reports and Analytics | Show period comparisons, Category and cash-flow trends, and Wallet and goal progress. Discuss CSV/PDF exports during specification. |
| 12 | Receipts | Attach receipts to the relevant Expense Payment and provide an accessible record archive. |

The order lets personalized Categories inform budgets, Wallet balances inform savings and affordability, recurring bills and debt obligations inform the financial calendar, and the calendar inform notifications. Wallets and Balances is the next financial feature. The other dashboard sections can grow as their underlying features become available.

### Account onboarding and app-wide feedback

Shared Action Feedback is complete and applies to meaningful actions in future features. Account onboarding and sign-in remains a proposed follow-up feature requiring requirements clarification.

| Feature | Proposed scope |
| --- | --- |
| Shared action feedback (complete) | Reusable animated top-center success messages and centered error and confirmation dialogs across existing and future meaningful app actions. See the [approved feature specification and six completed tickets](../.scratch/shared-action-feedback/spec.md) and [production design requirements](design/DESIGN_HANDOFF.md#production-design-requirements). |
| Account onboarding and sign-in | Provide real sign-in and self-service signup. A new user creates a private Workspace as its Owner, or accepts an invitation to join an existing Workspace as an Editor or Viewer. Build on the existing Members, Workspace Invitations, and role enforcement. Preserve existing accounts and financial history. Discuss authentication, account recovery, invitation onboarding, and Workspace lifecycle before implementation. The Mom, Dad, and Demo Viewer profiles serve local development and testing. |

## Phase 3 — Intelligent assistance and complete financial overview

| Order | Feature | Proposed scope |
| --- | --- | --- |
| 13 | Receipt scanning | Extract and suggest Expense details from an uploaded receipt for member review. |
| 14 | Ask Masroufna AI | Answer questions about Income, spending, budgets, goals, debts and Available Money, with traceable calculations based on the household's recorded data and member-supplied assumptions. [ADR 0002](adr/0002-calculate-advisor-affordability.md) |
| 15 | Full Dashboard | Integrate monthly cash flow, balances, budget progress, goals, upcoming commitments, trends and AI insights into the complete financial overview. |

## Decisions to clarify as features are specified

- Budget currency, rollover and how Category changes affect past budgets.
- Wallet transfer, multi-currency exchange and adjustment rules and the treatment of planned versus actual movements.
- Recurrence, reminders, planned Income and how recorded Payments settle obligations.
- Savings allocations, emergency reserves and the calculation of Available Money.
- Report exports, receipt storage, OCR and AI privacy, and notification delivery preferences.

These are future requirements decisions rather than implementation tickets. [Domain glossary](../GLOSSARY.md) · [Approved design handoff](design/DESIGN_HANDOFF.md)
