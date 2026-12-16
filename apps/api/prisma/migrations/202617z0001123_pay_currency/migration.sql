-- Answer 3300 (7): a person may be paid in another currency (company setting payroll.pay_currency.enabled, off by
-- default). Pay is always worked out in rupees (PF, ESI, professional tax and income tax use only the rupee figures);
-- the payslip then keeps the net pay in the person's currency, with the rate and its date used.
ALTER TABLE "employments" ADD COLUMN "pay_currency" CHAR(3) NOT NULL DEFAULT 'INR';
ALTER TABLE "employments" ADD CONSTRAINT "employments_pay_currency_check" CHECK ("pay_currency" ~ '^[A-Z]{3}$');
ALTER TABLE "payslips" ADD COLUMN "pay_currency" CHAR(3);
ALTER TABLE "payslips" ADD COLUMN "net_in_pay_currency" DECIMAL(14,2);
ALTER TABLE "payslips" ADD COLUMN "fx_rate" DECIMAL(18,8);
ALTER TABLE "payslips" ADD COLUMN "fx_rate_date" DATE;
