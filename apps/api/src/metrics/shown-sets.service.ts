import { BadRequestException, Injectable } from '@nestjs/common';
import { OrgSecretsCryptoService } from '@exam-platform/shared';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { comparable, sketchOf, tooClose, type PeopleSet } from './shown-sets';

const KEEP_DAYS = 30;
/** The most earlier results compared; a viewer past it is refused rather than compared against only some of them. */
export const SHOWN_CAP = 5000;

/**
 * Report builder part 3 (differencing): before a report or a filtered metric view returns figures, the people each
 * shown figure counted (the whole result and every shown group) are compared with what this viewer was shown in the
 * last 30 days. Two results whose people differ by fewer than the company's minimum are never both shown: the second
 * is refused. The same plan run again (data moved on since) is not compared with itself; a no-op condition changes
 * nothing because the people, not the plans, are compared.
 */
@Injectable()
export class ShownSetsService {
  constructor(private readonly crypto: OrgSecretsCryptoService) {}

  /**
   * Answer 3315 (2) follow-up: `extra` (last year's figures) never costs the viewer a result they could see before.
   * When the extras would trip the guard, the run is checked and stored without them; false says they were dropped.
   */
  async guardWithExtra(tx: Tx, c: CompanyContext, plan: unknown, sets: PeopleSet[], extra: PeopleSet[], min: number): Promise<boolean> {
    if (extra.length) {
      try {
        await this.guard(tx, c, plan, [...sets, ...extra], min);
        return true;
      } catch (e) {
        if (!(e instanceof BadRequestException)) throw e;
        // guard refuses before it stores anything, so the refused try leaves no sets the viewer never saw.
      }
    }
    await this.guard(tx, c, plan, sets, min);
    return !extra.length;
  }

  async guard(tx: Tx, c: CompanyContext, plan: unknown, sets: PeopleSet[], min: number): Promise<void> {
    if (!c.userId || !sets.length) return;
    const org = c.organizationId;
    // Security review MUST 1: one viewer's runs are compared one at a time, so two runs sent together cannot both pass.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${org}:${c.userId}`}))`;
    const key = new Map<string, string>();
    const hashOf = (emp: string) => key.get(emp) ?? key.set(emp, this.crypto.hmac('analytics.shown', `${org}:${emp}`)).get(emp)!;
    const mine = sets.map((s) => {
      const ids = [...new Set(s.people)];
      return { size: ids.length, span: s.span, sketch: sketchOf(ids.map(hashOf)) };
    });
    const planHash = this.crypto.hmac('analytics.shown.plan', `${org}:${JSON.stringify(plan)}`).slice(0, 64);
    const since = new Date(Date.now() - KEEP_DAYS * 86_400_000);
    const sizes = mine.map((m) => m.size);
    const earlier = await tx.analyticsShownSet.findMany({
      where: { organizationId: org, userId: c.userId, createdAt: { gte: since }, planHash: { not: planHash }, size: { gte: Math.min(...sizes) - min, lte: Math.max(...sizes) + min } },
      select: { size: true, span: true, sketch: true },
      orderBy: { createdAt: 'desc' },
      take: SHOWN_CAP + 1,
    });
    // Security review SHOULD 3: past the cap some earlier results would go unchecked, so the run is refused instead.
    if (earlier.length > SHOWN_CAP)
      throw new BadRequestException(`You have been shown more than ${SHOWN_CAP} similar results in the last ${KEEP_DAYS} days, too many to check this one against. Try again when older ones expire, or ask your admin.`);
    for (const m of mine)
      for (const e of earlier)
        if (Math.abs(e.size - m.size) < min && comparable(m.span, e.span) && tooClose(m.sketch, Buffer.from(e.sketch), min))
          throw new BadRequestException(
            `This result counts almost the same people as one you were shown before (fewer than ${min} people apart), so comparing the two could show a small group. Change the filters so the people differ by at least ${min}, or use the earlier result.`,
          );
    // Security review SHOULD 5: the whole company's expired rows go, not only this viewer's.
    await tx.analyticsShownSet.deleteMany({ where: { organizationId: org, createdAt: { lt: since } } });
    await tx.analyticsShownSet.createMany({ data: mine.map((m) => ({ organizationId: org, userId: c.userId!, planHash, span: m.span, size: m.size, sketch: m.sketch })) });
  }
}
