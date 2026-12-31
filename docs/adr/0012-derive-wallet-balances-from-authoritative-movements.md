# Derive Wallet Balances from authoritative movements

Each Wallet Balance is calculated in its original currency from its Opening Balance and the current amounts of its applicable Income, Payments, Transfers, Currency Exchanges, and Balance Adjustments. Income and Payment records remain authoritative, and each Transfer or Currency Exchange represents one movement between two Wallets. Deriving balances from these records avoids maintaining a separate editable total that could diverge after Corrections or deletions. Changes that affect multiple Wallets are reflected together.

[Store Expenses and Payments separately](0003-store-expenses-and-payments-separately.md) · [Share a Transaction read model](0006-share-transaction-read-model.md) · [Distinguish Wallet Movements from cash flow](0009-distinguish-wallet-movements-from-cash-flow.md) · [Record Balance Adjustments as fixed movements](0010-record-balance-adjustments-as-fixed-movements.md)
