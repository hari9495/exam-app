// Published prices (spec D18, YX-BILL-14; pricing doc E1/E2). One price per unit, a small monthly minimum per product.
// shortcut: prices live here as constants; move to the staff console's price list when the site reads it at build time.
export type Currency = 'INR' | 'USD';

export const PRODUCTS = [
  { key: 'hr', name: 'YukthiX HR', unit: 'employee', units: 'employees', min: { INR: 499, USD: 5 } },
  { key: 'hire', name: 'YukthiX Hire', unit: 'recruiter seat', units: 'recruiter seats', min: { INR: 999, USD: 10 } },
  { key: 'assess', name: 'YukthiX Assess', unit: 'test attempt', units: 'test attempts', min: { INR: 999, USD: 10 } },
] as const;

export type ProductKey = (typeof PRODUCTS)[number]['key'];
export const UNIT_PRICE: Record<Currency, number> = { INR: 96, USD: 1 };

/** Monthly price for one product: the number you buy times the unit price, at least the minimum. Buying none costs nothing. */
export function productMonthly(key: ProductKey, units: number, currency: Currency): number {
  const n = Math.max(0, Math.floor(Number.isFinite(units) ? units : 0));
  if (n === 0) return 0;
  const p = PRODUCTS.find((x) => x.key === key)!;
  return Math.max(n * UNIT_PRICE[currency], p.min[currency]);
}

export function monthlyTotal(units: Partial<Record<ProductKey, number>>, currency: Currency): number {
  return PRODUCTS.reduce((sum, p) => sum + productMonthly(p.key, units[p.key] ?? 0, currency), 0);
}

export function formatMoney(amount: number, currency: Currency): string {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
