# Preserve original payment amounts and the confirmed exchange rate

Each v1 payment preserves one original amount and its currency, USD or LBP. An LBP payment also preserves its confirmed exchange rate, with 90,000 LBP per USD suggested at entry. Keeping this rate on the payment takes an extra value at entry, but keeps historical USD conversions reproducible when the default changes. A USD payment contributes its original amount directly.
