ALTER TABLE wallet_transfers ADD COLUMN received_amount TEXT;
ALTER TABLE wallet_transfers ADD COLUMN received_currency TEXT CHECK (
  (received_amount IS NULL AND received_currency IS NULL)
  OR (received_amount IS NOT NULL AND received_currency IS NOT NULL AND received_currency IN ('USD', 'LBP') AND received_currency <> currency)
);
