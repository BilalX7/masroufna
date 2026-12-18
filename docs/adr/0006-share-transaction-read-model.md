# Share a Transaction read model across Income and Expense Payments

Masroufna will expose Income entries and Expense Payments through a common Transaction read model for ledgers, reports, analytics, and the future advisor. The existing Income, Expense, and Payment records remain the authoritative sources, preserving stable identities for future Wallet links, confirmed rates, and Correction history. This requires a shared query and calculation layer, but avoids duplicating financial records or migrating their storage before Wallet and transfer requirements are settled. Voided Payments remain available for review and contribute nothing to financial totals.

[Separate Expense and Payment records](0003-store-expenses-and-payments-separately.md) · [Calculate affordability from household records](0002-calculate-advisor-affordability.md)
