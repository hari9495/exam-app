import { calculatePayslip } from './calc';
import { COMPONENTS, RULES, snapshot } from './regression/fixtures';
import { MissingRuleError, bonus, inForce, noLwf, noPt, runGolden, type GoldenCase } from '../statutory/evaluator';

// Answer 3304: (a) a state with no PT or LWF rule stops the person's pay with a plain message instead of leaving the tax
// out; a state with no such tax by law passes on its explicit no-tax rule. (b) The monthly statutory bonus tests the
// 21,000 eligibility on the full-month salary rate, not the month's wage after loss of pay; the amount stays on the wage.
const calc = (over: Parameters<typeof snapshot>[0]) => calculatePayslip(snapshot(over), RULES);
const profile = (ptState: string, lwfState: string | null) => ({ ...snapshot().profile, ptState, lwfState });

describe('a missing PT or LWF rule stops the pay (answer 3304 a)', () => {
  it('Kerala has PT by law but no rule: the calculation stops and names the state', () => {
    expect(() => calc({ profile: profile('IN-KL', null) })).toThrow(MissingRuleError);
    expect(() => calc({ profile: profile('IN-KL', null) })).toThrow(/no professional tax rule for Kerala \(IN-KL\) on 2026-10-31/);
  });
  it.each(['IN-BR', 'IN-JH', 'IN-ML', 'IN-TR', 'IN-MN', 'IN-NL', 'IN-PY', 'IN-PB', 'IN-CG', 'IN-GA'])('%s has no PT rule: blocked', (st) => {
    expect(() => calc({ profile: profile(st, null) })).toThrow(MissingRuleError);
  });
  it.each(['IN-HR', 'IN-KL', 'IN-GA', 'IN-MP', 'IN-CG'])('%s has an LWF Act but no rule: blocked with the LWF message', (st) => {
    expect(() => calc({ profile: profile('IN-KA', st) })).toThrow(/no labour welfare fund rule for .*\(IN-..\)/);
  });
  it('no state recorded at all is blocked too, and says so', () => {
    expect(() => calc({ profile: profile('', null) })).toThrow(/their state \(none is recorded\)/);
  });
  it('a state with no PT and no LWF by law (Uttar Pradesh) passes with no PT or LWF line', () => {
    const r = calc({ profile: profile('IN-UP', 'IN-UP'), period: { start: '2026-12-01', end: '2026-12-31', days: 31 }, segments: [{ ...snapshot().segments[0], from: '2026-12-01', to: '2026-12-31', state: 'IN-UP' }] });
    expect(r.lines.some((l) => /^pt$|lwf/.test(l.code))).toBe(false);
    expect(r.ruleVersions).toMatchObject({ 'IN.PT|IN-UP': '2025-v1', 'IN.LWF|IN-UP': '2014-v1' });
  });
  it('a state with LWF keeps charging it (Karnataka, December)', () => {
    const r = calc({ profile: profile('IN-KA', 'IN-KA'), period: { start: '2026-12-01', end: '2026-12-31', days: 31 }, segments: [{ ...snapshot().segments[0], from: '2026-12-01', to: '2026-12-31' }] });
    expect(r.lines.find((l) => l.code.includes('lwf_employee'))?.amount).toBe('50.00');
  });
  it('a weekly run that does not end the month carries no PT or LWF, so it is not blocked', () => {
    expect(() => calc({ profile: profile('IN-KL', 'IN-KL'), sub: { k: 1, final: false } })).not.toThrow();
  });
  it('the 20 no-LWF states have an explicit rule that charges none, marked to verify; LWF states are not "none"', () => {
    const none = ['IN-AN', 'IN-AR', 'IN-AS', 'IN-BR', 'IN-DH', 'IN-HP', 'IN-JK', 'IN-JH', 'IN-LA', 'IN-LD', 'IN-MN', 'IN-ML', 'IN-MZ', 'IN-NL', 'IN-PY', 'IN-RJ', 'IN-SK', 'IN-TR', 'IN-UK', 'IN-UP'];
    for (const st of none) {
      expect({ st, none: noLwf(RULES, st, '2026-12-31') }).toEqual({ st, none: true });
      const rs = inForce(RULES, 'IN.LWF', [st], '2026-12-31')!;
      expect(rs.verify).toBe(true);
      expect((rs as unknown as { source: string }).source.length).toBeLessThanOrEqual(500);
      expect((rs as unknown as { golden: GoldenCase[] }).golden.flatMap((g) => runGolden(rs, g))).toEqual([]);
    }
    for (const st of ['IN-KA', 'IN-MH', 'IN-TN', 'IN-WB', 'IN-DL']) expect({ st, none: noLwf(RULES, st, '2026-12-31') }).toEqual({ st, none: false });
    for (const st of ['IN-HR', 'IN-KL']) expect(inForce(RULES, 'IN.LWF', [st], '2026-12-31')).toBeNull();
    expect(noPt(RULES, 'IN-KL', '2026-12-31')).toBe(false);
  });
});

describe('monthly statutory bonus eligibility on the salary rate (answer 3304 b)', () => {
  const basicOnly = COMPONENTS.map((c) => (c.code === 'basic' ? c : { ...c, bonusWage: false }));
  const pay = (basic: string, lopDays: string, bonusRateOn?: 'last_day' | 'first_day' | 'highest_in_month', segments = [{ ...snapshot().segments[0], lines: [{ code: 'basic', monthly: basic }] }]) =>
    calculatePayslip(snapshot({ components: basicOnly, segments, attendance: { ...snapshot().attendance, lopDays }, options: { ...snapshot().options, bonusPayment: 'monthly', ...(bonusRateOn ? { bonusRateOn } : {}) } }), RULES).lines.find((l) => l.code === 'bonus');
  it('rate 22,000 with 6 days loss of pay (earned 17,742): not eligible', () => {
    expect(pay('22000', '6', 'last_day')).toBeUndefined();
  });
  it('before the setting reached the snapshot the earned wage was tested (kept so old payslips reproduce)', () => {
    expect(pay('22000', '6')).toBeDefined();
  });
  it('rate 20,000 with loss of pay: eligible, and the amount is on the earned wage capped at the ceiling', () => {
    const b = pay('20000', '6', 'last_day');
    expect(b).toBeDefined();
    expect(b!.amount).toBe(bonus(inForce(RULES, 'IN.BONUS', ['IN'], '2026-10-31')!, { bonusWage: '16129.03', rate: '0.0833', minWageMonthly: '0' }).monthly.toFixed(2));
  });
  it('a raise during the month: the company rule picks the rate (first day 20,000 eligible; last day 22,000 not)', () => {
    const segs = [
      { ...snapshot().segments[0], from: '2026-10-01', to: '2026-10-15', days: 15, lines: [{ code: 'basic', monthly: '20000' }] },
      { ...snapshot().segments[0], from: '2026-10-16', to: '2026-10-31', days: 16, lines: [{ code: 'basic', monthly: '22000' }] },
    ];
    expect(pay('', '0', 'first_day', segs)).toBeDefined();
    expect(pay('', '0', 'last_day', segs)).toBeUndefined();
    expect(pay('', '0', 'highest_in_month', segs)).toBeUndefined();
  });
  it('hourly or daily pay has no monthly rate: the earned wage is tested, as in the yearly bonus', () => {
    expect(pay('', '0', 'last_day', [{ ...snapshot().segments[0], payBasis: 'daily', rate: '600', lines: [] }])).toBeDefined();
  });
  it('the evaluator tests eligibilityWage when given and the wage otherwise', () => {
    const rs = inForce(RULES, 'IN.BONUS', ['IN'], '2026-10-31')!;
    expect(bonus(rs, { bonusWage: '18000', rate: '0.0833', minWageMonthly: '0', eligibilityWage: '22000' }).eligible).toBe(false);
    expect(bonus(rs, { bonusWage: '18000', rate: '0.0833', minWageMonthly: '0', eligibilityWage: '21000' }).eligible).toBe(true);
    expect(bonus(rs, { bonusWage: '22000', rate: '0.0833', minWageMonthly: '0' }).eligible).toBe(false);
  });
});
