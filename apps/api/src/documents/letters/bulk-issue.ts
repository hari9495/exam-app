import { HttpException, type Logger } from '@nestjs/common';

/**
 * The one bulk-issue loop for letters (template letters and payroll revision letters): each item is issued on its own,
 * so one failure never stops the rest; a refusal keeps its message, anything else a plain one (logged, never shown).
 */
export async function issueEach<T>(items: readonly T[], issue: (x: T) => Promise<unknown>, logger?: Logger, fallback = 'The letter could not be made.'): Promise<{ issued: number; failed: { item: T; message: string }[] }> {
  const out = { issued: 0, failed: [] as { item: T; message: string }[] };
  for (const x of items) {
    try {
      await issue(x);
      out.issued++;
    } catch (e) {
      if (!(e instanceof HttpException)) logger?.warn(`Bulk letter not issued: ${(e as Error).message}`);
      out.failed.push({ item: x, message: e instanceof HttpException ? e.message : fallback });
    }
  }
  return out;
}
