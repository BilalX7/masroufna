ALTER TABLE income ADD COLUMN wallet_id TEXT REFERENCES wallets(id);
ALTER TABLE income ADD COLUMN included_in_opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (included_in_opening_balance IN (0, 1));
CREATE INDEX income_wallet ON income(wallet_id);
