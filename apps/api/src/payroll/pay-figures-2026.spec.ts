import { readFileSync } from 'fs';
import { join } from 'path';
import { calculatePayslip, ruleParts } from './calc';
import { COMPONENTS, RULES, snapshot } from './regression/fixtures';
import { projectTax, type TaxInputs, type ThisMonth } from './tax';
import { checkShape, due, hraExempt, inForce, loanPerquisite, runGolden, taxDeduction, type GoldenCase, type RuleSet } from '../statutory/evaluator';

// Answer 3276 (payroll-figures-check-2026-12.md): EDLI 25,000, September 2026 PF split by days, the September ECR date,
// the 2,00,000 loan limit, the employer NPS cap and the 8 HRA cities. All new versions are marked to verify.
const TAX: RuleSet[] = [...RULES, ...(JSON.parse(readFileSync(join(__dirname, '..', 'statutory', 'packs', 'in-tax.json'), 'utf8')) as { ruleSets: RuleSet[] }).ruleSets];
const basicOnly = COMPONENTS.map((c) => (c.code === 'basic' ? c : { ...c, pfWage: false }));
const SEP = { start: '2026-09-01', end: '2026-09-30', days: 30 };
const seg = (from: string, to: string, days: number, basic: string) => ({ ...snapshot().segments[0], from, to, days, lines: [{ code: 'basic', monthly: basic }] });
const slip = (segments: ReturnType<typeof seg>[], period = SEP, rules: RuleSet[] = RULES) => {
  const r = calculatePayslip(snapshot({ period, components: basicOnly, segments }), rules);
  const at = (code: string) => r.lines.find((l) => l.code === code)?.amount ?? '0.00';
  return { employee: at('pf_employee'), eps: at('eps_employer'), edli: at('edli_employer'), lines: r.lines, versions: r.ruleVersions };
};

describe('IN.PF 2026-v3: EDLI on the 25,000 ceiling from 17 Sep 2026', () => {
  it('the correction wins over 2026-v2 from the same date and is still to verify', () => {
    const rs = inForce(RULES, 'IN.PF', ['IN'], '2026-10-31')!;
    expect(rs).toMatchObject({ version: '2026-v3', verify: true, values: expect.objectContaining({ wageCeiling: '25000', edliCeiling: '25000' }) });
    expect(rs.values.edliCeiling).not.toBe(inForce(RULES.filter((r) => r.version !== '2026-v3'), 'IN.PF', ['IN'], '2026-10-31')!.values.edliCeiling);
  });
  it('October 2026, basic 30,000: employee 3,000 and EDLI 125 (was 75); basic 12,000: EDLI 60 as before', () => {
    const oct = { start: '2026-10-01', end: '2026-10-31', days: 31 };
    expect(slip([seg('2026-10-01', '2026-10-31', 31, '30000')], oct)).toMatchObject({ employee: '3000.00', edli: '125.00' });
    expect(slip([seg('2026-10-01', '2026-10-31', 31, '12000')], oct)).toMatchObject({ employee: '1440.00', edli: '60.00' });
  });
});

describe('a PF rule that changes inside the month splits it by days (EPFO: one ECR, 1-16 Sep old, 17-30 Sep new)', () => {
  it('golden: basic 30,000 in September 2026: employee PF 2,360 = 12% x (15,000 x 16/30 + 25,000 x 14/30)', () => {
    const r = slip([seg('2026-09-01', '2026-09-30', 30, '30000')]);
    expect(r).toMatchObject({ employee: '2360.00', eps: '1638.00', edli: '98.00' });
    expect(r.lines.find((l) => l.code === 'pf_employee')?.explanation).toMatch(/PF rules changed during the month/);
    expect(r.versions['IN.PF|IN']).toBe('2026-v3');
  });
  it('basic 20,000: 960 + 1,120 = 2,080; EDLI 40 + 46.67 (47)', () => {
    expect(slip([seg('2026-09-01', '2026-09-30', 30, '20000')])).toMatchObject({ employee: '2080.00', edli: '87.00' });
  });
  it('a joiner on 10 Sep: 7 days on 15,000 and 14 days on 25,000 = 420 + 1,400', () => {
    expect(slip([seg('2026-09-10', '2026-09-30', 21, '30000')]).employee).toBe('1820.00');
  });
  it('a leaver on 10 Sep: only the old ceiling (15,000 x 10/30), not the rule in force at the month end', () => {
    expect(slip([seg('2026-09-01', '2026-09-10', 10, '30000')]).employee).toBe('600.00');
  });
  it('a revision on 20 Sep: each pay stretch is split where its days cross 17 Sep', () => {
    // 1-16: 10,666.67 on 8,000 -> 960; 17-19: 2,000 under 2,500 -> 240; 20-30: 11,000 on 9,166.67 -> 1,100.
    expect(slip([seg('2026-09-01', '2026-09-19', 19, '20000'), seg('2026-09-20', '2026-09-30', 11, '30000')]).employee).toBe('2300.00');
  });
  it('generic, not a September rule: a version from 11 Jan 2027 splits January the same way', () => {
    const v3 = inForce(RULES, 'IN.PF', ['IN'], '2026-12-31')!;
    const rules = [...RULES, { ...v3, version: '2027-test', validFrom: '2027-01-11', values: { ...v3.values, wageCeiling: '31000' } }];
    const jan = { start: '2027-01-01', end: '2027-01-31', days: 31 };
    // 1-10: 10,000 on 8,064.52 -> 968; 11-31: 21,000 under 21,000 -> 2,520.
    expect(slip([seg('2027-01-01', '2027-01-31', 31, '31000')], jan, rules).employee).toBe('3488.00');
    expect(ruleParts(rules, 'IN.PF', 'IN', '2027-01-01', '2027-01-31').map((p) => [p.days, p.rs?.version])).toEqual([[10, '2026-v3'], [21, '2027-test']]);
  });
  it('negative: August 2026 and a month with no change are not split', () => {
    const aug = { start: '2026-08-01', end: '2026-08-31', days: 31 };
    const r = slip([seg('2026-08-01', '2026-08-31', 31, '30000')], aug);
    expect(r).toMatchObject({ employee: '1800.00', edli: '75.00' });
    expect(r.lines.find((l) => l.code === 'pf_employee')?.explanation).not.toMatch(/changed during the month/);
    expect(ruleParts(RULES, 'IN.PF', 'IN', '2026-10-01', '2026-10-31')).toHaveLength(1);
  });
});

describe('IN.CALENDAR 2026-v2: the September 2026 ECR is due 31 Oct 2026', () => {
  const cal = (m: string) => inForce(RULES, 'IN.CALENDAR', ['IN'], `${m}-01`)!;
  it('September PF by 31 Oct (to verify); October back to 15 Nov', () => {
    expect(cal('2026-09')).toMatchObject({ version: '2026-v2', verify: true });
    expect(due(cal('2026-09'), { key: 'pf_ecr', month: '2026-09' }).due).toBe('2026-10-31');
    expect(due(cal('2026-10'), { key: 'pf_ecr', month: '2026-10' }).due).toBe('2026-11-15');
  });
  it('negative: ESI for September and PF for August keep their usual dates', () => {
    expect(due(cal('2026-09'), { key: 'esi', month: '2026-09' }).due).toBe('2026-10-15');
    expect(due(cal('2026-08'), { key: 'pf_ecr', month: '2026-08' }).due).toBe('2026-09-15');
  });
});

describe('IN.PERQ-LOAN TY2026-27-v2: loans up to 2,00,000 are exempt (IT Rules 2026 Rule 15)', () => {
  const rs = inForce(TAX, 'IN.PERQ-LOAN', ['IN'], '2026-12-01')!;
  const loans = (n: string) => ({ loans: [{ purpose: 'personal' as const, ratePct: '0', maxOutstanding: n, exempt: false }] });
  it('2,00,000 is the small-loan exemption; the source cites G.S.R. 198(E)', () => {
    expect(rs).toMatchObject({ version: 'TY2026-27-v2', verify: true });
    expect((rs as RuleSet & { source?: string }).source ?? '').toMatch(/G\.S\.R\. 198\(E\)/);
    expect(loanPerquisite(rs, loans('200000')).smallTotal).toBe(true);
  });
  it('negative: 2,00,001 is not exempt as a small loan', () => {
    expect(loanPerquisite(rs, loans('200001')).smallTotal).toBe(false);
  });
});

describe('IN.TAXDED TY2026-27-v2: employer NPS cap and the 8 HRA cities', () => {
  const rs = inForce(TAX, 'IN.TAXDED', ['IN'], '2026-12-01')!;
  const nps = (regime: 'old' | 'new', employer?: 'govt' | 'other', amount = '100000') => taxDeduction(rs, { key: 'sec80ccd2', amount, regime, salary: '600000', employer }).allowed.toFixed(0);
  it('private employer: 10% old regime, 14% new; government: 14% in both', () => {
    expect(rs).toMatchObject({ version: 'TY2026-27-v2', verify: true });
    expect([nps('old'), nps('old', 'other'), nps('new', 'other'), nps('old', 'govt'), nps('new', 'govt')]).toEqual(['60000', '60000', '84000', '84000', '84000']);
  });
  it('negative: under the cap the whole contribution counts; other deductions have no percent cap', () => {
    expect(nps('old', 'other', '50000')).toBe('50000');
    expect(taxDeduction(rs, { key: 'sec80c', amount: '150000', regime: 'old', salary: '100000' }).allowed.toFixed(0)).toBe('150000');
  });
  const hra = (city: string | null | undefined, metro: boolean) => hraExempt(rs, { hra: '25000', basic: '50000', rent: '40000', metro, city }).exempt.toFixed(0);
  it('the city decides: Pune, Ahmedabad, Hyderabad, Bengaluru (and Bangalore) get 50%', () => {
    expect(['Pune', 'ahmedabad', ' Hyderabad ', 'Bengaluru', 'Bangalore', 'New Delhi'].map((c) => hra(c, false))).toEqual(Array(6).fill('25000'));
  });
  it('negative: a non-metro city gets 40% even when metro was ticked; no city falls back to the tick', () => {
    expect(hra('Hosur', true)).toBe('20000');
    expect([hra(null, true), hra('', false), hra(undefined, false)]).toEqual(['25000', '20000', '20000']);
  });
  it('FY 2025-26 has no city list: the tick still decides there', () => {
    const old = inForce(TAX, 'IN.TAXDED', ['IN'], '2025-10-01')!;
    expect(hraExempt(old, { hra: '25000', basic: '50000', rent: '40000', metro: false, city: 'Pune' }).exempt.toFixed(0)).toBe('20000');
  });
});

describe('the tax projection uses the city and the NPS cap', () => {
  const base = (over: Partial<TaxInputs> = {}): TaxInputs => ({
    taxYear: '2026-27',
    lawVersion: 'IT-2025',
    regime: 'old',
    age: 30,
    resident: true,
    pan: 'ok',
    proofStage: 'declared',
    past: { gross: '0', tds: '0', pt: '0', months: [], otherEntities: [] },
    previous: { gross: '0', exemptions: '0', tds: '0', pt: '0' },
    otherIncome: '0',
    perquisites: '0',
    futureMonths: 11,
    future: { gross: '100000', basic: '50000', hra: '25000', pt: '200' },
    deductions: [],
    rent: null,
    ...over,
  });
  const april: ThisMonth = { month: '2026-04', gross: '100000', basic: '50000', hra: '25000', pt: '200' };
  const rent = (city: string | null, metro: boolean) => ({ monthly: '40000', from: '2026-04', to: '2027-03', metro, city });
  it('rent in Pune with the tick off: 25,000 a month exempt (50%), and the note names the city', () => {
    const t = projectTax(base({ rent: rent('Pune', false) }), TAX, april);
    expect(t.exemptions.hra).toBe('300000.00');
    expect(t.notes.join(' ')).toMatch(/metro share for Pune/);
  });
  it('negative: rent in Hosur with the tick on is 40%', () => {
    expect(projectTax(base({ rent: rent('Hosur', true) }), TAX, april).exemptions.hra).toBe('240000.00');
  });
  it('employer NPS 1,00,000 on basic 6,00,000: 60,000 allowed in the old regime (private), 84,000 in the new', () => {
    const d = [{ key: 'sec80ccd2', amount: '100000' }];
    const old = projectTax(base({ deductions: d }), TAX, april);
    expect(old.deductions).toEqual([{ key: 'sec80ccd2', claimed: '100000.00', allowed: '60000.00' }]);
    expect(old.notes.join(' ')).toMatch(/sec80ccd2 is limited to ₹60000/);
    expect(projectTax(base({ regime: 'new', deductions: d }), TAX, april).deductions[0].allowed).toBe('84000.00');
    expect(projectTax(base({ deductions: d, employerKind: 'govt' }), TAX, april).deductions[0].allowed).toBe('84000.00');
  });
});

describe('the new versions are well formed and their golden cases pass', () => {
  const pick = (stat: string, ver: string) => TAX.find((r) => r.statute === stat && r.version === ver) as RuleSet & { golden: GoldenCase[] };
  it.each([
    ['IN.PF', '2026-v3'],
    ['IN.CALENDAR', '2026-v2'],
    ['IN.TAXDED', 'TY2026-27-v2'],
    ['IN.PERQ-LOAN', 'TY2026-27-v2'],
  ])('%s %s', (stat, ver) => {
    const rs = pick(stat, ver);
    expect(checkShape(rs)).toEqual([]);
    expect(rs.golden.length).toBeGreaterThan(1);
    expect(rs.golden.flatMap((g) => runGolden(rs, g))).toEqual([]);
  });
  it('negative: a percent cap above 1, a cap on an unknown key or a blank city is refused', () => {
    const rs = pick('IN.TAXDED', 'TY2026-27-v2');
    const v = rs.values as Record<string, unknown>;
    expect(checkShape({ ...rs, values: { ...v, pctCaps: { sec80ccd2: { old: { govt: '1.4', other: '0.10' }, new: { govt: '0.14', other: '0.14' } } } } as RuleSet['values'] })).toContain('pctCaps.sec80ccd2.old.govt must be a rate between 0 and 1');
    expect(checkShape({ ...rs, values: { ...v, pctCaps: { nope: { old: { govt: '0.1', other: '0.1' }, new: { govt: '0.1', other: '0.1' } } } } as RuleSet['values'] })).toContain('pctCaps.nope is a key of caps');
    expect(checkShape({ ...rs, values: { ...v, hra: { ...(v.hra as object), metroCities: ['Pune', ' '] } } as RuleSet['values'] })).toContain('hra.metroCities lists city names');
  });
});
