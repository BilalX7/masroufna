ALTER TABLE payments ADD COLUMN wallet_id TEXT REFERENCES wallets(id);
ALTER TABLE payments ADD COLUMN included_in_opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (included_in_opening_balance IN (0, 1));
CREATE INDEX payments_wallet ON payments(wallet_id);
