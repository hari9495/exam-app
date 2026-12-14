import { Prisma } from '@prisma/client';

/** LRN-06: a training bond runs this many months from the day it is accepted. */
export const BOND_MONTHS = 12;

/**
 * YX-LC-06 / YX-LC-07 (M07 Q5): the pro-rata training-bond recovery for someone whose last day falls inside the bond:
 * the cost times the share of the bond's days not served. Zero once the bond has run its course (or before it began).
 */
export function bondDue(cost: Prisma.Decimal.Value, acceptedAt: Date, lastDay: string, months = BOND_MONTHS): Prisma.Decimal {
  const start = Date.UTC(acceptedAt.getUTCFullYear(), acceptedAt.getUTCMonth(), acceptedAt.getUTCDate());
  const endD = new Date(start);
  endD.setUTCMonth(endD.getUTCMonth() + months);
  const end = endD.getTime();
  const last = Date.parse(`${lastDay}T00:00:00Z`);
  if (last >= end || last < start) return new Prisma.Decimal(0);
  return new Prisma.Decimal(cost).mul(end - last).div(end - start).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
