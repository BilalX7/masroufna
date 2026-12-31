# Masroufna — Software engineering interview handbook

This guide explains the project as it stands after Custom Categories Ticket 08, reviewed at `fade58b` and marked complete at `35382a7`. It is written for someone who wants to understand the implementation deeply enough to defend it in a software engineering interview.

Answers use the actual project terminology and distinguish an agreed decision from an inferred engineering rationale. The repository records concrete implementation decisions and alternatives in its ADRs, feature specifications, ticket learning notes and tests. Where a choice has no recorded rationale, the explanation is an engineering interpretation you can discuss with the interviewer.

## 1. Product and scope

### 1. Tell me about your project.

Masroufna is a private, bilingual personal and household finance web application designed for Lebanon. Members can record real Income and Expenses in USD and Lebanese pounds, review a shared transaction history, correct mistakes, categorize transactions and understand monthly cash flow. A Workspace defines whose records belong together, and roles determine which members can read, modify or manage those records.

Its distinctive engineering challenges are multi-currency correctness, historical reproducibility, household isolation, permission changes, concurrent updates and a usable Arabic right-to-left mobile experience.

The application uses React and TypeScript in the browser, a TypeScript Cloudflare Worker as the HTTP backend, and Cloudflare D1, a managed relational database based on SQLite. We use explicit business rules, SQL constraints, atomic database operations, integration tests and ticket-by-ticket review. An optional speech entry feature assists with filling Expense details for the member to review.

### 2. Why build it for Lebanon?

Households can receive Income in one currency and spend in another. The system needs to retain the original financial amount and its confirmed conversion rate. People also need to enter transactions in English or Lebanese Arabic and share the records with family members without handing everyone the same account or write privileges. These requirements shaped the domain model and UI from the first feature.

### 3. What have you built so far?

| Feature | Implemented capability |
| --- | --- |
| Expense entry | Record USD or LBP spending, payment date, payer, category and note. Assisted entry can suggest details. |
| Full Expenses History | Private history, filters, matching totals, corrections and confirmed deletion. |
| Workspace and Permissions | Solo or household Workspace onboarding, invitations, Owner/Editor/Viewer roles, removal and access changes. |
| Income Recording | Record received money, preserve its currency and rate, correct or delete mistaken entries. |
| Transaction Ledgers | Shared Transaction read model, All Transactions, Income and Expenses tabs, filtering and pagination. |
| Monthly Net Cash Flow | Selected month's Income, spending and net cash flow. |
| Custom Categories | Workspace-owned Expense and Income catalogs, create, assign, recognize, rename, customize, archive, restore, delete unused and quick-create during transaction entry. |

The eight Custom Categories tickets are complete and reviewed. Wallets and Balances is the next planned feature. The roadmap also contains Budgets, planned transactions, debts, savings goals, a financial calendar, reports, receipts and an AI advisor. These require their own specifications and implementation. [Roadmap](ROADMAP.md) · [Ticket learning notes](tickets/README.md)

### 4. What is the difference between cash flow and a wallet balance?

Net cash flow is the difference between recorded Income and spending during a selected period. For example, $1,000 of received Income and $650 of spending gives $350 of positive net cash flow for the month. Actual money currently held depends additionally on opening balances, prior-period activity, transfers, adjustments and the currency of each wallet. The project currently calculates recorded cash flow. The Wallets and Balances feature will introduce the additional domain rules for actual balances.

### 5. What is a Workspace?

A Workspace is the financial and permission boundary for one person or a household. Its members share records and two Category catalogs, one for Expenses and one for Income. Each Workspace has an Owner and can have Editors and Viewers. Older database tables use `household_id` for this boundary because the application started as a household tracker. That identifier continues to scope those records.

### 6. What are the three main engineering priorities?

1. Financial correctness. Retain original amounts, calculate exact conversions, and make corrections traceable.
2. Privacy. Authenticate identities, scope every financial access to the member's Workspace and enforce their current role.
3. Maintainability. Share contracts and calculations, model domain concepts explicitly, migrate existing data carefully and verify behavior through the public API.

Source for this section. [Domain glossary](../GLOSSARY.md) · [Initial Expense specification](../.scratch/expense-entry/spec.md)

## 2. Stack and application architecture

### 7. What stack does Masroufna use?

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React 19, TypeScript 5.9 | UI components, form state, rendering and typed contracts. |
| Styles and UI | Tailwind CSS 4, selected Radix-based components, Lucide icons, IBM Plex fonts | Layout, visual consistency, accessible controls, English and Arabic display. |
| Build and development | Vite 8, Cloudflare Vite plugin, Node.js, Wrangler | Local development, bundling, database migration commands and deployment tooling. |
| Backend | Cloudflare Workers, TypeScript | HTTP API, authentication verification, authorization, business rules and database access. |
| Database | Cloudflare D1, SQLite-based SQL | Persistent relational records, constraints, indexes, migration history and transactions. |
| Authentication | Cloudflare Access, `jose` | Email one-time PIN sign-in and backend verification of signed application tokens. |
| Financial calculation | `decimal.js`, integer and BigInt arithmetic | Precise currency conversion and aggregation. |
| Testing | Node test runner, strict assertions, Miniflare and browser checks | Unit tests, integration tests against local D1 and UI verification. |
| Optional transcription | OpenAI speech-to-text, browser speech recognition fallback | Convert speech into text that can help populate the Expense form. |

The exact dependency versions and scripts are in [package.json](../package.json).

### 8. What exactly is the backend? Is it Node.js?

The production backend is TypeScript code deployed to Cloudflare Workers. A Worker runs on Cloudflare's managed JavaScript runtime. When an HTTP request reaches the app, Cloudflare invokes the Worker's `fetch(request, env, ctx)` handler. Our handler checks identity, routes the request, calls domain functions and sends an HTTP response. `env.DB` gives the backend access to the database.

Node.js runs our development tools, build commands, test runner and scripts. The hosted HTTP server uses the Worker runtime and the standard Fetch API, with a small application-owned router. Express, NestJS and Next.js are unnecessary dependencies for the current API.

If the interviewer asks for the framework, say, “React for the frontend and a native Fetch API backend running on Cloudflare Workers.” [Worker entry point](../server/index.ts) · [HTTP routing](../server/http.ts) · [Cloudflare Fetch handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/fetch/)

### 9. What is serverless?

Serverless means the provider manages the infrastructure that runs application code. We deploy a Worker, configure its bindings and implement the behavior of each incoming request. Cloudflare manages the runtime and request execution. The application still has a server-side trust boundary, database, deployment configuration and operational responsibilities.

Do not keep authoritative business state in a global JavaScript variable. Different requests may run in different Worker instances. D1 stores durable records, so two members can access the same Workspace from different devices. [Workers execution model](https://developers.cloudflare.com/workers/reference/how-workers-works/)

### 10. How is the project structured?

```mermaid
flowchart LR
    Browser[React browser application] -->|HTTPS and JSON| Worker[Cloudflare Worker]
    Browser -->|Sign in| Access[Cloudflare Access]
    Access -->|Signed identity| Worker
    Worker --> HTTP[HTTP routing and validation]
    HTTP --> Domain[Workspace and financial services]
    Domain -->|Prepared SQL through DB binding| D1[(D1 database)]
    Domain -->|Optional audio transcription| Speech[Speech provider]
    Worker --> Assets[Built frontend assets]
```

| Directory | Purpose |
| --- | --- |
| `src/` | Browser views, forms, catalog context, API client, suggestions, localization and components. |
| `server/` | Trusted entry points, HTTP handling, identity, domain services and SQL operations. |
| `shared/` | Request/response contracts, money and date utilities, and shared domain vocabulary. |
| `db/migrations/` | Versioned database schema changes and data migrations. |
| `test/` | Unit and integration tests. |
| `docs/adr/` | Architecture Decision Records. |
| `.scratch/` | Feature specifications, ticket status and acceptance criteria. |
| `docs/design/` | Approved Lovable design reference, handoff and screenshots. |
| `docs/tickets/` | Reviewed implementation learning notes. |

From the frontend's perspective the API is same-origin. The built frontend and the HTTP API are served through the Worker deployment. [Cloudflare configuration](../cloudflare.config.ts) · [Frontend API client](../src/lib/api.ts)

### 11. Is it a monolith or microservices?

I would describe it as a modular monolith deployed on a serverless platform. One application deployment contains separately organized financial, permission, invitation and category modules. D1 is a managed data service, and Access and optional transcription are external services.

The module boundaries make it possible to test and change business behavior separately while keeping related financial writes and migrations coordinated. Cross-module operations, such as correcting an Expense and updating its Payment, can be performed in one database transaction. The decision to characterize it this way is inferred from the repository structure. No separate microservice architecture ADR was recorded.

### 12. Why React, TypeScript, Vite and Tailwind?

The original Expense specification explicitly chose these technologies. React's component and state model fits reusable transaction forms, interactive history and a shared catalog. TypeScript allows the frontend and backend to agree on request shapes, supported currencies, role names and transaction types. Vite builds the application and supports fast local iteration. Tailwind and the shared UI components help implement the approved design incrementally and consistently.

Those are engineering reasons inferred from their use here. The original specification does not record a comparative evaluation against Angular, Vue or other UI frameworks. TypeScript also has a boundary. Its types disappear at runtime, so requests still require server-side validation. [Expense specification](../.scratch/expense-entry/spec.md) · [Shared types](../shared/transactions.ts)

### 13. Why Cloudflare Workers and D1?

The original hosted proposal explicitly targeted the Cloudflare free plans together with Access email-code authentication. A small private household application can start with managed HTTP execution, a relational database and integrated authentication while minimizing infrastructure administration. The code uses standard HTTP types and SQL, and D1 works with the local testing tools.

Trade-offs include Cloudflare-specific bindings, database limits, request execution limits, and the need to understand D1's transaction and query behavior. The project would revisit the database and hosting choices if measured workload or product requirements exceeded those capabilities. The free-plan target is documented. Any broader performance or cost comparison with other providers would be inferred. [Hosted proposal](../.scratch/expense-entry/spec.md) · [D1 SQL transaction API](https://developers.cloudflare.com/d1/sql-api/sql-statements/)

### 14. Why did you avoid introducing a large backend framework or ORM?

The API's current needs are small enough for native request routing and explicit domain functions. Parameterized SQL keeps important authorization predicates, joins, uniqueness checks and conditional writes visible in the same operation. An ORM could help with repetitive queries and mapping, but the most important changes would still require careful transaction and concurrency design.

This rationale is inferred. The trade-off is that developers must maintain SQL, map result types and consistently reuse common checks. [HTTP router](../server/http.ts) · [Expense service](../server/household-expenses.ts) · [Category service](../server/workspace-categories.ts)

### 15. Is this REST?

The API is resource-oriented HTTP with REST-style routes. `GET` reads, `POST` creates, `PATCH` applies reviewed changes, and `DELETE` removes eligible resources. Responses are JSON, and errors use appropriate HTTP status codes. For example, `/api/expenses` records or retrieves expenses, `/api/transactions` retrieves the common read model, and `/api/categories` handles Category management. Editing a financial record goes through the existing Expense or Income resource because these have different write rules.

### 16. What happens from clicking Save Expense to seeing it in history?

1. The React form collects and validates the draft for immediate feedback.
2. The API client sends the required fields as JSON to the Worker.
3. The Worker verifies the authenticated identity and loads their active Membership.
4. The HTTP and domain code validate the payload, Workspace, writer role, amount, currency, date, rate, payer and category.
5. The database creates the Expense and Payment as one guarded atomic operation. The server returns an error if the operation could not legitimately create the record.
6. The browser updates the view by reading the relevant data again. History and totals use the persisted financial record.

```mermaid
sequenceDiagram
    participant UI as React form
    participant API as Worker
    participant DB as D1
    UI->>API: POST /api/expenses with reviewed fields
    API->>API: Verify Access identity and validate request
    API->>DB: Resolve active Membership
    API->>DB: Guarded Expense and Payment batch
    DB-->>API: Committed result or failure
    API-->>UI: JSON result or error
    UI->>API: Refresh relevant history and totals
```

[Expense form](../src/features/expenses/ExpenseForm.tsx) · [HTTP router](../server/http.ts) · [Expense service](../server/household-expenses.ts)

## 3. Database and modeling

### 17. Is D1 an SQL database? Is it SQLite?

Yes. Cloudflare D1 is a managed relational SQL database built on SQLite's query engine. SQL is the language we use to create tables and read or change rows. SQLite is the underlying database technology. Cloudflare provides the hosted D1 service and connects it to the Worker using an environment binding. The hosted backend uses the D1 API to execute SQL against persistent managed storage.

We use SQL statements such as `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `JOIN`, constraints, indexes and database transactions. D1 local development emulates a SQLite-backed database with the same general programming interface. [D1 overview](https://developers.cloudflare.com/d1/) · [D1 SQL statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/) · [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)

### 18. Why a relational database for financial records?

The domain has clear relationships. A Payment belongs to an Expense, a member belongs to a Workspace, a Correction belongs to its financial record and a Category belongs to a Workspace and transaction type. SQL lets us join these relationships, filter history efficiently and enforce constraints near stored data. Atomic writes are particularly useful when creating or correcting several related records.

This is an inferred rationale for the selected database. Other relational databases could support the same domain. A PostgreSQL architecture could offer different numeric types, policies, transaction controls and operational options. A document-oriented NoSQL database can support flexible record shapes and different access patterns, and many provide transactions as well. The structured financial relationships and joins in Masroufna are a natural fit for the chosen SQL model. At the current scope, the documented D1 hosting choice provides the required relational features.

### 19. What does the data model look like?

These are the major logical relationships. Names in parentheses reflect relevant database tables. Some cross-table Category and Workspace invariants are implemented by scoped queries and guarded writes. The diagram describes domain relationships, including the ones the service layer enforces.

```mermaid
erDiagram
    WORKSPACE ||--o{ MEMBERSHIP : includes
    WORKSPACE ||--o{ EXPENSE : owns
    WORKSPACE ||--o{ INCOME : owns
    WORKSPACE ||--o{ CATEGORY : defines
    WORKSPACE ||--o{ WORKSPACE_INVITATION : issues
    MEMBERSHIP ||--o{ EXPENSE : records
    MEMBERSHIP ||--o{ PAYMENT : pays
    MEMBERSHIP ||--o{ INCOME : records
    EXPENSE ||--|| PAYMENT : has
    EXPENSE ||--o{ EXPENSE_CORRECTION : retains
    EXPENSE ||--o| LEGACY_VOID : may_have
    INCOME ||--o{ INCOME_CORRECTION : retains
    CATEGORY ||--o{ EXPENSE : classifies
    CATEGORY ||--o{ INCOME : classifies
```

| Table | Important data and constraints |
| --- | --- |
| `workspaces` | Workspace identity. |
| `household_members` | Member ID, Workspace scope, sign-in identity, active state and Workspace role. Legacy naming is preserved. |
| `expenses` | Stable Expense ID, Workspace, category ID, original Recorder, note, creation timestamp, revision and legacy billing fields. |
| `payments` | Stable Payment ID, unique Expense ID, Payer, payment date, original amount, currency and confirmed LBP rate. |
| `income` | Stable Income ID, Workspace, Recorder, category, received date, original amount, currency, rate, note, creation timestamp and revision. |
| `expense_corrections`, `income_corrections` | Parent record ID, revision, previous values of changed fields, correcting member and timestamp. |
| `expense_voids` | Legacy Void reason, actor and timestamp. |
| `category_templates` | Starter Expense and Income definitions. |
| `workspace_categories` | Workspace-scoped stable category ID, type, labels, name normalization keys, appearance and archived state. |
| `pilot_invitations`, `workspace_invitations` | Hashed invitation token, intended identity, expiry and acceptance/withdrawal state. |

The actual schema is versioned under [database migrations](../db/migrations/).

### 20. Why separate Expenses and Payments?

An Expense represents the spending entry and its context. A Payment represents the actual payment event, including who paid, when and how much. Currently every Expense has exactly one Payment, with a unique Expense reference. ADR 0003 records the reason for this separation. A future wallet link can identify the Payment using its stable ID without replacing the Expense identity or restructuring every historical expense. It costs an additional join when reading a complete record. Saving changes affecting both happens atomically.

Income already represents a received money event and has its own stable financial identity. Separate Income and Expense types reflect their distinct rules. [ADR 0003](adr/0003-store-expenses-and-payments-separately.md)

### 21. Why use IDs instead of names as references?

Names can change. IDs let relationships stay stable when a user renames a Category or modifies its appearance. The category ID stays on financial records, so all of those records still belong to the same classification. New custom Category identities are generated independently of the name. Starter IDs are scoped by Workspace. The same principle keeps member attribution and payment identities stable.

### 22. Explain primary keys, foreign keys, unique constraints and indexes in the project.

- A primary key identifies a row. An Expense's ID identifies one Expense.
- Foreign keys enforce specified parent-child relationships. A Payment refers to an existing Expense, and financial records refer to membership or workspace records according to their schema.
- A unique constraint prevents competing rows with the same constrained identity or key. The unique Expense reference on Payment enforces the current one-payment rule. Category effective-name uniqueness and one active membership per sign-in identity are other examples.
- A check constraint restricts stored values, such as supported currency or Workspace roles.
- An index makes matching supported query predicates more efficient and can enforce uniqueness. It takes storage and adds work to writes.

Categories deliberately continue to use existing text references on Income and Expense sources. Their eligibility and deletion are enforced by Workspace- and type-scoped SQL and service rules. The strongest assurance for those references depends on all supported financial writes using these paths. [Migrations](../db/migrations/) · [Category server](../server/workspace-categories.ts)

### 23. What is database normalization? Have you normalized the schema?

Normalization reduces repeated facts and makes changes easier to keep consistent. Membership data has its own table. Categories store their current metadata once, and transactions carry their classification IDs. Expense context and payment details have separate rows with distinct responsibilities.

We also store original financial inputs and previous changed fields in Correction rows on purpose. Historical correction values are JSON because the set of fields changed varies by correction. That is a practical modeling choice. It simplifies capturing changes while making some historical queries, such as checking past Category references, more involved.

### 24. What is a database migration? How do you avoid losing old data?

A migration is a numbered SQL change applied to an existing schema in sequence. The application has evolved from household expense entry into a Workspace-based application with Income, transaction history and custom Categories. There are sixteen migration files through the current feature. The migration tests apply the real SQL in a local database, including fixtures representing schema states before a change.

For example, introducing arbitrary Income Categories required removing the older fixed-category restriction. The later migration rebuilt the Income and dependent Correction storage, copied the old rows and preserved their IDs, amounts, rates, revisions and history. Foreign key dependencies and the order of copying and removing tables matter. A successful migration leaves old records readable and usable by the new code.

[Migrations](../db/migrations/) · [Integration tests](../test/household-expenses.test.ts) · [Income category ticket](tickets/custom-categories/03-create-and-use-custom-income-categories.md)

### 25. How do you implement multi-tenancy?

Multiple Workspaces share a database. Financial rows carry the relevant workspace identifier, and every authorized service resolves the active Membership from the verified sign-in identity. Queries scope financial reads and writes using that Workspace. Joined records, such as Category and Member data, also have scoped matching rules. This makes the Workspace ID part of the access boundary, including when someone sends a guessed resource ID to the API.

This application-level tenant isolation is tested directly. SQL scope is a critical convention and requires continued care whenever adding a query. The current identity constraint permits one active Workspace membership per identity, and Workspace switching is future work. [Workspace membership service](../server/workspace-memberships.ts) · [Transaction service](../server/workspace-transactions.ts)

### 26. Why store money as text in the database?

The application accepts decimal amounts and rates as canonical strings. This keeps the persisted original decimal representation precise and avoids accidental binary floating-point arithmetic during transport or storage. SQLite has dynamic type behavior, so the financial calculation code deliberately parses and operates on exact representations. Text storage requires validation and dedicated numeric calculation. Ordinary lexicographical ordering of arbitrary decimal strings would give incorrect numeric order.

[Money utilities](../shared/money.ts) · [ADR 0001](adr/0001-preserve-payment-amounts-and-rate.md)

## 4. Financial business rules and correctness

### 27. What business rules do you enforce when recording an Expense or Income?

| Concern | Rule |
| --- | --- |
| Member | An active Owner or Editor can record or correct financial entries in their Workspace. |
| Amount | Positive validated decimal, at most twelve integer digits and two fractional digits. |
| Currency | USD or LBP. |
| Conversion | LBP requires a positive confirmed rate, with at most six fractional digits. USD contributes its original amount and has no LBP rate. |
| Expense Payer | Selected from eligible Workspace members. The Recorder comes from authenticated membership. |
| Category | New assignments use an active Category of the matching transaction type in the current Workspace. |
| Date | Store an actual calendar date. Income received dates cannot be in the future relative to Beirut. Expense date validation currently checks date validity. |
| History | Corrections retain changed previous values and original recording attribution. |
| Deletion | Confirm retrieval of the intended record and its revision, then remove the complete supported record atomically. |

Input validation lives in shared helpers and the trusted server. Database constraints and atomic conditions reinforce the relevant rules. [Shared money](../shared/money.ts) · [Calendar](../shared/calendar.ts) · [Expense server](../server/household-expenses.ts) · [Income server](../server/workspace-income.ts)

### 28. Why is JavaScript's normal `number` risky for financial arithmetic?

JavaScript numbers use binary floating point, which cannot represent every decimal value exactly. `0.1 + 0.2` produces `0.30000000000000004`. Small representation differences can become visible through repeated conversions, summing many values and rounding currency amounts. We parse amounts and rates into exact decimal representations and use controlled rounding. BigInt is used for exact integer and rational accumulation.

### 29. How does USD/LBP conversion work?

For each LBP record, preserve its original amount and the confirmed number of Lebanese pounds per US dollar. Divide the LBP amount by that rate to obtain the USD-equivalent amount. For USD records, the original dollar amount is already the equivalent. Example with a member-confirmed rate of 90,000 LBP per USD:

```text
Original Expense A     900,000 LBP
Confirmed rate          90,000 LBP / USD
USD equivalent          10.00 USD

Original Expense B         20.00 USD
Combined spending          30.00 USD
```

The rate of 90,000 is a suggested entry value from the original specification. Each member confirms their actual rate. The system preserves that historical input and does not update past conversions when the suggested default changes. ADR 0001 explicitly records this decision. [Money utilities](../shared/money.ts) · [ADR 0001](adr/0001-preserve-payment-amounts-and-rate.md)

### 30. Why use both `decimal.js` and BigInt arithmetic? Why round only once?

Individual transaction display uses controlled decimal arithmetic and half-up rounding. Aggregation goes further. USD amounts can be represented exactly in cents as integers. LBP conversions can be represented as rational numbers using scaled integer amounts and rates. The implementation groups amounts by rate and combines exact fractions with BigInt. It rounds the final displayed total once.

For example, 450 LBP at 90,000 LBP/USD equals $0.005. Each displayed transaction rounds to $0.01. Two such transactions together equal $0.01 exactly. Summing the two rounded row displays would produce $0.02. The correct aggregate follows the original stored values and rounds their combined result. The net amount also uses the exact underlying Income and Expense totals before rounding.

This makes reports stable across pagination and mixed confirmed rates. The cost is more specialized calculation code and the need for focused tests. [Money implementation](../shared/money.ts) · [Financial tests](../test/household-expenses.test.ts)

### 31. How do you handle Arabic numerals and invalid amounts?

The shared parsing utilities normalize supported Arabic and Persian digits, decimal and grouping conventions, trim input and validate the canonical representation. They accept valid positive amounts within the defined precision limits. Zero, negatives, unsupported currencies, excessive precision and exponent notation are invalid. The server repeats validation even when the browser already checked the field.

### 32. How do time zones affect monthly reports?

Financial dates are calendar dates in `YYYY-MM-DD` format. An Expense counts on its Payment Date, and Income counts on its received date. The created timestamp records when an entry was created and helps establish deterministic ordering. Calendar validation prevents impossible dates such as February 30. Beirut's time zone determines the relevant local day and month for defaults and the Income future-date check. Legacy Expense billing months describe the bill context and are preserved in applicable records. They do not determine the spending month.

[Calendar utilities](../shared/calendar.ts) · [Transaction projection](../server/transaction-sources.ts)

### 33. What is the difference between Payer and Recorder?

Suppose Dad pays the electricity bill and Mom records it. Dad is the Payer and Mom is the Recorder. Their identities mean different things, and the system preserves both. The user may select an eligible Payer. The server derives the Recorder from the current authenticated Membership. This makes future household attribution and wallet-related functionality more reliable.

### 34. What is a Correction? Why preserve previous values?

A Correction changes a saved financial entry and records the previous values of the changed fields, who made the change and when. For example, if Mom recorded $50 and Dad later verifies that it was $45, the current record becomes $45. History records Dad's correction, retains the previous $50 and continues to show Mom as original Recorder. Monthly totals use the current amount. A no-op edit creates no extra Correction. This improves traceability in a shared household. It increases stored data and requires a consistent update history.

[ADR 0004](adr/0004-preserve-values-on-correction.md) · [Correction display](../src/features/transactions/CorrectionHistory.tsx)

### 35. What is optimistic concurrency control?

Two members might load the same Expense at revision 3. The first changes the amount and saves, creating revision 4. The second submits a correction using revision 3. A conditional database operation checks the reviewed revision and rejects the stale request with HTTP 409. The second member reloads and reviews the latest record before retrying.

This is optimistic concurrency control. Each writer may proceed normally, but the write proves it still targets the version they reviewed. The correction row and source update share the same atomic operation. The database associates a unique Correction with the relevant revision and the update is gated on the specific inserted Correction. A losing writer cannot append a misleading correction or overwrite the winning update.

[Expense service](../server/household-expenses.ts) · [Income service](../server/workspace-income.ts) · [Revision parsing](../server/request-revision.ts)

### 36. What does ACID mean and how do you use it?

| Property | Application example |
| --- | --- |
| Atomicity | A new Expense and its Payment are committed together. If a statement fails, neither new row remains. |
| Consistency | Constraints and business conditions preserve valid record relationships and financial state. |
| Isolation | Concurrent guarded writes cannot both succeed using the same reviewed revision or remove the last active Category. |
| Durability | A committed record is durably persisted by the managed database and can be read in later requests. Recovery planning protects against additional operational failures. |

D1's `batch()` executes prepared statements together within one database transaction. We combine this facility with conditions on the write itself. Merely checking permission or revision before a later write would leave a window in which those facts could change. [D1 database API](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Integration tests](../test/household-expenses.test.ts)

### 37. What if the first SQL statement succeeds but the second fails?

A batch creating an Expense and Payment either commits both operations or rolls them back. In addition, the first insert has conditions for an authorized writer, eligible Payer and valid Category. The second insert is gated on the new Expense's existence. If a guard matches zero rows, the application detects the unsuccessful write and returns the appropriate error. This is important because a zero-row SQL operation can be technically successful without satisfying the requested business action.

### 38. Why permanently delete financial records? What happens to older Voids?

The agreed requirement is that members can remove mistaken or duplicate records from the live application. Confirmation identifies the reviewed record and revision. The Expense deletion removes its Payment, Correction rows and any legacy Void together. Income deletion similarly removes its record and dependent Corrections. Previously Voided Expenses remain readable as historical entries and contribute zero to spending. ADR 0005 explicitly records the retention trade-off. Backups taken earlier may contain deleted data and restoring one can reinstate it. [ADR 0005](adr/0005-permanently-delete-expenses.md)

### 39. What happens when a member who recorded an Expense is removed?

The application deactivates their Membership. Their historical financial attribution remains available because the membership identity is preserved. New financial requests require an active membership. When correcting an old record, retaining the former Payer or archived Category is valid for its historical attribution. Switching to a different Payer or Category must satisfy the current eligibility rules.

## 5. Transaction read model and query design

### 40. Why introduce a shared Transaction read model?

ADR 0006 establishes a unified representation for Income and Expense Payments. Earlier financial records already have stable identities and specialized write semantics. The common read model lets All Transactions, Income history, Expense history, monthly reporting and future analysis consume one contract and exact aggregation procedure. It includes a discriminating transaction type, a type-qualified ID, source details, currency, original amount, rate, USD equivalent, effective date, Recorder and revision.

This resembles separating read models from write models in a limited CQRS-style design. It is a computed projection over existing authoritative tables. There is no redundant Transaction table or event-sourcing infrastructure. Source-specific create, correction and deletion operations continue to apply their own domain rules. [ADR 0006](adr/0006-share-transaction-read-model.md) · [Shared contract](../shared/transactions.ts)

### 41. How do the All, Income and Expenses tabs work?

The server queries the appropriate sources and maps them into the common Transaction representation. It applies Workspace scope and selected filters, merges the matching rows, sorts by effective date, creation timestamp and type-qualified ID, calculates the matching totals, and returns a page. All includes both types, while the other tabs limit the result to their corresponding type. The frontend reuses history presentation, filters and navigation with context-specific actions.

### 42. How do search, filtering and pagination work?

The API supports month, transaction type, Category, Recorder, status where applicable and a case-insensitive substring search of Notes. Several filters run in SQL. The Note matching is done in application code for its chosen Unicode case behavior. The query calculates totals across the entire matching set, so a list page of 25 rows can still display the correct total for 100 matching rows. A cursor encodes deterministic ordering information for the next page.

The React history hook handles a short search debounce, prevents stale requests from replacing current results, deduplicates appended rows and resets pagination when filters change. The current pagination is a cursor over an in-memory sorted result after querying matching rows. A database-level keyset query would be necessary to avoid loading the whole matching set for large histories. [Transaction service](../server/workspace-transactions.ts) · [History hook](../src/features/transactions/useHistory.ts)

### 43. What is the time complexity and what happens with thousands of transactions?

For `n` matching source records, the present approach reads and projects the matching records, merges them, aggregates amounts and sorts them. Sorting is roughly O(n log n), and the matching rows require O(n) memory. The response itself stays limited to a page. This is a sensible scale trade-off for small household Workspaces, inferred from the design. There are no measured large-scale benchmarks in the delivered work.

At higher scale I would measure query row reads, latency and execution limits. Likely changes include indexed database-level cursor predicates, a unified SQL projection with ordering, date-range-specific aggregation and a strategy for exact financial totals that avoids scanning unneeded records. Multiple pages currently also lack a fixed snapshot across requests, so concurrent changes can affect what appears on later pages. [Transaction service](../server/workspace-transactions.ts)

### 44. How does Monthly Net Cash Flow reuse the history work?

The selected month's Income and non-Voided spending are calculated from the existing financial sources and exact money helpers. The signed difference supplies monthly surplus or deficit. The common representation ensures the dashboard and ledger apply the same conversions, date rules and exclusion of Voids. This keeps business math in a common trusted calculation path. [Monthly Net Cash Flow ticket](tickets/monthly-net-cash-flow/01-review-monthly-net-cash-flow.md)

## 6. Custom Categories — the most recent feature

### 45. Why move from fixed categories to Workspace-owned catalogs?

Starter categories cover general spending and income, but members need to adapt classification to their household. The feature creates separately managed Expense and Income catalogs scoped to each Workspace. Stable identities preserve data relationships. An Owner can personalize labels, icons and colors, while Editors can select eligible Categories when recording a transaction. The catalogs also prepare the domain for future Category-based budgets and reporting. [Custom Categories specification](../.scratch/custom-categories/spec.md)

### 46. How do Categories get created for a brand-new Workspace?

The database has starter Category templates, with 17 Expense and seven Income definitions. A database trigger seeds the new Workspace's catalog when the Workspace is inserted. Migration logic handles existing Workspaces and prevents reseeding from overwriting personalizations. The Category belongs to the Workspace/type, so another Workspace's changes do not alter it. [Migration files](../db/migrations/) · [Category catalog ticket](tickets/custom-categories/01-view-workspace-category-catalog.md)

### 47. How do you prevent duplicates, including English and Arabic labels?

The server trims and normalizes labels, using Unicode NFC and lowercase normalization for name matching. At least one language has a valid name. Where the other language is absent, the available name is used as the effective display name. Unique indexes enforce each effective localized name within the Workspace and transaction type. For example, a repeated English name with different casing conflicts, even if two requests arrive concurrently. The same name in another Workspace or the other catalog type is allowed. Archived Categories keep their names reserved. Appearance comes from defined icon and color palettes.

The UI can detect ordinary duplicates early, while the database is the authoritative uniqueness boundary. [Shared category rules](../shared/categories.ts) · [Category server](../server/workspace-categories.ts)

### 48. What happens if I rename Groceries to Food? What about old records?

The name and appearance change on the Category metadata. Its identity and type stay stable. Historical records and Correction references continue pointing to that same identity and display its current label. Financial values, dates and transaction revisions stay unchanged. This deliberately supports one current classification name across reporting and history. The trade-off is that the historical display reflects current category metadata. ADR 0007 records this behavior.

### 49. Why distinguish archive, restore and delete?

Archiving hides a Category from new assignments while retaining its metadata and references. Historical Transactions, Corrections and filters can still resolve archived Categories. Restoring returns it to active use. Permanent deletion is an Owner action available when no current Transaction or retained Correction references the Category and the active catalog minimum is respected. Each type must retain at least one active Category.

For example, you classified an old Expense as Pets and later corrected it to Groceries. Pets may have no current assigned records, but the saved previous category in Correction history still references it. Deleting Pets would break that historical classification, so the server rejects deletion until those retained references are gone. [ADR 0007](adr/0007-preserve-category-identities-and-references.md) · [Deletion ticket](tickets/custom-categories/07-permanently-delete-unused-categories.md)

### 50. What happens if an Owner archives a Category while an Editor saves an Expense using it?

Both operations enforce their business conditions at write time. If the Category is archived first, a new transaction assignment fails. If the Expense write completes first, the subsequent archive preserves the existing reference and hides the Category from future assignments. For permanent deletion, the same ordering matters. A completed new reference blocks deletion, while a completed deletion makes the new assignment invalid. The condition to retain at least one active Category is also checked atomically. Two simultaneous archive requests cannot remove the last two active Categories.

This is a concrete example of handling time-of-check/time-of-use races. The tests exercise concurrent requests and controlled pauses before database writes. [Archive ticket](tickets/custom-categories/06-archive-and-restore-categories.md) · [Category server](../server/workspace-categories.ts)

### 51. How does custom Category recognition work?

Expense suggestions receive the current active Workspace Expense catalog. The parser can match custom Category names in English and Arabic. Starter Category keyword rules are available when the starter names remain unchanged. Changing the name changes its recognition semantics, so renaming Groceries to Pets does not continue treating the old supermarket vocabulary as evidence for Pets. Changing the icon or color preserves the original keyword behavior. Ambiguous matches require user choice. The final API write validates the selected ID against the current catalog.

[Recognition ticket](tickets/custom-categories/04-recognize-custom-expense-categories.md) · [Suggestion parser](../src/features/expenses/expense-suggestions.ts)

### 52. How does quick-create from an Expense or Income form work?

An authorized Owner opens the existing Category creation form in a sibling dialog while the originating financial draft stays mounted. The shared creation request validates the type, names, uniqueness and current role. When creation succeeds, the catalog is updated and refreshed, and the new Category ID becomes the originating form's selection. The amount, date, rate, Note, Payer and other draft state survive. Cancel returns to the prior selection. The member then explicitly saves the financial entry.

The created Category is an independent saved catalog operation, so it remains if the member cancels the Transaction afterward. The review also checked inherited styling, Escape dismissal, focus restoration and mobile RTL. [Quick-create ticket](tickets/custom-categories/08-quick-create-categories-from-transaction-forms.md)

### 53. How do other members see Category changes? What if the network request fails?

The shared catalog provider maintains the current Workspace's catalog. After a successful mutation it can update local data immediately and fetch the authoritative catalog. Other instances obtain updated state through normal reads and refresh behavior, including focus-related updates. Server guards remain authoritative while a browser has stale data.

If a Category creation commits but its response is lost, retrying the same effective name may return a conflict. Unique SQL indexes prevent an accidental duplicate, and refreshing the catalog permits the existing Category to be selected. The app has no general live WebSocket synchronization or universal creation idempotency-key mechanism. [Catalog provider](../src/features/categories/WorkspaceCategories.tsx)

## 7. Authentication, authorization and security

### 54. What is the difference between authentication and authorization?

Authentication establishes an identity. Cloudflare Access verifies the email-based sign-in. Authorization decides whether that identified person can perform a particular action. Masroufna looks up their current active Membership, derives the Workspace scope and checks their role. An authenticated email with no matching Membership cannot read financial data.

### 55. How does authentication actually work?

1. The user opens the private app and signs in through the Cloudflare Access email PIN flow. The hosted Access policy controls eligible identities.
2. Access supplies a signed application JWT in the `Cf-Access-Jwt-Assertion` HTTP header.
3. The Worker uses `jose` and the configured Access issuer's signing keys to verify the token's signature, allowed RS256 algorithm, issuer, intended audience, expiry and required identity claims, including the application token type.
4. The server normalizes the verified email to its application identity and resolves the active Membership in D1.
5. It applies Workspace scope and operation-specific authorization.

An invalid token, invalid configuration or unapproved application audience cannot establish a session. [Identity implementation](../server/access-identity.ts) · [Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

### 56. What is JWT? Why verify it on the backend?

A JSON Web Token contains encoded claims and a cryptographic signature. The Access token identifies an authenticated user and the application for which access was granted. Its signature can be checked against the issuer's trusted public keys. The Worker also checks conditions such as expiration and audience, which prevents accepting a token signed for a different application or an expired token. Checking for the presence of a header alone would be insufficient, because a caller can create arbitrary HTTP headers. The token establishes identity, while the database supplies the current application role. [Access application token](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/)

### 57. What permission model do you use?

Role-based access control (RBAC) combined with Workspace scope.

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Read own Workspace finances and Category catalog | Yes | Yes | Yes |
| Record, correct, delete Income/Expenses | Yes | Yes | No |
| Assign active Categories when writing | Yes | Yes | No |
| Use financial speech assistance | Yes | Yes | No |
| Create, rename, restyle, archive, restore, delete eligible Categories | Yes | No | No |
| Invite, change roles and remove eligible non-owners | Yes | No | No |

One active Owner is retained. The current invitation and membership lifecycle supports Editors and Viewers. Ownership transfer and simultaneous membership in multiple Workspaces are currently outside the supported flow. The browser hides unavailable actions for usability and the server enforces permissions independently. [Membership service](../server/workspace-memberships.ts) · [Workspace ticket notes](tickets/README.md)

### 58. How does the system prevent IDOR or broken object-level authorization?

IDOR occurs when a caller supplies an object ID and obtains access without permission for that object. Suppose a member of Workspace A guesses an Expense ID belonging to Workspace B. The server derives A from the caller's verified identity and active Membership. Its query matches both the requested Expense ID and the authorized Workspace identifier. A write additionally checks authorization and the relevant business conditions. The API returns an appropriate scoped absence or denial, and exposes no financial row from B. Category IDs, member IDs, history filters and other financial operations also apply scope.

This is a major integration test category because a frontend-only test could miss direct HTTP access. [Expense and permission integration tests](../test/household-expenses.test.ts) · [OWASP IDOR prevention](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html)

### 59. What happens when a user's role changes during an open browser session?

The database is the authority for the active Membership and role on each protected financial request. A previously authorized Editor who becomes a Viewer cannot save a new financial write merely because their form is still open. Sensitive financial and Category operations include current membership or role conditions in the relevant SQL write. The frontend refreshes session state during its normal request and focus lifecycle and handles authorization failures. This closes the important stale-session and write-time race paths tested in the project.

### 60. How do invitations work securely?

Pilot invitations enable the approved identity to establish a Workspace and become its Owner. An existing Owner can create a Workspace invitation for an intended email as an Editor or Viewer. Tokens are random 32-byte secrets. Their SHA-256 hashes are stored in D1, together with the intended identity, expiry and lifecycle state. Links carry the raw token in a URL fragment, so the initial page HTTP URL excludes it. The browser subsequently submits it through the invitation flow.

Successful acceptance requires the authenticated intended identity, a valid unexpired invitation and applicable membership conditions. The database clock is used for the expiry check, and invitations have a seven-day lifetime. Acceptance is conditional and atomic, preserving the membership rules and token state under retries or simultaneous requests. An already-accepted invitation may return the existing eligible Membership. Removed access cannot be recovered by accepting the old invite again. There is also a separate hosted Access allowlist, so a Workspace invitation alone does not authorize the email at the Access gateway.

[Pilot invitations](../server/pilot-invitations.ts) · [Workspace invitations](../server/workspace-invitations.ts) · [Invitation link handling](../src/app/App.tsx)

### 61. How do you protect against SQL injection?

Use prepared SQL statements with parameter binding for caller-controlled values. For example, the following simplified query passes the identity and scope as data parameters.

```ts
const row = await db
  .prepare("SELECT id FROM expenses WHERE id = ? AND household_id = ?")
  .bind(expenseId, workspaceId)
  .first();
```

Statement structure and supported dynamic query choices come from controlled application logic. User input is bound as a parameter. SQL injection prevention and permission scope are separate protections. A parameterized query that omits the Workspace predicate could still expose another Workspace's records. [Service implementation](../server/household-expenses.ts)

### 62. What about CSRF, XSS and secrets?

| Concern | Current protection or design |
| --- | --- |
| CSRF | The same-origin application checks the origin of state-changing API requests. JSON mutation routes enforce the expected media type. |
| XSS | React renders normal user-entered labels and Notes as text, using its default escaping behavior. Supported rich HTML input is unnecessary for those fields. |
| Secrets | The OpenAI API key is a server binding and used by the Worker. The browser talks to our API. Hosted identity configuration and D1 bindings live on the server. |
| Cache privacy | Financial API responses use `no-store` cache directives. |
| Input abuse | Runtime validation of amount, date, field types, supported enums and bounded transcription input. |
| Accidental exposure | Private routes and API paths go through identity checks, and hosted preview access is disabled by configuration. |

These are implemented application controls. A comprehensive penetration test, formal threat model, dedicated app-level rate limiting and an independent security audit are additional maturity work. [HTTP protections](../server/http.ts) · [Hosted entry](../server/index.ts) · [Deployment configuration](../cloudflare.config.ts) · [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### 63. Why are there different HTTP status codes?

| Status | Reason in the API |
| --- | --- |
| 400 | Invalid submitted values or request format. |
| 401 | Verified authentication is required. |
| 403 | The identified caller is denied by application access or permission rules. |
| 404 | A resource is unavailable within authorized scope. |
| 409 | A stale revision, duplicate or other current-state conflict requires the caller to resolve it. |
| 413 | An audio request exceeds its supported size. |
| 415 | Unsupported media type. |
| 500 | Unexpected server error with a generic public response. |

Different error classes let the frontend guide recovery, refresh stale data and display localized feedback without leaking internal details. [HTTP handling](../server/http.ts) · [Request errors](../server/request-error.ts)

### 64. How do you authenticate during local development?

The local adapter gives developers fixed demo identities and a local identity-selection cookie with HttpOnly and SameSite Strict attributes. It is designed for a loopback-only development environment. The production entry point uses verified Cloudflare Access identities. Both entry points call shared backend routing and domain logic, so local development exercises business behavior through the HTTP boundary. The test suite also exercises the production identity verifier with controlled signed JWTs and mocked key retrieval. [Local backend](../server/local.ts) · [Production backend](../server/index.ts)

## 8. Frontend, language and the AI feature

### 65. How is frontend state managed?

React component state and hooks hold drafts, dialogs, navigation and filter state. A workspace-level context/provider shares Category catalog state and creation permissions. Small shared components handle reusable transaction actions, Category pickers, money display and dialogs. The API client makes typed HTTP requests, and server responses supply persisted financial facts. This avoids introducing another global state-management dependency for the current scope. The choice is inferred from the code organization.

### 66. How do you support Arabic and English?

The app uses centralized bilingual UI copy, language-aware rendering and document direction. English uses LTR and Arabic uses RTL with appropriate Arabic fonts. Currency codes and mixed-direction numeric amounts are formatted so they remain understandable. Input parsing accepts supported Arabic and Persian digits. Custom Category labels may be entered in either or both languages with a fallback display label. Responsive checks include English and Arabic on mobile and desktop.

[Localized copy](../src/i18n/copy.ts) · [Amount component](../src/components/Amount.tsx) · [Design handoff](design/DESIGN_HANDOFF.md)

### 67. How was the UI designed and implemented?

The product owner approved a Lovable prototype as the permanent visual reference. Its saved source, screenshots and design handoff guide production colors, typography, layout, responsive behavior and interactions. During implementation, the team adapts suitable visual patterns into the existing architecture. Domain rules and real API operations come from the approved product specification and tests. This gives the design reference a consistent role across incremental features. [Project agent instructions](../AGENTS.md) · [Design handoff](design/DESIGN_HANDOFF.md)

### 68. Does Masroufna use AI? How does the speech entry feature work?

Yes, there is optional speech-to-text assistance for Expense entry. The browser requests microphone permission and captures a short clip, with a recording limit of twelve seconds. If server transcription is configured, an authenticated Writer's audio is sent to the protected backend, which validates media type and size (up to 1 MiB) and calls OpenAI's transcription API using the `gpt-transcribe` model with a fifteen-second request timeout. The provider's text returns to the frontend. Browser speech recognition can be available as a fallback, and typed suggestions remain available.

The parser interprets normalized text into suggestions such as amount, currency and Category. The person reviews the suggestions, explicitly applies the desired details and then saves through the normal validated financial API. Audio is processed for transcription and the app does not persist the raw recording as a financial record. The external provider's handling is governed by that service's applicable terms and configuration. [Audio client](../src/expense-audio.ts) · [Transcription service](../server/expense-transcription.ts) · [Suggestion parser](../src/features/expenses/expense-suggestions.ts)

### 69. Why use a deterministic parser after transcription?

For a constrained financial entry workflow, parsing known number forms, currency cues and Category names is predictable and testable. Ambiguous information can be presented for review. The authenticated user authorizes the actual write, and the server still validates every submitted field. This design allows the speech provider to assist with the difficult recognition task while keeping amounts, identity, Category eligibility and financial calculations under controlled application rules.

### 70. How will the financial AI advisor work in the future?

ADR 0002 sets the architectural direction. A future advisor will interpret the member's question and explain a deterministic calculation based on household records and explicitly supplied assumptions. For an affordability question, the underlying calculation would need reliable balances, commitments and protected reserve rules. Missing inputs constrain what it can answer. This keeps calculation provenance supportable and makes it possible to verify the figures. The broader adviser feature appears later in the roadmap. [ADR 0002](adr/0002-calculate-advisor-affordability.md)

## 9. Testing and quality

### 71. What testing strategy do you use?

The project emphasizes observable behavior through public boundaries. Fast unit tests verify small pure logic, while a substantial integration suite tests API and real local database behavior together. Type checking and production builds detect additional failures. Browser walkthroughs verify interaction, layout and accessibility behavior that API tests cannot cover. Each ticket has acceptance criteria and review evidence.

| Level | Current example |
| --- | --- |
| Unit tests | Localized copy and deterministic Expense suggestion parsing, including custom Category recognition. |
| Integration tests | HTTP requests against the shared Worker service with fresh Miniflare D1 databases and actual migrations. |
| Production identity integration | Hosted Worker entry tested with signed JWT fixtures and controlled signing-key retrieval. |
| Database concurrency and regression tests | Concurrent duplicate creation, stale revision conflicts, authorization changes before writes, rollback and migration preservation. |
| Browser verification | Actual built UI and local Worker/D1 flows, responsive bilingual layouts, focus, cancellation and error paths. |
| Type checking | `tsc --noEmit` checks TypeScript contracts. |
| Build verification | `vite build` checks production bundling and asset integration. |

At the final Custom Categories review, the complete automated suite passed 97 tests, and type checking and the production build also passed. Browser checks are additional evidence. [Final ticket test summary](tickets/custom-categories/08-quick-create-categories-from-transaction-forms.md)

### 72. What frameworks do you use for tests, and how do you run them?

The automated suite uses Node's built-in `node:test` and `node:assert/strict`, plus Miniflare for local database behavior. Tests live in `test/expense-copy.test.ts`, `test/expense-suggestions.test.ts` and `test/household-expenses.test.ts`. You can run the repository commands from the project root.

```sh
npm test
npm run typecheck
npm run build
```

Using Node's built-in runner reduces extra test dependencies. The reason is inferred. These commands are separate checks, and the tests specifically use local controlled environments. [Package scripts](../package.json) · [Integration tests](../test/household-expenses.test.ts)

### 73. What is the difference between unit, integration and end-to-end tests?

A unit test exercises a focused piece of logic using controlled inputs. For example, a suggestion parser test can verify that a custom Arabic Category name is recognized. Integration tests verify that multiple real application parts work together. An HTTP request with a verified fixture identity can exercise role checks, input validation, SQL and calculation. An end-to-end browser flow goes through the rendered user experience, such as recording a Transaction, opening quick-create, saving a Category and verifying the saved result in history.

The browser checks vary by ticket. Some exercise the actual built client, Worker and local D1, with controlled faults or fixtures where needed. The temporary browser harnesses are additional verification outside the 97-test automated suite.

### 74. Why test with a real local database instead of mocking every query?

Many critical bugs depend on real SQL semantics. Examples include a unique constraint collision, a migration losing historical data, a write rolling back, a guarded update affecting zero rows or a deletion violating the active catalog minimum. Mocking the database response could accidentally encode the desired outcome without verifying the operation that enforces it. Miniflare provides an isolated local D1 environment, and tests apply the actual migration files to fresh databases. External services, such as transcription and key retrieval, use controlled responses so results remain repeatable. [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)

### 75. Explain the most important test cases in detail.

| Scenario | Expected result |
| --- | --- |
| Mixed USD/LBP amounts and different saved rates | Exact final totals, original values preserved and correct historical conversion. |
| Several sub-cent conversions | Aggregate rounds once after exact addition. |
| Same revision edited twice | One correction succeeds and the stale writer gets 409, with no orphaned history. |
| Second statement in a financial write fails | Transaction rollback leaves consistent records. |
| Guessed ID in another Workspace | No other Workspace's data is accessible or modified. |
| Viewer sends write directly to API | Request is rejected despite attempted bypass of UI controls. |
| Role or Category eligibility changes before commit | Guarded database write applies current conditions. |
| Two requests create the same localized Category | One stable Category, with the duplicate rejected. |
| Archive both remaining active Categories concurrently | At least one remains active. |
| Delete a Category referenced only by a Correction | Deletion is rejected and history remains readable. |
| More than 25 matching records | Paginated rows and totals across the full matched set stay correct. |
| Upgrade old Income schema | Existing IDs, original amounts, rates and Correction data survive migration. |
| Quick-create then cancel or retry | Financial draft stays intact, duplicate name is prevented and selected ID is correct after success. |

[Financial and permissions tests](../test/household-expenses.test.ts) · [Suggestion tests](../test/expense-suggestions.test.ts)

### 76. How do you test a race condition?

`Promise.all` starts competing operations, but tests also need control over their ordering. Selected regressions use a controlled database adapter that pauses a write before the actual batch, allows another request to change authorization or Category state, then resumes the first write. The test asserts which request succeeds, the failure status of the losing request and the actual persisted state. This distinguishes a correct pre-check from a correct write-time invariant.

### 77. What is TDD, and how do you use it?

Test-driven development proceeds in small red-green-refactor steps. Write a focused test that describes the next observable behavior and see it fail for the expected reason. Make the implementation work, observe the test passing, then improve structure while rerunning the tests. During ticket work, the project applies this to important behaviors and regressions, frequently at the HTTP or database boundary. The feature specification defines acceptance criteria and the implementation tests enforce the behavior. Browser design and interaction also require rendered checks.

### 78. Does passing 97 tests prove the application is secure and production-ready?

It demonstrates the specific behaviors exercised by those tests at that reviewed revision. The suite checks significant financial invariants, access boundaries and concurrency regressions. A production readiness assessment would additionally consider real device and network behavior, deployment configuration, provider availability, monitoring, capacity, backup routines and independent security assessment. The latest ticket's browser checks ran locally with fixtures. Live pilot and restore checks were performed earlier, and the latest reviewed feature's hosted deployment is not confirmed by the ticket review. [Final ticket](tickets/custom-categories/08-quick-create-categories-from-transaction-forms.md) · [Recovery evidence](recovery.md)

## 10. Engineering process and AI-assisted development

### 79. What process did you follow with the AI coding agent?

I use the AI agent in a structured software delivery workflow. I first clarify the product and domain with it, then approve the scope. The feature is described in a specification with concrete business rules, then broken into small vertical tickets. We implement one approved ticket at a time, using relevant existing code, focused tests, type checking and rendered UI checks. After implementation, independent reviews examine adherence to the specification and engineering standards. Findings are corrected and reviewed. Once a ticket is complete and reviewed, a learning note documents the changes, decisions, tests and uncertainties for me to study.

The workflow is built around Matt Pocock-style agent skills and the repository's own instructions. The user determines product direction and approves tickets. The coding agent helps carry out implementation and verification. [Project instructions](../AGENTS.md) · [Ticket notes index](tickets/README.md)

### 80. What happens before coding a feature?

The requirements clarification stage works through concrete scenarios and ambiguities. For Custom Categories, examples included whether names must be bilingual, what happens to old records after a rename, who can manage Categories, what archiving means and whether a historically referenced Category can be deleted. These decisions become explicit domain rules with acceptance criteria. The specification and ticket breakdown identify small deliverables in dependency order. The roadmap limits the current scope.

The Custom Categories feature also introduced ADR 0007 for the architectural decision to preserve stable identities and historical references. [Category specification](../.scratch/custom-categories/spec.md) · [ADR 0007](adr/0007-preserve-category-identities-and-references.md)

### 81. What are vertical slices and why use them?

A vertical slice delivers a usable behavior across the necessary layers. For example, “create and use a custom Expense Category” includes database schema support, Owner authorization, a creation API, the picker, Expense assignment and tests. This gives an end-to-end acceptance point. Later tickets add Income Categories, recognition, editing, archive/delete and quick-create while preserving existing behavior. Small slices make it easier to review and discover domain errors before accumulating a large change.

### 82. What are ADRs, specs, tickets and the glossary for?

| Artifact | Purpose |
| --- | --- |
| Glossary | Shared language for terms such as Payment, Recorder, Workspace, Correction and Transaction. |
| Feature specification | Defines requirements, rules, scope and acceptance criteria. |
| ADR | Records a significant architectural decision and its consequences. |
| Ticket | Identifies one implementable and reviewable slice of a feature. |
| AGENTS.md | Gives coding agents project-specific constraints and working instructions. |
| Learning note | Records what a completed ticket changed, how it works, why choices were made, what was tested and what remains uncertain. |
| Roadmap | Orders potential future features by product dependencies. |

The repository keeps these alongside source code so subsequent agent sessions and developers can recover the relevant decisions and context. [Glossary](../GLOSSARY.md) · [Roadmap](ROADMAP.md) · [ADRs](adr/) · [Ticket notes](tickets/README.md)

### 83. How do you prevent AI-generated code from breaking the project?

Use approved scope, explicit requirements, shared domain terminology, real regressions, type checks and reviews of actual diffs. Reuse the existing architecture and avoid unnecessary rewrites. Review the business invariants and error paths against the authoritative source. For UI work, compare the rendered result to the approved reference and exercise mobile and RTL states. An independent spec review checks the requested behavior. A separate standards review examines maintainability, correctness and implementation risk. Fix findings and rerun relevant checks.

### 84. Give an example when AI-generated implementation needed correction.

During Custom Categories Ticket 08, the initial quick-create dialog was portaled outside the signed-in shell. Browser testing exposed that it lost inherited design theme tokens. Another issue meant a single Escape could close both the Category dialog and its parent Transaction form. The implementation was adjusted to use sibling dialogs with isolated submissions and explicit dismissal/focus behavior while keeping the originating draft mounted. Independent reviews and responsive checks followed, including a later button interaction refinement.

The lesson is to verify actual rendered and interactive behavior in addition to API correctness. [Quick-create ticket and review](tickets/custom-categories/08-quick-create-categories-from-transaction-forms.md)

### 85. How do you explain your personal contribution honestly?

An appropriate interview answer is, “This is an AI-assisted project. I define the product, guide the agent through specifications and tickets, make or clarify decisions, review the outcomes and study the implementation. The agent contributes code, tests and documentation. I use code review and real integration checks to validate its changes, and I can trace the resulting behavior through the architecture and database.” Adapt this to the work you personally performed. Interviewers value the ability to explain, debug, change and defend what has been delivered. The ticket learning notes are designed to help you develop that understanding.

## 11. Deployment, recoverability and scaling

### 86. How does deployment work?

The local development setup uses Vite and a loopback-only local identity adapter. Database migrations can be applied locally through `npm run db:local`. The build compiles browser and Worker code for a Cloudflare deployment. Production configuration requires the D1 database and Access issuer/audience settings. The deployment script checks configuration, and the production Worker protects the private app and API paths. Hosted preview access is disabled.

The repository documents earlier hosted pilot verification and recovery rehearsals. New local implementation or a successful build by itself does not establish that the latest changes have been deployed. [Deployment script](../scripts/deploy.mjs) · [Configuration](../cloudflare.config.ts) · [Recovery](recovery.md)

### 87. What if the database is corrupted or accidentally deleted?

Data recovery is part of the design. The recovery document describes exporting schema and data to a private encrypted off-provider location, then rehearsing restoration into a separate empty database. It records verified local and hosted sample restores on December 11, 2026, including amounts, saved rates, Corrections and Voids. D1 also offers provider-managed point-in-time recovery. The application's backup retention and export schedule need to match its recovery objectives. Existing rehearsals demonstrate the recovery mechanism with sample records, and an automated regular export routine is not established by this evidence.

[Project recovery document](recovery.md) · [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)

### 88. What happens if an external service becomes unavailable?

Financial reads and writes depend on the database and authenticated access. Requests report failures and allow the browser to recover or retry as appropriate. Transcription is an optional assistance path with bounded audio size and timeout. Members can use typed or browser-supported entry when server transcription is unavailable. The core financial calculation and validation remain deterministic code. A valid uncommitted draft is maintained in supported failure paths. Offline, queued financial synchronization would require an additional design for authentication, conflict resolution and idempotency.

### 89. Is the API idempotent? What if the network loses a successful response?

Some operations have built-in protection. A Category's unique normalized names prevent duplicate creation on a repeated identical request. Invitation acceptance has conditional state and identity handling for repeats. Revision-based corrections reject stale submissions if an earlier one already succeeded. General financial `POST` requests generate new records, and a response lost after commit could lead to a duplicate on retry. The present application does not provide a universal idempotency key. If future requirements demand reliable automated retry, a client-generated operation identity with a scoped unique constraint and stored result can make a create request repeatable without a second financial record.

### 90. How would you scale the system?

I would begin with workload measurements. The stateless HTTP Worker can serve independent requests, but D1 has database-level limits, costs associated with queries, and finite throughput. Query complexity and the volume of matching financial records are more immediate concerns than decomposing the backend. Database-level pagination, appropriate indexes, carefully designed exact aggregation and measured caching of non-sensitive data could address those bottlenecks. Larger tenant counts or new workloads may justify a different database layout or a migration to a more suitable provider. The current stable domain contracts and versioned schema make such a change more structured. This is a prospective engineering answer, not a claim that these optimizations already exist.

### 91. What technical debt or limitations would you discuss with a staff engineer?

| Current choice or limitation | Potential response when supported by requirements or measurements |
| --- | --- |
| History retrieves all matching rows before in-memory pagination | Push page predicates and ordering into the database and preserve exact full-set totals. |
| Application-enforced Workspace/Category reference rules | Maintain shared scoped write paths, add regressions for new features, consider schema-level references in a future compatible migration. |
| One active Workspace membership per identity | Design explicit Workspace selection, membership scope and owner lifecycle if supporting multiple Workspaces. |
| Financial create requests can be retried after a lost response | Introduce scoped idempotency identities. |
| Directly hosted authentication and D1 bindings | Maintain tested provider adapters, portable domain code and recoverable exports; reassess if deployment needs change. |
| Current financial records model one Payment per Expense | Define installment and multi-payment rules before extending the relationship. |
| Browser/real-device coverage and hosted operational maturity | Expand repeatable UI coverage, deployment checks, monitoring, restore automation and security assessment as the pilot grows. |
| Hard deletion and older backups | Establish explicit backup retention and restore procedures that match privacy and recovery objectives. |

These are areas of current scope, architectural trade-offs or future engineering work. They are intentionally presented as interview discussion points grounded in the implemented mechanisms.

## 12. Every recorded architecture decision at a glance

| ADR | Decision to remember | Reason | Consequence |
| --- | --- | --- | --- |
| [0001](adr/0001-preserve-payment-amounts-and-rate.md) | Preserve original amount, currency and confirmed LBP rate | Reproducible historical conversions | Extra entry input; exact calculation logic. |
| [0002](adr/0002-calculate-advisor-affordability.md) | Future adviser uses household records and deterministic calculations with explicit assumptions | Traceable affordability figures | Incomplete inputs constrain answers. Future feature. |
| [0003](adr/0003-store-expenses-and-payments-separately.md) | Store Expense and its Payment separately with stable identities | Future Wallet links can refer to Payment | Join plus atomic cross-record writes. |
| [0004](adr/0004-preserve-values-on-correction.md) | Save previous changed values, actor and time atomically | Shared-household traceability | More retained data and history logic. |
| [0005](adr/0005-permanently-delete-expenses.md) | Confirm and permanently delete mistaken Expenses and dependents | Remove mistakes from live records | Older backups can retain the data. |
| [0006](adr/0006-share-transaction-read-model.md) | Share one Transaction read representation over original sources | Reuse ledger, report and future advisor math while retaining stable financial storage | Requires a common query/projection layer. |
| [0007](adr/0007-preserve-category-identities-and-references.md) | Stable Workspace Category IDs, current metadata, archive and reference-aware deletion | Personalization without losing historical classification | Deletion guards must inspect current and historical references. |

## 13. Practice explaining these five scenarios on a whiteboard

### Scenario A — Recording an LBP Expense

Dad paid 900,000 LBP. Mom records it under Groceries with a confirmed rate of 90,000 LBP/USD. Walk through React draft, authenticated API request, Workspace lookup, role and data validation, guarded Expense/Payment batch, and the $10 equivalent in monthly totals. Explain why the stored Recorder differs from the Payer, why the confirmed rate remains, and why half-up rounding is done at the aggregate boundary.

### Scenario B — Concurrent correction

Two Editors open revision 3. The first saves a correction to amount. The second tries to modify the Note of the same old revision. Explain the reviewed revision predicate, unique Correction row and atomic update, why the second gets 409 and how the member can review the new version.

### Scenario C — Category archival vs deletion

An Expense used Pets and was later corrected to Groceries. Explain the stable Category ID in the previous-values JSON. Archive Pets allows historical display and prevents new assignment. Deleting it is refused while the retained Correction points to it. Explain the role of a write-time existence check if another member is recording an Expense concurrently.

### Scenario D — Viewer tries to change another household's Income

Explain the distinction between the verified Access JWT identity, active Membership, Workspace scope and write permission. The viewer lacks writer permission. A guessed foreign object ID is also scoped away from their Workspace. These are server-side controls verified by direct API tests. Show why parameter binding addresses SQL injection and object scope addresses authorization.

### Scenario E — A member speaks in Lebanese Arabic

Explain microphone permission, short bounded capture, optional server transcription, deterministic suggestion parsing against active Category names, ambiguity, human review and the final normal Expense API. Show the separation between AI-assisted input, authorization and exact financial calculation.

## 14. Study sequence and code reading map

For each topic, trace the real implementation and then explain it in your own words without relying on the guide.

1. Read [the glossary](../GLOSSARY.md) and [ADRs](adr/) for the domain language and decision history.
2. Trace `src/features/expenses/ExpenseForm.tsx` and [src/lib/api.ts](../src/lib/api.ts) through [server/index.ts](../server/index.ts), [server/http.ts](../server/http.ts) and [server/household-expenses.ts](../server/household-expenses.ts).
3. Read one Expense/Payment schema migration and follow the [money utilities](../shared/money.ts). Try explaining why $0.005 + $0.005 totals $0.01.
4. Study [Access identity verification](../server/access-identity.ts), [Memberships](../server/workspace-memberships.ts) and [Workspace invitations](../server/workspace-invitations.ts).
5. Follow [transaction sources](../server/transaction-sources.ts), [transaction queries](../server/workspace-transactions.ts) and the shared history hook.
6. Follow [Category server](../server/workspace-categories.ts), [catalog context](../src/features/categories/WorkspaceCategories.tsx) and [quick creation](../src/features/categories/useQuickCategoryCreation.tsx). Explain one archive-versus-write race.
7. Open the [test suite](../test/household-expenses.test.ts) and match each important claim to its observed behavior. Run `npm test`, `npm run typecheck` and `npm run build` when developing.
8. Review the [ticket learning notes](tickets/README.md) and practice explaining the reviewed decisions, available evidence, limitations and the next planned feature.

You should be able to describe the product in one minute, draw its architecture and core table relationships, trace an HTTP write, explain the financial arithmetic, defend the main trade-offs and demonstrate how the tests exercise those rules.

## 15. Quick reference for interview terminology

| Term | Meaning in Masroufna |
| --- | --- |
| HTTP | The protocol the browser uses to request application resources and data from the backend. HTTPS adds encrypted transport. |
| API | The agreed way that application code communicates across a boundary. Our browser calls the HTTP API; the Worker calls D1 through its database binding. |
| JSON | A text format used to exchange structured request and response data. Financial decimal values are represented as strings in the relevant JSON contracts. |
| Runtime | The environment executing the code. The browser, Cloudflare Workers and Node.js development tools are separate runtime environments. |
| Framework | A reusable structure for building software. React structures the UI, while the backend uses Worker request handling and domain modules. |
| Binding | A configured connection or resource available to a Worker through its environment, such as `DB` or `ASSETS`. |
| SQL | A language for working with relational tables, data and constraints. |
| Schema | The structure of stored data, including tables, columns, relationships and indexes. |
| Query | A database operation requesting information or changing stored rows. |
| Database transaction | A group of database operations committed atomically. A financial Transaction is a domain concept representing Income or an Expense Payment. |
| RBAC | Role-based access control. Owner, Editor and Viewer determine permitted application operations within their Workspace. |
| Tenant | An isolated customer's or household's shared data scope, called a Workspace here. |
| JWT | Signed token containing claims, validated to establish the Access identity. |
| Hash | A fixed-length digest derived from some data. Invitation tokens are stored as SHA-256 hashes and matched by hashing presented tokens. |
| Optimistic concurrency | A conditional write that succeeds only if the reviewed revision or required current state still matches. |
| Idempotency | Repeating a request has the same intended effect as processing it once. This matters when a network failure makes a caller unsure whether a write succeeded. |
| DTO or API contract | A defined representation of exchanged data. The shared Transaction contract describes ledger rows. |
| Read model | A representation optimized for reading, projected from underlying authoritative sources. |
| Regression | A previously working behavior that becomes faulty after a change. |
| Fixture | Controlled test inputs or stored sample records used to establish known test conditions. |
| Test double | A controlled replacement for an external dependency, such as the transcription provider or signing-key retrieval. |
| Migration | A versioned transformation of existing database schema or data. |
| ADR | A record of a significant architecture decision and its rationale. |
