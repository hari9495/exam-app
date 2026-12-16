import { Prisma } from '@prisma/client';
import { fxRateFor } from '../expenses/setup.service';
import type { Tx } from '../org-structure/org-structure.service';

// Answer 3300 (7): a person paid in another currency. Pay is worked out in rupees first (calc.ts never sees the other
// currency, so PF, ESI, professional tax and income tax use rupee figures only); the net is then shown in the person's
// currency at the company's rate, and the payslip keeps the rate and its date.

/** Rupees for one unit of the currency on a date, from the company's rate table (either direction), or null. */
export async function rupeesPerUnit(tx: Tx, org: string, currency: string, on: string): Promise<{ rupees: Prisma.Decimal; rateDate: string } | null> {
  const direct = await fxRateFor(tx, org, currency, 'INR', on);
  if (direct) return { rupees: new Prisma.Decimal(direct.rate), rateDate: direct.rateDate };
  const inverse = await fxRateFor(tx, org, 'INR', currency, on);
  if (!inverse || new Prisma.Decimal(inverse.rate).lte(0)) return null;
  return { rupees: new Prisma.Decimal(1).div(inverse.rate).toDecimalPlaces(8), rateDate: inverse.rateDate };
}

/** The rupee net in the other currency (2 places, half up). The rupee figures themselves never change. */
export function netInCurrency(netRupees: Prisma.Decimal.Value, rupees: Prisma.Decimal.Value): Prisma.Decimal {
  return new Prisma.Decimal(netRupees).div(rupees).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
