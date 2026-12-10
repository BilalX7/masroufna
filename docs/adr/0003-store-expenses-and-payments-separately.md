# Store expenses and payments separately

Each paid expense has one payment in v1. We store them as separate records with stable identities and save changes that affect both in one atomic operation. This adds a lookup when showing the complete expense, but lets future wallet links identify the payment without changing what the expense represents or migrating existing expense identities.
