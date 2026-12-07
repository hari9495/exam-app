-- YukthiX HR at the published price: ₹96 per employee a month (spec D18, YX-BILL-14; the website and the founder,
-- 4 Dec 2026). The launch row said ₹99. A price in force is never edited, only followed by a new one; this is a cut,
-- so it may start at once (YX-BILL-13). Minimum (₹499) and the USD price ($1) are unchanged.
INSERT INTO "product_prices" ("product_code", "currency", "unit_price", "minimum_monthly", "valid_from", "reason")
VALUES ('hrms', 'INR', 96, 499, DATE '2026-12-04', 'Published price: ₹96 per employee (spec D18)')
ON CONFLICT ("product_code", "currency", "valid_from") DO NOTHING;
